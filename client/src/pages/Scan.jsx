import { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Camera,
  CameraOff,
  CheckCircle2,
  Layers,
  QrCode,
  RotateCcw,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import { api } from '../api.js';
import { mediaUrl } from '../lib/media-url.js';
import policy from '../../../shared/policy.json';
import { cn } from '../lib/cn.js';
import { Avatar } from '../components/ui/avatar.jsx';
import { Badge } from '../components/ui/badge.jsx';
import { SpineCover } from '../components/ui/book-cover.jsx';
import { Button } from '../components/ui/button.jsx';
import { Dialog } from '../components/ui/dialog.jsx';
import { Input } from '../components/ui/input.jsx';
import { PageHeader } from '../components/ui/page-header.jsx';
import { Panel, PanelHeader } from '../components/ui/panel.jsx';

const BORROW_LIMIT = policy.borrowLimit;
const BORROW_LIMIT_ENABLED = policy.borrowLimitEnabled;

const STEPS = [
  { id: 'patron', label: '1. Patron identity' },
  { id: 'copy', label: '2. Book copy barcodes' },
  { id: 'confirm', label: '3. Authorize transaction' },
];

function Notice({ tone = 'error', icon: Icon = AlertCircle, children }) {
  const tones = {
    error: 'border-destructive/25 bg-destructive/[0.10] text-destructive-ink',
    warning: 'border-warning/25 bg-warning/[0.10] text-warning-ink',
    success: 'border-success/25 bg-success/[0.10] text-success-ink',
  };
  return (
    <div role="alert" className={cn('flex items-start gap-2.5 rounded-lg border p-3 text-xs leading-relaxed', tones[tone])}>
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </div>
  );
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(
    () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  );
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!mq) return undefined;
    const onChange = (e) => setReduced(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);
  return reduced;
}

function useCamera(videoRef, canvasRef) {
  const targetRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(0);
  const sessionRef = useRef(0);
  const [denied, setDenied] = useState(false);
  const [active, setActive] = useState(false);

  const stop = useCallback(() => {
    sessionRef.current += 1;
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    const el = videoRef.current;
    if (el && el.srcObject) {
      el.srcObject.getTracks().forEach((t) => t.stop());
      el.srcObject = null;
    }
    setActive(false);
  }, [videoRef]);

  const start = useCallback(async (onDecoded) => {
    stop();
    const session = sessionRef.current;
    targetRef.current = onDecoded;
    setDenied(false);

    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    } catch {
      if (session === sessionRef.current) setDenied(true);
      return;
    }

    const el = videoRef.current;
    if (session !== sessionRef.current || !el) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }

    streamRef.current = stream;
    el.srcObject = stream;
    try {
      await el.play();
    } catch {
      stream.getTracks().forEach((t) => t.stop());
      if (streamRef.current === stream) streamRef.current = null;
      if (el.srcObject === stream) el.srcObject = null;
      if (session === sessionRef.current) setActive(false);
      return;
    }

    if (session !== sessionRef.current) {
      stream.getTracks().forEach((t) => t.stop());
      if (streamRef.current === stream) streamRef.current = null;
      if (el.srcObject === stream) el.srcObject = null;
      return;
    }

    setActive(true);

    const tick = () => {
      if (session !== sessionRef.current) return;
      const cv = canvasRef.current;
      const vid = videoRef.current;
      if (!cv || !vid || !vid.srcObject) return;
      if (vid.videoWidth > 0 && vid.videoHeight > 0) {
        cv.width = vid.videoWidth;
        cv.height = vid.videoHeight;
        const ctx = cv.getContext('2d');
        ctx.drawImage(vid, 0, 0);
        const frame = ctx.getImageData(0, 0, cv.width, cv.height);
        const decoded = jsQR(frame.data, cv.width, cv.height);
        if (decoded) {
          targetRef.current?.(decoded.data);
          stop();
          return;
        }
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  }, [videoRef, canvasRef, stop]);

  useEffect(() => () => stop(), [stop]);

  return { start, stop, denied, active };
}

function patronInitials(name) {
  const parts = String(name || 'P').trim().split(/\s+/).filter(Boolean);
  if (parts.length > 1) return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  return (parts[0] || 'P')[0].toUpperCase();
}

export default function Scan() {
  const [step, setStep] = useState(0);
  const [patronCode, setPatronCode] = useState('');
  const [patronMenuOpen, setPatronMenuOpen] = useState(false);
  const [copyCode, setCopyCode] = useState('');
  const [copyMenuOpen, setCopyMenuOpen] = useState(false);
  const [queue, setQueue] = useState([]);
  const [removeTarget, setRemoveTarget] = useState(null);
  const [queueNotice, setQueueNotice] = useState('');
  const [resumeBooks, setResumeBooks] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [out, setOut] = useState(null);
  const [busy, setBusy] = useState(false);
  const [dir, setDir] = useState({ patrons: [], catalog: [], recent: [], activeLoans: [] });
  const [policyDue] = useState(() =>
    new Date(Date.now() + 7 * 864e5).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
  );

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const { start: startCamera, stop: stopCamera, denied: camDenied, active: camActive } = useCamera(videoRef, canvasRef);
  const reduced = useReducedMotion();

  const refreshLoans = useCallback(() => {
    Promise.all([api('/api/loans'), api('/api/loans?status=active')])
      .then(([loans, active]) => {
        setDir((d) => ({
          ...d,
          recent: Array.isArray(loans) ? loans.slice(0, 5) : d.recent,
          activeLoans: Array.isArray(active) ? active : d.activeLoans,
        }));
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    Promise.all([api('/api/catalog'), api('/api/patrons'), api('/api/loans'), api('/api/loans?status=active')])
      .then(([cat, pats, loans, active]) => {
        setDir({
          catalog: Array.isArray(cat) ? cat : [],
          patrons: Array.isArray(pats) ? pats : [],
          recent: Array.isArray(loans) ? loans.slice(0, 5) : [],
          activeLoans: Array.isArray(active) ? active : [],
        });
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (step >= 2 || out) stopCamera();
  }, [step, out, stopCamera]);

  const trimmedPatron = patronCode.trim();
  const patron = dir.patrons.find((x) => x.code.toLowerCase() === trimmedPatron.toLowerCase()) || null;
  const resolvedPatronCode = patron ? patron.code : trimmedPatron;

  const patronMatches = trimmedPatron && !patron
    ? dir.patrons
        .filter((p) => {
          const needle = trimmedPatron.toLowerCase();
          return p.code.toLowerCase().includes(needle) || p.name.toLowerCase().includes(needle);
        })
        .slice(0, 5)
    : [];

  const trimmedCopy = copyCode.trim();
  const book = dir.catalog.find((x) => x.copyCode.toLowerCase() === trimmedCopy.toLowerCase()) || null;
  const bookFor = (code) => dir.catalog.find((x) => x.copyCode.toLowerCase() === String(code).toLowerCase()) || null;

  const copyMatches = trimmedCopy && !book
    ? dir.catalog
        .filter((item) => {
          const needle = trimmedCopy.toLowerCase();
          return (
            item.copyCode.toLowerCase().includes(needle) ||
            (item.title || '').toLowerCase().includes(needle)
          );
        })
        .slice(0, 5)
    : [];

  const patronActiveCount = patron
    ? dir.activeLoans.filter((l) => l.patronCode === patron.code).length
    : 0;
  const meterUsed = Math.min(patronActiveCount, BORROW_LIMIT);
  const meterPercent = BORROW_LIMIT > 0 ? Math.min(100, (meterUsed / BORROW_LIMIT) * 100) : 0;

  const advance = () => {
    stopCamera();
    setOut(null);
    setResumeBooks(false);
    setStep((s) => Math.min(2, s + 1));
  };

  const setForStep = (val) => {
    if (step === 0) {
      setPatronCode(val);
      setPatronMenuOpen(false);
      advance();
    } else {
      setCopyCode(val);
      setCopyMenuOpen(false);
      addBook(val);
    }
  };

  const addBook = (explicitCode) => {
    const targetCode = (typeof explicitCode === 'string' ? explicitCode : copyCode).trim();
    const matched = bookFor(targetCode);
    if (!targetCode || !matched) return;
    const canonical = matched.copyCode;
    if (queue.includes(canonical)) {
      setQueueNotice(`${matched.title || canonical} is already in the batch queue.`);
    } else {
      setQueue((q) => [...q, canonical]);
      setQueueNotice('');
    }
    setCopyCode('');
    setCopyMenuOpen(false);
  };

  const removeBook = (code) => setQueue((q) => q.filter((c) => c !== code));

  const confirmRemove = () => {
    if (removeTarget) removeBook(removeTarget);
    setRemoveTarget(null);
  };

  // Every copy has its own barcode, so its status decides the action:
  // on the shelf -> checkout, already out on loan -> return.
  const actionFor = (code) => (bookFor(code)?.status === 'Available' ? 'checkout' : 'return');

  const loanHolderFor = (code) =>
    dir.activeLoans.find((l) => String(l.copyCode).toLowerCase() === String(code).toLowerCase())?.patronCode;

  const act = async () => {
    setBusy(true);
    const items = [];
    for (const code of queue) {
      const action = actionFor(code);
      const holder = action === 'return' ? loanHolderFor(code) || resolvedPatronCode : resolvedPatronCode;
      let r;
      try {
        r = await api('/api/circulation', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ patronCode: holder, copyCode: code, action }),
        });
      } catch (e) {
        items.push({
          copyCode: code,
          action,
          patronCode: holder,
          ok: false,
          error: e.message === 'unreachable' ? 'Cannot reach the server at localhost:4000.' : e.message,
        });
        break;
      }
      if (r.error) items.push({ copyCode: code, action, patronCode: holder, ok: false, error: r.error });
      else items.push({ copyCode: code, action, patronCode: holder, ok: true, loan: r.loan, ms: r.ms, recs: r.recommendations });
    }
    setBusy(false);
    const kinds = new Set(items.map((i) => i.action));
    setOut({
      action: kinds.size > 1 ? 'mixed' : items[0]?.action || 'checkout',
      items,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    });
    refreshLoans();
    api('/api/catalog')
      .then((cat) => {
        if (Array.isArray(cat)) setDir((d) => ({ ...d, catalog: cat }));
      })
      .catch(() => {});
  };

  const next = () => {
    if (patron) setPatronCode(patron.code);
    advance();
  };

  const back = () => {
    stopCamera();
    setStep((s) => Math.max(0, s - 1));
  };

  const restart = () => {
    stopCamera();
    setOut(null);
    setCopyCode('');
    setQueue([]);
    setStep(1);
  };

  const canResumeBooks = step === 0 && !out && resumeBooks && Boolean(patron) && patron.active !== 0;

  const jumpToStep = (idx) => {
    if (idx === 1 && canResumeBooks) {
      stopCamera();
      setResumeBooks(false);
      setStep(1);
      return;
    }
    if (idx < step && !out) {
      stopCamera();
      if (idx === 0) setResumeBooks(true);
      setStep(idx);
    }
  };

  const removePatron = () => {
    stopCamera();
    setPatronCode('');
    setPatronMenuOpen(false);
    setResumeBooks(false);
  };

  const queueKinds = new Set(queue.map(actionFor));
  const queueMode = queueKinds.size > 1 ? 'mixed' : queueKinds.has('return') ? 'return' : 'checkout';

  const okItems = out ? out.items.filter((i) => i.ok) : [];
  const allOk = out ? out.items.length > 0 && okItems.length === out.items.length : false;
  const noneOk = out ? out.items.length > 0 && okItems.length === 0 : false;
  const firstRecs = out ? (out.items.find((i) => i.ok && Array.isArray(i.recs))?.recs || []) : [];

  const fmtDue = (loan) =>
    loan?.dueAt
      ? new Date(loan.dueAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
      : '—';

  return (
    <div className="space-y-6 text-ink">
      <PageHeader
        title="Dual-QR circulation station"
        description="Verify a borrower pass, register book copy barcodes, then authorize the transaction. Every completed scan updates the shift activity stream."
      />

      {/* Segmented 3-step indicator */}
      <nav aria-label="Circulation steps">
        <ol className="grid divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          {STEPS.map((s, idx) => {
            const isActive = idx === step && !out;
            const isDone = idx < step || !!out;
            const isReachable = idx === 1 && canResumeBooks;
            const clickable = (idx < step && !out) || isReachable;
            return (
              <li key={s.id} className="min-w-0">
                <button
                  type="button"
                  disabled={!clickable}
                  aria-current={isActive ? 'step' : undefined}
                  onClick={() => jumpToStep(idx)}
                  className={cn(
                    'flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25',
                    clickable ? 'cursor-pointer hover:bg-surface-subtle' : 'cursor-default',
                    isActive
                      ? 'bg-accent-soft/70'
                      : isReachable
                      ? 'bg-accent-soft/40 ring-1 ring-inset ring-accent/40 hover:bg-accent-soft/70'
                      : isDone
                      ? 'bg-surface'
                      : 'bg-surface-subtle/40 opacity-75'
                  )}
                >
                  <span
                    className={cn(
                      'flex size-8 shrink-0 items-center justify-center rounded-lg text-xs font-semibold tabular-nums',
                      isActive
                        ? 'bg-accent text-accent-foreground'
                        : isReachable
                        ? 'bg-accent-soft text-accent-ink ring-1 ring-accent/40'
                        : isDone
                        ? 'bg-success/[0.14] text-success-ink'
                        : 'bg-surface-subtle text-ink-muted'
                    )}
                  >
                    {isDone ? <CheckCircle2 className="size-4" aria-hidden="true" /> : idx + 1}
                  </span>
                  <div className="min-w-0">
                    <p
                      className={cn(
                        'font-display text-xs font-semibold tracking-tight',
                        isActive || isReachable ? 'text-accent-ink' : 'text-ink'
                      )}
                    >
                      {s.label}
                    </p>
                  </div>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      {/* 2-column workbench */}
      <div className={cn('grid items-start gap-6', !out && 'lg:grid-cols-[1.2fr_0.8fr]')}>
        {/* Left: scanner & workflow console */}
        <Panel className="space-y-5">
          <PanelHeader
            icon={
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-line bg-accent-soft text-accent-ink">
                <QrCode className="size-4" aria-hidden="true" />
              </span>
            }
            title={
              out
                ? 'Transaction receipt'
                : step === 0
                ? 'Identify patron'
                : step === 1
                ? 'Register book copies'
                : 'Authorize transaction'
            }
            subtitle={out ? 'Completed desk summary and recommended follow-ups' : STEPS[step].hint}
            className="border-b border-line pb-4"
            action={
              step > 1 && !out ? (
                <Button variant="outline" size="sm" onClick={back}>
                  Back
                </Button>
              ) : null
            }
          />

          {!out ? (
            <div className="space-y-5">
              {step === 0 && (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <label htmlFor="scan-patron" className="text-xs font-semibold text-ink">
                      Patron membership code or name
                    </label>
                    <div className="relative">
                      <Input
                        id="scan-patron"
                        className="pl-9 font-sans text-sm"
                        value={patronCode}
                        onFocus={() => setPatronMenuOpen(true)}
                        onBlur={() => setTimeout(() => setPatronMenuOpen(false), 150)}
                        onChange={(e) => {
                          const val = e.target.value;
                          setPatronCode(val);
                          setPatronMenuOpen(true);
                          const needle = val.trim().toLowerCase();
                          if (
                            needle &&
                            dir.patrons.some(
                              (p) => p.code.toLowerCase() === needle || p.name.toLowerCase() === needle
                            )
                          ) {
                            advance();
                          }
                        }}
                        placeholder="Type patron code (e.g. P-0001) or search name…"
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && trimmedPatron) {
                            if (!patron && patronMatches.length > 0) {
                              setPatronCode(patronMatches[0].code);
                              setPatronMenuOpen(false);
                              advance();
                            } else {
                              next();
                            }
                          }
                        }}
                      />
                      <Users className="pointer-events-none absolute left-3 top-3 size-4 text-ink-muted" aria-hidden="true" />

                      {patronMenuOpen && patronMatches.length > 0 && (
                        <ul
                          role="listbox"
                          aria-label="Matching patrons"
                          className="absolute z-20 mt-1.5 w-full divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface shadow-elevated"
                        >
                          {patronMatches.map((p) => (
                            <li key={p.code}>
                              <button
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => {
                                  setPatronCode(p.code);
                                  setPatronMenuOpen(false);
                                  advance();
                                }}
                                className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left text-xs transition-colors hover:bg-accent-soft/60 outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25"
                              >
                                <div className="flex min-w-0 items-center gap-2.5">
                                  <Avatar
                                    src={mediaUrl(p.avatarUrl)}
                                    label={patronInitials(p.name)}
                                    className="size-7 rounded-md bg-accent-soft text-[11px] font-semibold text-accent-ink"
                                  />
                                  <span className="truncate font-semibold text-ink">{p.name}</span>
                                </div>
                                <span className="shrink-0 font-sans text-ink-muted">{p.code}</span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>

                  {trimmedPatron &&
                    (patron ? (
                      <div className="flex items-center justify-between gap-3 rounded-lg border border-success/25 bg-success/[0.08] p-3.5">
                        <div className="flex min-w-0 items-center gap-3">
                          <Avatar
                            src={mediaUrl(patron.avatarUrl)}
                            label={patronInitials(patron.name)}
                            className="size-10 rounded-lg bg-accent text-xs font-semibold text-accent-foreground"
                          />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-ink">{patron.name}</p>
                            <p className="font-sans text-xs text-ink-muted">
                              {patron.code} · {patron.role || 'Active member'}
                            </p>
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          {patron.active === 0 && (
                            <Badge variant="warning" statusDot>
                              Inactive
                            </Badge>
                          )}
                          <button
                            type="button"
                            onClick={removePatron}
                            title="Remove patron"
                            aria-label={`Remove patron ${patron.name}`}
                            className="flex size-8 shrink-0 items-center justify-center rounded-md border border-destructive/30 bg-destructive/10 text-destructive-ink transition-colors hover:bg-destructive hover:text-destructive-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-destructive/30"
                          >
                            <Trash2 className="size-4" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    ) : patronMatches.length === 0 ? (
                      <Notice>Unregistered patron code. Check the barcode on the membership pass.</Notice>
                    ) : null)}
                </div>
              )}

              {step === 1 && (
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <label htmlFor="scan-copy" className="text-xs font-semibold text-ink">
                      Book accession barcode
                    </label>
                    <div className="relative">
                      <Input
                        id="scan-copy"
                        className="pl-9 font-sans text-sm"
                        value={copyCode}
                        onFocus={() => setCopyMenuOpen(true)}
                        onBlur={() => setTimeout(() => setCopyMenuOpen(false), 150)}
                        onChange={(e) => {
                          const value = e.target.value;
                          setQueueNotice('');
                          if (bookFor(value.trim())) {
                            addBook(value);
                            return;
                          }
                          setCopyCode(value);
                          setCopyMenuOpen(true);
                        }}
                        placeholder="e.g. B-COPY-001 or search title…"
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && trimmedCopy && copyMatches.length > 0) {
                            addBook(copyMatches[0].copyCode);
                          }
                        }}
                      />
                      <BookOpen className="pointer-events-none absolute left-3 top-3 size-4 text-ink-muted" aria-hidden="true" />

                      {copyMenuOpen && copyMatches.length > 0 && (
                        <ul
                          role="listbox"
                          aria-label="Matching book copies"
                          className="absolute z-20 mt-1.5 w-full divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface shadow-elevated"
                        >
                          {copyMatches.map((item) => {
                            const sameTitle = dir.catalog.filter(
                              (c) => (c.title || '').trim().toLowerCase() === (item.title || '').trim().toLowerCase()
                            );
                            const availableCount = sameTitle.filter((c) => c.status === 'Available').length;
                            return (
                            <li key={item.copyCode}>
                              <button
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => addBook(item.copyCode)}
                                className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left text-xs transition-colors hover:bg-accent-soft/60 outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25"
                              >
                                <div className="flex min-w-0 items-center gap-2.5">
                                  <SpineCover title={item.title} genre={item.genre} src={item.coverUrl} size="sm" className="h-8 w-6 text-[9px]" />
                                  <div className="min-w-0">
                                    <p className="truncate font-semibold text-ink">{item.title}</p>
                                    <p className="font-sans text-[11px] text-ink-muted">{item.copyCode}</p>
                                  </div>
                                </div>
                                <div className="flex shrink-0 flex-col items-end gap-1">
                                  <Badge variant={item.status === 'Available' ? 'success' : 'warning'}>
                                    {item.status}
                                  </Badge>
                                  <span className="text-[11px] tabular-nums text-ink-muted">
                                    {availableCount} of {sameTitle.length} available
                                  </span>
                                </div>
                              </button>
                            </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                  </div>

                  {trimmedCopy && copyMatches.length === 0 && (
                    <Notice>Unknown copy barcode. Verify the spine label against the catalog.</Notice>
                  )}

                  {queueNotice && <Notice>{queueNotice}</Notice>}
                </div>
              )}

              {/* Viewfinder: slate chamber, civic cobalt brackets, reduced-motion-aware scan line */}
              {step < 2 && (
                <div className="space-y-3">
                  <div className="overflow-hidden rounded-xl border border-line bg-surface-subtle/50">
                    {!camActive && (
                      <div className="flex flex-col items-center justify-center px-6 py-9 text-center">
                        <div className="flex size-12 items-center justify-center rounded-xl border border-line bg-accent-soft text-accent-ink">
                          <Camera className="size-6 stroke-[1.75]" aria-hidden="true" />
                        </div>
                        <p className="mt-3 font-display text-sm font-semibold text-ink">Optical sensor ready</p>
                        <Button onClick={() => startCamera(setForStep)} className="mt-4" size="sm">
                          <Camera className="size-4" aria-hidden="true" />
                          Activate camera
                        </Button>
                      </div>
                    )}
                    <div className={cn('relative aspect-[4/3] w-full overflow-hidden bg-slate-950', !camActive && 'hidden')}>
                      <video ref={videoRef} playsInline muted className="h-full w-full object-cover" />
                      <div className="pointer-events-none absolute inset-8">
                        <span className="absolute left-0 top-0 h-7 w-7 rounded-tl-md border-l-2 border-t-2 border-[#60A5FA]" />
                        <span className="absolute right-0 top-0 h-7 w-7 rounded-tr-md border-r-2 border-t-2 border-[#60A5FA]" />
                        <span className="absolute bottom-0 left-0 h-7 w-7 rounded-bl-md border-b-2 border-l-2 border-[#60A5FA]" />
                        <span className="absolute bottom-0 right-0 h-7 w-7 rounded-br-md border-b-2 border-r-2 border-[#60A5FA]" />
                        {!reduced && (
                          <span className="animate-laser-scan absolute inset-x-0 h-0.5 bg-[#60A5FA] shadow-[0_0_14px_rgba(96,165,250,0.9)]" />
                        )}
                      </div>
                      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between bg-slate-950/80 px-4 py-2 text-xs font-medium text-slate-200 backdrop-blur-sm">
                        <span>{step === 0 ? 'Patron pass' : 'Copy barcode'} · scanning</span>
                        <span className="flex items-center gap-1.5 text-emerald-400">
                          <span className="live-dot" aria-hidden="true" /> Live
                        </span>
                      </div>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={stopCamera}
                        className="absolute bottom-3 right-3 border border-white/15 bg-slate-900/90 text-slate-100 hover:bg-slate-900"
                      >
                        <CameraOff className="size-3.5" aria-hidden="true" />
                        Stop camera
                      </Button>
                    </div>
                    <canvas ref={canvasRef} hidden />
                  </div>
                  {camDenied && (
                    <Notice tone="warning">
                      Camera access is unavailable or was declined. Enter the patron or copy code manually — scanning is optional.
                    </Notice>
                  )}
                </div>
              )}

              {/* Step 3: authorization */}
              {step === 2 && (
                <div className="space-y-4">
                  <div className="space-y-3 rounded-lg border border-line bg-surface-subtle/50 p-4">
                    <div className="flex items-center justify-between border-b border-line pb-2.5">
                      <span className="text-xs font-semibold text-ink-muted">Borrower identification</span>
                      <Badge variant="neutral">{patron?.role || 'Member'}</Badge>
                    </div>
                    <div className="flex items-center gap-3">
                      <Avatar
                        src={mediaUrl(patron?.avatarUrl)}
                        label={patronInitials(patron?.name)}
                        className="size-10 rounded-lg bg-accent-soft text-xs font-semibold text-accent-ink"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-ink">{patron?.name || '—'}</p>
                        <p className="font-sans text-xs text-ink-muted">{resolvedPatronCode}</p>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-3 rounded-lg border border-line bg-surface-subtle/50 p-4">
                    <p className="text-xs font-semibold text-ink-muted">
                      Book copies (<span className="tabular-nums">{queue.length}</span>)
                    </p>
                    <div className="divide-y divide-line">
                      {queue.map((code) => {
                        const b = bookFor(code);
                        return (
                          <div key={code} className="flex items-center gap-3 py-2.5 first:pt-1 last:pb-1">
                            <SpineCover title={b?.title} genre={b?.genre} src={b?.coverUrl} size="sm" />
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-semibold text-ink">{b?.title || '—'}</p>
                              <p className="truncate text-xs text-ink-muted">
                                {b?.author || 'Unknown author'} · <span className="font-sans">{code}</span>
                              </p>
                            </div>
                            <Badge variant={actionFor(code) === 'return' ? 'destructive' : 'info'}>
                              {actionFor(code) === 'return' ? 'Return' : 'Checkout'}
                            </Badge>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="pt-1">
                    <Button
                      variant={queueMode === 'return' ? 'destructive' : 'default'}
                      onClick={() => setConfirmOpen(true)}
                      disabled={busy || queue.length === 0}
                      className="w-full"
                    >
                      {queueMode === 'return' ? (
                        <RotateCcw className="size-4" aria-hidden="true" />
                      ) : (
                        <CheckCircle2 className="size-4" aria-hidden="true" />
                      )}
                      {busy
                        ? 'Authorizing…'
                        : `${queueMode === 'return' ? 'Return Books' : queueMode === 'checkout' ? 'Complete checkout' : 'Authorize transaction'}${queue.length > 1 ? ` (${queue.length})` : ''}`}
                    </Button>
                  </div>
                </div>
              )}

              {step === 1 && (
                <div className="flex justify-end border-t border-line pt-4">
                  <Button onClick={next} disabled={queue.length === 0}>
                    Continue
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </Button>
                </div>
              )}
            </div>
          ) : (
            /* Itemized transaction receipt & ML recommendations */
            <div className="animate-fade-in space-y-5">
              <div
                className={cn(
                  'flex items-center justify-between gap-3 rounded-lg border p-4',
                  noneOk
                    ? 'border-destructive/25 bg-destructive/[0.10]'
                    : allOk
                    ? 'border-success/25 bg-success/[0.10]'
                    : 'border-warning/25 bg-warning/[0.10]'
                )}
              >
                <div className="flex items-center gap-3">
                  {noneOk ? (
                    <AlertCircle className="size-6 shrink-0 text-destructive-ink" aria-hidden="true" />
                  ) : (
                    <CheckCircle2 className="size-6 shrink-0 text-success-ink" aria-hidden="true" />
                  )}
                  <div>
                    <h3 className="font-display text-sm font-semibold text-ink">
                      {noneOk
                        ? out.action === 'return'
                          ? 'Return could not be completed'
                          : out.action === 'mixed'
                          ? 'Transaction could not be completed'
                          : 'Checkout could not be completed'
                        : allOk
                        ? out.action === 'return'
                          ? 'Book return confirmed'
                          : out.action === 'mixed'
                          ? 'Checkout and return confirmed'
                          : 'Checkout authorized'
                        : 'Partially completed'}
                    </h3>
                    <p className="text-xs tabular-nums text-ink-muted">
                      {okItems.length} of {out.items.length} succeeded · {out.timestamp}
                    </p>
                  </div>
                </div>
                <Badge variant={noneOk ? 'destructive' : allOk ? 'success' : 'warning'} statusDot>
                  {noneOk ? 'Failed' : allOk ? 'Success' : 'Partial'}
                </Badge>
              </div>

              <div className="divide-y divide-dashed divide-line rounded-lg border border-line bg-surface-subtle/50 px-4 py-2">
                <div className="flex items-center justify-between gap-3 py-2.5">
                  <span className="text-xs text-ink-muted">Borrower</span>
                  <div className="text-right">
                    <p className="text-sm font-semibold text-ink">{patron?.name || resolvedPatronCode}</p>
                    <p className="font-sans text-xs text-ink-muted">{resolvedPatronCode}</p>
                  </div>
                </div>
                {out.items.map((it) => {
                  const b = bookFor(it.copyCode);
                  return (
                    <div key={it.copyCode} className="flex items-center justify-between gap-3 py-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <SpineCover title={b?.title} genre={b?.genre} src={b?.coverUrl} size="sm" />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-ink">{b?.title || it.copyCode}</p>
                          <p className="font-sans text-xs tabular-nums text-ink-muted">
                            {it.copyCode}
                            {it.ok
                              ? it.action === 'return'
                                ? ` · returned${it.patronCode && it.patronCode !== resolvedPatronCode ? ` by ${it.patronCode}` : ''}`
                                : ` · due ${fmtDue(it.loan)}`
                              : ''}
                          </p>
                          {!it.ok && <p className="mt-0.5 text-xs text-destructive-ink">{it.error}</p>}
                        </div>
                      </div>
                      <Badge variant={it.ok ? 'success' : 'destructive'}>{it.ok ? 'Done' : 'Failed'}</Badge>
                    </div>
                  );
                })}
              </div>

              {firstRecs.length > 0 && (
                <div className="space-y-2.5">
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-ink-muted">
                    <Sparkles className="size-3.5 text-accent-ink" aria-hidden="true" />
                    Recommended for this patron
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {firstRecs.map((r) => (
                      <div
                        key={r.id}
                        className="flex items-center gap-2.5 rounded-lg border border-line bg-surface-subtle/50 p-2.5 text-xs"
                      >
                        <SpineCover title={r.title} genre={r.genre} src={r.coverUrl || dir.catalog.find((c) => c.id === r.id)?.coverUrl} size="sm" />
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-ink">{r.title}</p>
                          {(r.author || r.genre) && (
                            <p className="truncate text-[11px] text-ink-muted">
                              {[r.author, r.genre].filter(Boolean).join(' · ')}
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex flex-col gap-2.5 border-t border-line pt-4 sm:flex-row">
                <Button onClick={restart} className="flex-1">
                  <QrCode className="size-4" aria-hidden="true" />
                  Scan next item
                </Button>
              </div>
            </div>
          )}
        </Panel>

        {/* Right: Transaction Summary & Context Rail (hidden once the receipt is shown) */}
        {!out && (
        <div className="min-w-0 space-y-6">
          <Panel className="space-y-4">
            <PanelHeader
              icon={Layers}
              title="Transaction summary"
              className="border-b border-line pb-3"
            />

            {/* Verified Patron Card + Borrowing Meter */}
            <div
              className={cn(
                'space-y-3 rounded-lg border p-4',
                patron
                  ? patron.active === 0
                    ? 'border-warning/25 bg-warning/[0.08]'
                    : 'border-success/25 bg-success/[0.08]'
                  : 'border-line bg-surface-subtle/50'
              )}
            >
              <div className="flex items-center justify-between text-xs font-medium text-ink-muted">
                <span>Patron pass</span>
                {patron && patron.active === 0 && (
                  <Badge variant="warning" statusDot>
                    Inactive
                  </Badge>
                )}
                {step === 1 && !out && (
                  <button
                    type="button"
                    onClick={() => {
                      stopCamera();
                      setResumeBooks(true);
                      setStep(0);
                    }}
                    className="rounded-sm text-xs font-semibold text-accent-ink underline underline-offset-2 outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25"
                  >
                    Change
                  </button>
                )}
              </div>

              {patron ? (
                <>
                  <div className="flex items-center gap-3">
                    <Avatar
                      src={mediaUrl(patron.avatarUrl)}
                      label={patronInitials(patron.name)}
                      className="size-10 rounded-lg bg-accent text-xs font-semibold text-accent-foreground"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-ink">{patron.name}</p>
                      <p className="font-sans text-xs text-ink-muted">
                        {patron.code} · {patron.role || 'Member'}
                      </p>
                    </div>
                  </div>

                  {/* Borrowing meter (hidden while policy.borrowLimitEnabled is false) */}
                  {BORROW_LIMIT_ENABLED && (
                  <div className="space-y-1.5 border-t border-line/70 pt-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-ink-muted">Borrowing allowance</span>
                      <span
                        className={cn(
                          'font-semibold tabular-nums',
                          patronActiveCount >= BORROW_LIMIT ? 'text-warning-ink' : 'text-accent-ink'
                        )}
                      >
                        {patronActiveCount} / {BORROW_LIMIT} active
                      </span>
                    </div>
                    <div
                      role="progressbar"
                      aria-label="Patron borrowing allowance used"
                      aria-valuenow={meterUsed}
                      aria-valuemin={0}
                      aria-valuemax={BORROW_LIMIT}
                      className="h-1.5 w-full overflow-hidden rounded-full bg-surface"
                    >
                      <div
                        className={cn(
                          'h-full rounded-full transition-all duration-300',
                          patronActiveCount >= BORROW_LIMIT ? 'bg-warning' : 'bg-accent'
                        )}
                        style={{ width: `${meterPercent}%` }}
                      />
                    </div>
                  </div>
                  )}
                </>
              ) : (
                <p className="text-xs italic text-ink-muted">Waiting for a patron QR scan or code lookup…</p>
              )}
            </div>

            {/* Batch queue (hidden on the patron identity step) */}
            {step > 0 && (
            <div
              className={cn(
                'space-y-2.5 rounded-lg border p-4',
                queue.length > 0 ? 'border-info/25 bg-info/[0.08]' : 'border-line bg-surface-subtle/50'
              )}
            >
              <div className="flex items-center justify-between text-xs font-medium text-ink-muted">
                <span>Batch queue</span>
                {queue.length > 0 && <span className="tabular-nums">{queue.length}</span>}
              </div>

              {queue.length > 0 && (
                <ul className="space-y-2.5">
                  {queue.map((code) => {
                    const b = bookFor(code);
                    return (
                      <li key={code} className="flex items-center gap-3">
                        <SpineCover title={b?.title} genre={b?.genre} src={b?.coverUrl} size="sm" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-semibold text-ink">{b?.title || code}</p>
                          <p className="truncate font-sans text-[11px] text-ink-muted">
                            {code}
                            {b?.genre ? ` · ${b.genre}` : ''}
                          </p>
                        </div>
                        {!out && (
                          <button
                            type="button"
                            onClick={() => setRemoveTarget(code)}
                            title="Remove from batch queue"
                            aria-label={`Remove ${b?.title || code} from batch queue`}
                            className="flex size-8 shrink-0 items-center justify-center rounded-md border border-destructive/30 bg-destructive/10 text-destructive-ink transition-colors hover:bg-destructive hover:text-destructive-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-destructive/30"
                          >
                            <Trash2 className="size-4" aria-hidden="true" />
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}

              {queue.length === 0 && (
                <p className="text-xs italic text-ink-muted">Waiting for a copy barcode scan…</p>
              )}
            </div>
            )}

            <div className="flex items-center justify-between border-t border-line pt-3 text-xs text-ink-muted">
              <span>Standard 7-day due date</span>
              <span className="font-sans font-semibold tabular-nums text-accent-ink">{policyDue}</span>
            </div>
          </Panel>
        </div>
        )}
      </div>

      <Dialog open={confirmOpen} onClose={() => setConfirmOpen(false)} className="max-w-md">
        <div className="space-y-4">
          <div className="flex items-start gap-3">
            <span
              className={cn(
                'flex size-10 shrink-0 items-center justify-center rounded-lg border',
                queueMode === 'return'
                  ? 'border-destructive/30 bg-destructive/10 text-destructive-ink'
                  : 'border-accent/25 bg-accent-soft text-accent-ink'
              )}
            >
              {queueMode === 'return' ? (
                <RotateCcw className="size-5" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="size-5" aria-hidden="true" />
              )}
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-lg font-semibold text-ink">
                {queueMode === 'return'
                  ? 'Return these books?'
                  : queueMode === 'checkout'
                  ? 'Complete checkout?'
                  : 'Authorize this transaction?'}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                {queueMode === 'return'
                  ? `${queue.length} ${queue.length === 1 ? 'book' : 'books'} will be marked as returned.`
                  : queueMode === 'checkout'
                  ? `${queue.length} ${queue.length === 1 ? 'book' : 'books'} will be checked out to ${patron?.name || resolvedPatronCode}, due ${policyDue}.`
                  : `${queue.filter((c) => actionFor(c) === 'checkout').length} to check out and ${queue.filter((c) => actionFor(c) === 'return').length} to return.`}
              </p>
            </div>
          </div>
          <ul className="max-h-48 divide-y divide-line overflow-y-auto rounded-lg border border-line bg-surface-subtle/50 px-3">
            {queue.map((code) => (
              <li key={code} className="flex items-center justify-between gap-3 py-2 text-xs">
                <span className="min-w-0 truncate font-semibold text-ink">
                  {bookFor(code)?.title || code}{' '}
                  <span className="font-sans font-normal text-ink-muted">{code}</span>
                </span>
                <Badge variant={actionFor(code) === 'return' ? 'destructive' : 'info'}>
                  {actionFor(code) === 'return' ? 'Return' : 'Checkout'}
                </Badge>
              </li>
            ))}
          </ul>
          <div className="flex justify-end gap-2 border-t border-line pt-3">
            <Button type="button" variant="outline" onClick={() => setConfirmOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant={queueMode === 'return' ? 'destructive' : 'default'}
              onClick={() => {
                setConfirmOpen(false);
                act();
              }}
            >
              {queueMode === 'return' ? 'Return Books' : queueMode === 'checkout' ? 'Complete checkout' : 'Authorize'}
            </Button>
          </div>
        </div>
      </Dialog>

      <Dialog open={Boolean(removeTarget)} onClose={() => setRemoveTarget(null)} className="max-w-md">
        <div className="space-y-4">
          <div className="flex items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-destructive/30 bg-destructive/10 text-destructive-ink">
              <Trash2 className="size-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-lg font-semibold text-ink">Remove from batch queue?</h2>
              <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                <span className="font-semibold text-ink">
                  {bookFor(removeTarget)?.title || removeTarget}
                </span>{' '}
                <span className="font-sans">({removeTarget})</span> will be taken out of the batch queue and
                won&apos;t be part of this transaction.
              </p>
            </div>
          </div>
          <div className="flex justify-end gap-2 border-t border-line pt-3">
            <Button type="button" variant="outline" onClick={() => setRemoveTarget(null)}>
              Cancel
            </Button>
            <Button type="button" variant="destructive" onClick={confirmRemove}>
              <Trash2 className="size-4" aria-hidden="true" />
              Remove book
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}

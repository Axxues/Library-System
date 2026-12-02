import { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Camera,
  CameraOff,
  CheckCircle2,
  Clock,
  Layers,
  Printer,
  QrCode,
  RotateCcw,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import { api } from '../api.js';
import policy from '../../../shared/policy.json';
import { cn } from '../lib/cn.js';
import { Badge } from '../components/ui/badge.jsx';
import { SpineCover } from '../components/ui/book-cover.jsx';
import { Button } from '../components/ui/button.jsx';
import { Input } from '../components/ui/input.jsx';
import { PageHeader } from '../components/ui/page-header.jsx';
import { Panel, PanelHeader } from '../components/ui/panel.jsx';

const BORROW_LIMIT = policy.borrowLimit;

const STEPS = [
  { id: 'patron', label: '1. Patron identity', hint: 'Scan a membership QR or search by patron code or name.' },
  { id: 'copy', label: '2. Book copy barcodes', hint: 'Scan the accession barcode printed on each spine.' },
  { id: 'confirm', label: '3. Authorize transaction', hint: 'Verify the record, then choose checkout or return.' },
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

  const setForStep = (val) => {
    if (step === 0) {
      setPatronCode(val);
      setPatronMenuOpen(false);
    } else {
      setCopyCode(val);
      setCopyMenuOpen(false);
    }
  };

  const addBook = (explicitCode) => {
    const targetCode = (typeof explicitCode === 'string' ? explicitCode : copyCode).trim();
    const matched = bookFor(targetCode);
    if (!targetCode || !matched) return;
    const canonical = matched.copyCode;
    if (queue.includes(canonical)) return;
    setQueue((q) => [...q, canonical]);
    setCopyCode('');
    setCopyMenuOpen(false);
  };

  const removeBook = (code) => setQueue((q) => q.filter((c) => c !== code));

  const act = async (action) => {
    setBusy(true);
    const items = [];
    for (const code of queue) {
      let r;
      try {
        r = await api('/api/circulation', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ patronCode: resolvedPatronCode, copyCode: code, action }),
        });
      } catch (e) {
        items.push({
          copyCode: code,
          ok: false,
          error: e.message === 'unreachable' ? 'Cannot reach the server at localhost:4000.' : e.message,
        });
        break;
      }
      if (r.error) items.push({ copyCode: code, ok: false, error: r.error });
      else items.push({ copyCode: code, ok: true, loan: r.loan, ms: r.ms, recs: r.recommendations });
    }
    setBusy(false);
    setOut({
      action,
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
    stopCamera();
    if (patron) setPatronCode(patron.code);
    setOut(null);
    setStep((s) => Math.min(2, s + 1));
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

  const jumpToStep = (idx) => {
    if (idx < step && !out) {
      stopCamera();
      setStep(idx);
    }
  };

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
        context="Sto. Tomas Public Library · Circulation desk"
        title="Dual-QR circulation station"
        description="Verify a borrower pass, register book copy barcodes, then authorize the transaction. Every completed scan updates the shift activity stream."
        actions={
          <div className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3.5 py-1.5 text-xs font-medium text-ink-muted">
            <span className="live-dot" aria-hidden="true" />
            <span>Station online</span>
          </div>
        }
      />

      {/* Segmented 3-step indicator */}
      <nav aria-label="Circulation steps">
        <ol className="grid divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          {STEPS.map((s, idx) => {
            const isActive = idx === step && !out;
            const isDone = idx < step || !!out;
            const clickable = idx < step && !out;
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
                        isActive ? 'text-accent-ink' : 'text-ink'
                      )}
                    >
                      {s.label}
                    </p>
                    <p className="truncate text-[11px] text-ink-muted">{s.hint}</p>
                  </div>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      {/* 2-column workbench */}
      <div className="grid items-start gap-6 lg:grid-cols-[1.2fr_0.8fr]">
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
              step > 0 && !out ? (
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
                        className="pl-9 font-mono text-sm"
                        value={patronCode}
                        onFocus={() => setPatronMenuOpen(true)}
                        onBlur={() => setTimeout(() => setPatronMenuOpen(false), 150)}
                        onChange={(e) => {
                          setPatronCode(e.target.value);
                          setPatronMenuOpen(true);
                        }}
                        placeholder="Type patron code (e.g. P-0001) or search name…"
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && trimmedPatron) {
                            if (!patron && patronMatches.length > 0) {
                              setPatronCode(patronMatches[0].code);
                              setPatronMenuOpen(false);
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
                                }}
                                className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left text-xs transition-colors hover:bg-accent-soft/60 outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25"
                              >
                                <div className="flex min-w-0 items-center gap-2.5">
                                  <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-accent-soft text-[11px] font-semibold text-accent-ink">
                                    {patronInitials(p.name)}
                                  </span>
                                  <span className="truncate font-semibold text-ink">{p.name}</span>
                                </div>
                                <span className="shrink-0 font-mono text-ink-muted">{p.code}</span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                    <p className="text-xs text-ink-muted">
                      Manual lookup and barcode entry work even when no camera is attached.
                    </p>
                  </div>

                  {trimmedPatron &&
                    (patron ? (
                      <div className="flex items-center justify-between gap-3 rounded-lg border border-success/25 bg-success/[0.08] p-3.5">
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent text-xs font-semibold text-accent-foreground">
                            {patronInitials(patron.name)}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-ink">{patron.name}</p>
                            <p className="font-mono text-xs text-ink-muted">
                              {patron.code} · {patron.role || 'Active member'}
                            </p>
                          </div>
                        </div>
                        <Badge variant={patron.active === 0 ? 'warning' : 'success'} statusDot>
                          {patron.active === 0 ? 'Inactive' : 'Verified'}
                        </Badge>
                      </div>
                    ) : patronMatches.length === 0 ? (
                      <Notice>Unregistered patron code. Check the barcode on the membership pass.</Notice>
                    ) : null)}
                </div>
              )}

              {step === 1 && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-3 rounded-lg border border-line bg-surface-subtle/60 px-3.5 py-2.5 text-xs">
                    <span className="text-ink-muted">Assigned borrower</span>
                    <div className="flex min-w-0 items-center gap-2.5 font-semibold text-ink">
                      <span className="truncate">{patron?.name || resolvedPatronCode}</span>
                      <span className="font-mono text-ink-muted">{resolvedPatronCode}</span>
                      <button
                        type="button"
                        onClick={() => {
                          stopCamera();
                          setStep(0);
                        }}
                        className="rounded-sm text-xs font-semibold text-accent-ink underline underline-offset-2 outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25"
                      >
                        Change
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="scan-copy" className="text-xs font-semibold text-ink">
                      Book accession barcode
                    </label>
                    <div className="relative">
                      <Input
                        id="scan-copy"
                        className="pl-9 font-mono text-sm"
                        value={copyCode}
                        onFocus={() => setCopyMenuOpen(true)}
                        onBlur={() => setTimeout(() => setCopyMenuOpen(false), 150)}
                        onChange={(e) => {
                          setCopyCode(e.target.value);
                          setCopyMenuOpen(true);
                        }}
                        placeholder="e.g. B-COPY-001 or search title…"
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && trimmedCopy) {
                            if (book) addBook();
                            else if (copyMatches.length > 0) {
                              setCopyCode(copyMatches[0].copyCode);
                              setCopyMenuOpen(false);
                            }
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
                          {copyMatches.map((item) => (
                            <li key={item.copyCode}>
                              <button
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => {
                                  setCopyCode(item.copyCode);
                                  setCopyMenuOpen(false);
                                }}
                                className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left text-xs transition-colors hover:bg-accent-soft/60 outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25"
                              >
                                <div className="flex min-w-0 items-center gap-2.5">
                                  <SpineCover title={item.title} genre={item.genre} src={item.cover} size="sm" className="h-8 w-6 text-[9px]" />
                                  <div className="min-w-0">
                                    <p className="truncate font-semibold text-ink">{item.title}</p>
                                    <p className="font-mono text-[11px] text-ink-muted">{item.copyCode}</p>
                                  </div>
                                </div>
                                <Badge variant={item.status === 'Available' ? 'success' : 'warning'} statusDot>
                                  {item.status}
                                </Badge>
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                    <p className="text-xs text-ink-muted">
                      Accession labels use the B-COPY-### format printed on every spine.
                    </p>
                  </div>

                  {trimmedCopy &&
                    (book ? (
                      <div className="flex items-center justify-between gap-3 rounded-lg border border-line bg-surface-subtle/50 p-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <SpineCover title={book.title} genre={book.genre} src={book.cover} size="sm" />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-ink">{book.title}</p>
                            <p className="truncate text-xs text-ink-muted">
                              {book.author} · {book.genre}
                            </p>
                          </div>
                        </div>
                        <Badge variant={book.status === 'Available' ? 'success' : 'warning'} statusDot>
                          {book.status}
                        </Badge>
                      </div>
                    ) : copyMatches.length === 0 ? (
                      <Notice>Unknown copy barcode. Verify the spine label against the catalog.</Notice>
                    ) : null)}

                  {trimmedCopy && book && !queue.includes(book.copyCode) && (
                    <Button variant="outline" onClick={() => addBook(book.copyCode)} className="w-full">
                      <BookOpen className="size-4 text-accent-ink" aria-hidden="true" />
                      Add book to checkout list
                    </Button>
                  )}
                  {trimmedCopy && book && queue.includes(book.copyCode) && (
                    <p className="text-xs text-ink-muted">This copy is already in the checkout list.</p>
                  )}

                  {queue.length > 0 && (
                    <div className="space-y-2.5 rounded-lg border border-line bg-surface-subtle/50 p-3.5">
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-semibold text-ink">
                          Queued copies (<span className="tabular-nums">{queue.length}</span>)
                        </p>
                        <span className="text-xs text-ink-muted">Ready for authorization</span>
                      </div>
                      <ul className="divide-y divide-line">
                        {queue.map((code) => {
                          const b = bookFor(code);
                          return (
                            <li key={code} className="flex items-center gap-3 py-2.5 first:pt-1 last:pb-1">
                              <SpineCover title={b?.title} genre={b?.genre} src={b?.cover} size="sm" />
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-sm font-medium text-ink">{b?.title || code}</p>
                                <p className="font-mono text-xs text-ink-muted">{code}</p>
                              </div>
                              <Badge variant={b?.status === 'Available' ? 'success' : 'warning'} statusDot className="hidden sm:inline-flex">
                                {b?.status || 'Unknown'}
                              </Badge>
                              <button
                                type="button"
                                onClick={() => removeBook(code)}
                                aria-label={`Remove ${b?.title || code} from list`}
                                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-ink-muted transition-colors hover:bg-surface hover:text-destructive-ink outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25"
                              >
                                <Trash2 className="size-3.5" aria-hidden="true" />
                                <span>Remove</span>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  )}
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
                        <p className="mt-1 max-w-sm text-xs leading-relaxed text-ink-muted">
                          Align a patron ID or book barcode inside the bracket window, or enter the code manually above.
                        </p>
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
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-xs font-semibold text-accent-ink">
                        {patronInitials(patron?.name)}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-ink">{patron?.name || '—'}</p>
                        <p className="font-mono text-xs text-ink-muted">{resolvedPatronCode}</p>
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
                            <SpineCover title={b?.title} genre={b?.genre} src={b?.cover} size="sm" />
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-semibold text-ink">{b?.title || '—'}</p>
                              <p className="truncate text-xs text-ink-muted">
                                {b?.author || 'Unknown author'} · <span className="font-mono">{code}</span>
                              </p>
                            </div>
                            <Badge variant={b?.status === 'Available' ? 'success' : 'warning'} statusDot>
                              {b?.status || 'Unknown'}
                            </Badge>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex flex-col gap-2.5 pt-1 sm:flex-row">
                    <Button
                      variant="outline"
                      onClick={() => act('return')}
                      disabled={busy || queue.length === 0}
                      className="flex-1"
                    >
                      <RotateCcw className="size-4" aria-hidden="true" />
                      Process return{queue.length > 1 ? ` (${queue.length})` : ''}
                    </Button>
                    <Button
                      onClick={() => act('checkout')}
                      disabled={busy || queue.length === 0}
                      className="flex-1"
                    >
                      <CheckCircle2 className="size-4" aria-hidden="true" />
                      {busy ? 'Authorizing…' : `Complete checkout${queue.length > 1 ? ` (${queue.length})` : ''}`}
                    </Button>
                  </div>
                </div>
              )}

              {step < 2 && (
                <div className="flex justify-end border-t border-line pt-4">
                  <Button onClick={next} disabled={step === 0 ? !trimmedPatron : queue.length === 0}>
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
                          : 'Checkout could not be completed'
                        : allOk
                        ? out.action === 'return'
                          ? 'Book return confirmed'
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
                    <p className="font-mono text-xs text-ink-muted">{resolvedPatronCode}</p>
                  </div>
                </div>
                {out.items.map((it) => {
                  const b = bookFor(it.copyCode);
                  return (
                    <div key={it.copyCode} className="flex items-center justify-between gap-3 py-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <SpineCover title={b?.title} genre={b?.genre} src={b?.cover} size="sm" />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-ink">{b?.title || it.copyCode}</p>
                          <p className="font-mono text-xs tabular-nums text-ink-muted">
                            {it.copyCode}
                            {it.ok
                              ? out.action === 'return'
                                ? ' · returned'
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
                        <SpineCover title={r.title} genre={r.genre} src={r.cover || dir.catalog.find((c) => c.id === r.id)?.cover} size="sm" />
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
                <Button variant="outline" onClick={() => window.print()} className="flex-1">
                  <Printer className="size-4" aria-hidden="true" />
                  Print receipt
                </Button>
                <Button onClick={restart} className="flex-1">
                  <QrCode className="size-4" aria-hidden="true" />
                  Scan next item
                </Button>
              </div>
            </div>
          )}
        </Panel>

        {/* Right: persistent Transaction Summary & Context Rail */}
        <div className="min-w-0 space-y-6">
          <Panel className="space-y-4">
            <PanelHeader
              icon={Layers}
              title="Transaction summary"
              subtitle="Live patron card, borrowing quota, and staged batch"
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
                {patron ? (
                  <Badge variant={patron.active === 0 ? 'warning' : 'success'} statusDot>
                    {patron.active === 0 ? 'Inactive' : 'Verified'}
                  </Badge>
                ) : (
                  <Badge variant="neutral" statusDot>
                    Standby
                  </Badge>
                )}
              </div>

              {patron ? (
                <>
                  <div className="flex items-center gap-3">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent text-xs font-semibold text-accent-foreground">
                      {patronInitials(patron.name)}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-ink">{patron.name}</p>
                      <p className="font-mono text-xs text-ink-muted">
                        {patron.code} · {patron.role || 'Member'}
                      </p>
                    </div>
                  </div>

                  {/* Borrowing meter */}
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
                </>
              ) : (
                <p className="text-xs italic text-ink-muted">Waiting for a patron QR scan or code lookup…</p>
              )}
            </div>

            {/* Queued count + Mounted Copy */}
            <div
              className={cn(
                'space-y-2.5 rounded-lg border p-4',
                queue.length > 0 || book ? 'border-info/25 bg-info/[0.08]' : 'border-line bg-surface-subtle/50'
              )}
            >
              <div className="flex items-center justify-between text-xs font-medium text-ink-muted">
                <span>Batch queue</span>
                <Badge variant={queue.length > 0 ? 'info' : 'neutral'} statusDot>
                  <span className="tabular-nums">{queue.length}</span> queued
                </Badge>
              </div>

              {book ? (
                <div className="flex items-center gap-3">
                  <SpineCover title={book.title} genre={book.genre} src={book.cover} size="sm" />
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-ink">{book.title}</p>
                    <p className="truncate font-mono text-[11px] text-ink-muted">
                      {book.copyCode} · {book.genre}
                    </p>
                  </div>
                </div>
              ) : queue.length > 0 ? (
                <p className="text-xs text-ink-muted">
                  <span className="font-semibold tabular-nums text-ink">{queue.length}</span>{' '}
                  {queue.length === 1 ? 'copy' : 'copies'} staged for checkout or return.
                </p>
              ) : (
                <p className="text-xs italic text-ink-muted">Waiting for a copy barcode scan…</p>
              )}
            </div>

            <div className="flex items-center justify-between border-t border-line pt-3 text-xs text-ink-muted">
              <span>Standard 7-day due date</span>
              <span className="font-mono font-semibold tabular-nums text-accent-ink">{policyDue}</span>
            </div>
          </Panel>

          <Panel className="space-y-3">
            <PanelHeader
              icon={Clock}
              title="Shift activity"
              subtitle="Latest circulation events at this desk"
              className="border-b border-line pb-3"
            />
            {dir.recent.length === 0 ? (
              <p className="py-6 text-center text-xs text-ink-muted">No activity processed this shift.</p>
            ) : (
              <ul className="divide-y divide-line">
                {dir.recent.map((l) => (
                  <li key={l.id} className="flex items-center gap-3 py-3 first:pt-1 last:pb-1">
                    <SpineCover title={l.title} genre={l.genre} src={l.cover || bookFor(l.copyCode)?.cover} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-ink">{l.title || l.copyCode}</p>
                      <p className="truncate font-mono text-[11px] text-ink-muted">
                        {l.patronCode} · {l.copyCode}
                      </p>
                    </div>
                    <Badge variant={l.returnAt ? 'success' : 'info'} statusDot>
                      {l.returnAt ? 'Returned' : 'Loan'}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}

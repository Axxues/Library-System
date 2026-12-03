import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BrainCircuit,
  Clock,
  Database,
  HardDrive,
  RefreshCw,
  Server,
} from 'lucide-react';
import { api } from '../api.js';
import { Badge } from '../components/ui/badge.jsx';
import { Button } from '../components/ui/button.jsx';
import { PageHeader } from '../components/ui/page-header.jsx';
import { Panel, PanelHeader } from '../components/ui/panel.jsx';
import { Skeleton } from '../components/ui/skeleton.jsx';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

function formatDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

function relativeText(iso, now = Date.now()) {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return null;
  const diff = t - now;
  const abs = Math.abs(diff);
  const [size, unit] = abs < HOUR ? [MINUTE, 'minute'] : abs < DAY ? [HOUR, 'hour'] : [DAY, 'day'];
  const n = Math.max(1, Math.round(abs / size));
  return { text: `${n} ${unit}${n === 1 ? '' : 's'}`, past: diff < 0 };
}

function agoText(iso, now = Date.now()) {
  const r = relativeText(iso, now);
  if (!r) return '—';
  return r.past ? `${r.text} ago` : `in ${r.text}`;
}

function decisionText(s) {
  const { data, thresholds: t } = s;
  switch (s.decision.reason) {
    case 'insufficient-loans':
      return `Only ${data.totalLoans} completed loan${data.totalLoans === 1 ? '' : 's'} so far. ${t.minTotalLoans} are needed before a fit means anything.`;
    case 'insufficient-patrons':
      return `${data.patrons} patron${data.patrons === 1 ? ' has' : 's have'} loan history; at least ${t.minPatrons} are needed.`;
    case 'insufficient-books':
      return `${data.books} title${data.books === 1 ? ' has' : 's have'} been borrowed; at least ${t.minBooks} are needed.`;
    case 'cooldown':
      return `A run was attempted recently. The next one is allowed ${agoText(s.cooldownEndsAt)}.`;
    case 'no-model':
      return 'No usable model is being served, so the next check trains immediately.';
    case 'not-enough-new-loans':
      return `${data.newLoans} new loan${data.newLoans === 1 ? '' : 's'} since the last fit; ${t.minNewLoans} are needed to retrain.`;
    case 'stale-model':
      return 'The model is older than 24 hours and will be refreshed on the next check.';
    case 'new-loans':
      return `${data.newLoans} new loans since the last fit — a retrain is due.`;
    default:
      return 'Waiting for the next scheduled check.';
  }
}

function headline(s) {
  if (s.training.running) return { variant: 'info', label: 'Training now' };
  if (!s.autoTrain) return { variant: 'neutral', label: 'Auto-train off' };
  if (!s.trainer.available) return { variant: 'warning', label: 'No trainer on this host' };
  if (s.training.disabled) return { variant: 'warning', label: 'Trainer unavailable' };
  if (s.decision.due) return { variant: 'warning', label: 'Retrain due' };
  return { variant: 'success', label: 'Up to date' };
}

function Stat({ icon: Icon, label, value, note }) {
  return (
    <Panel padding="sm" className="min-w-0">
      <div className="flex items-center gap-1.5 text-xs font-medium text-ink-muted">
        <Icon className="size-3.5 shrink-0" aria-hidden="true" />
        <span className="truncate">{label}</span>
      </div>
      <p className="mt-1 truncate font-display text-lg font-semibold tracking-tight text-ink">{value}</p>
      {note && <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">{note}</p>}
    </Panel>
  );
}

function ThresholdRow({ label, value, need }) {
  const met = Number(value) >= Number(need);
  return (
    <div className="flex items-center justify-between gap-4 border-t border-line py-2.5 first:border-t-0 first:pt-0">
      <span className="flex min-w-0 items-center gap-2 text-sm text-ink">
        <span
          aria-hidden="true"
          className={met ? 'size-1.5 shrink-0 rounded-full bg-success-ink' : 'size-1.5 shrink-0 rounded-full bg-warning-ink'}
        />
        <span className="truncate">{label}</span>
      </span>
      <span className="shrink-0 font-sans text-xs tabular-nums text-ink-muted">
        <span className={met ? 'font-semibold text-ink' : 'font-semibold text-warning-ink'}>{value}</span>
        {' / '}
        {need}
      </span>
    </div>
  );
}

function Fact({ label, value, mono }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-t border-line py-2.5 first:border-t-0 first:pt-0">
      <dt className="shrink-0 text-xs text-ink-muted">{label}</dt>
      <dd
        className={
          mono
            ? 'min-w-0 break-all text-right font-mono text-xs text-ink'
            : 'min-w-0 break-words text-right text-xs font-medium text-ink'
        }
      >
        {value}
      </dd>
    </div>
  );
}

export default function MlStatus() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const alive = useRef(true);

  const load = useCallback(async ({ quiet = false } = {}) => {
    if (!quiet) setRefreshing(true);
    try {
      const next = await api('/api/ml/status');
      if (!alive.current) return;
      setData(next);
      setError('');
    } catch (err) {
      if (!alive.current) return;
      setError(err.message === 'admin required' ? 'Only admins can see training status.' : 'Could not read the training status.');
    } finally {
      if (alive.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    alive.current = true;
    load();
    // The trainer only changes state every few hours, but a run in flight should
    // show up without a manual reload.
    const id = setInterval(() => load({ quiet: true }), 30_000);
    return () => {
      alive.current = false;
      clearInterval(id);
    };
  }, [load]);

  if (loading) {
    return (
      <div className="space-y-6 text-ink" aria-busy="true">
        <PageHeader context="Administration" title="Recommender training" description="Loading the current model and training state." />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-20 w-full rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-56 w-full rounded-xl" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-6 text-ink">
        <PageHeader context="Administration" title="Recommender training" />
        <Panel padding="sm">
          <p role="alert" className="p-3 text-sm text-destructive-ink">{error}</p>
        </Panel>
      </div>
    );
  }

  const state = headline(data);
  const now = Date.now();
  const { model, artifact, data: stats, thresholds: t, training } = data;
  const coverage = model.loaded && model.users > 0 ? Math.round((model.activeUsers / model.users) * 100) : 0;
  const lastResult = training.lastResult;

  return (
    <div className="space-y-6 text-ink">
      <PageHeader
        context="Administration"
        title="Recommender training"
        description="What the recommender is serving, whether the background fit would run right now, and why."
        badge={<Badge variant={state.variant}>{state.label}</Badge>}
        actions={
          <Button variant="outline" onClick={() => load()} disabled={refreshing}>
            <RefreshCw className={refreshing ? 'size-4 animate-spin' : 'size-4'} aria-hidden="true" />
            Refresh
          </Button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          icon={BrainCircuit}
          label="Serving"
          value={data.serving === 'model' ? 'Trained model' : 'Baseline rules'}
          note={data.serving === 'model' ? `${model.factors} factors` : 'No usable artifact'}
        />
        <Stat
          icon={Clock}
          label="Last trained"
          value={model.trainedAt ? agoText(model.trainedAt, now) : 'Never'}
          note={model.trainedAt ? formatDateTime(model.trainedAt) : 'No artifact on disk'}
        />
        <Stat
          icon={Activity}
          label="Personalised patrons"
          value={`${model.activeUsers ?? 0} / ${model.users ?? 0}`}
          note={`${coverage}% have a learned vector`}
        />
        <Stat
          icon={RefreshCw}
          label="Auto-train"
          value={data.autoTrain ? 'On' : 'Off'}
          note={data.autoTrain ? 'Startup, every 6 h, after a return' : 'ML_AUTO_TRAIN=0'}
        />
      </div>

      <Panel>
        <PanelHeader
          icon={Activity}
          title="Next training decision"
          subtitle={decisionText(data)}
          action={
            <Badge variant={data.decision.due ? 'warning' : 'neutral'}>
              {data.decision.due ? 'Due now' : `Blocked: ${data.decision.reason}`}
            </Badge>
          }
        />
        <div className="mt-4">
          <ThresholdRow label="Completed loans" value={stats.totalLoans} need={t.minTotalLoans} />
          <ThresholdRow label="Patrons with history" value={stats.patrons} need={t.minPatrons} />
          <ThresholdRow label="Titles borrowed" value={stats.books} need={t.minBooks} />
          <ThresholdRow label="New loans since last fit" value={stats.newLoans} need={t.minNewLoans} />
        </div>
        <p className="mt-3 border-t border-line pt-3 text-xs leading-relaxed text-ink-muted">
          A run also needs {Math.round(t.cooldownMs / HOUR)} hours since the previous attempt, and a model older than{' '}
          {Math.round(t.maxAgeMs / HOUR)} hours counts as stale. One fit runs at a time; requests never wait for it.
        </p>
      </Panel>

      <div className="grid gap-3 lg:grid-cols-2">
        <Panel>
          <PanelHeader
            icon={Database}
            title="Model being served"
            subtitle={artifact.present ? 'Read from server/ml/artifacts/model.json' : 'No artifact file found'}
            action={
              artifact.present ? (
                <Badge variant={artifact.synthetic ? 'warning' : 'success'}>
                  {artifact.synthetic ? 'Synthetic — ignored' : 'Real'}
                </Badge>
              ) : (
                <Badge variant="neutral">Missing</Badge>
              )
            }
          />
          <dl className="mt-4">
            <Fact label="Trained at" value={formatDateTime(model.trainedAt || artifact.trainedAt)} />
            <Fact label="Age" value={model.ageDays === null || model.ageDays === undefined ? '—' : `${model.ageDays} day${model.ageDays === 1 ? '' : 's'}`} />
            <Fact label="Factors" value={model.factors ?? artifact.factors ?? '—'} />
            <Fact label="Patrons in artifact" value={model.users ?? 0} />
            <Fact label="Titles in artifact" value={model.items ?? 0} />
            <Fact label="Non-zero item vectors" value={model.activeItems ?? 0} />
            <Fact label="Artifact size" value={artifact.present ? `${Math.round(artifact.bytes / 1024)} KB` : '—'} />
          </dl>
          {model.loaded && model.activeUsers < model.users && (
            <p className="mt-3 flex items-start gap-2 rounded-lg border border-warning/25 bg-warning/[0.12] p-2.5 text-xs leading-relaxed text-warning-ink">
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
              <span>
                {model.users - model.activeUsers} of {model.users} patrons have an all-zero vector, so they fall back to the
                rule-based ranking. That is a data limit — ALS cannot learn a patron with no loan history.
              </span>
            </p>
          )}
        </Panel>

        <Panel>
          <PanelHeader
            icon={Server}
            title="Trainer"
            subtitle="The Python fit that rewrites the artifact"
            action={
              <Badge variant={data.trainer.available ? 'success' : 'neutral'}>
                {data.trainer.available ? 'Ready' : data.trainer.reason}
              </Badge>
            }
          />
          <dl className="mt-4">
            <Fact label="Interpreter" value={data.trainer.python || '—'} mono />
            <Fact label="Auto-train" value={data.autoTrain ? 'Enabled' : 'Disabled by ML_AUTO_TRAIN'} />
            <Fact label="Running now" value={training.running ? 'Yes' : 'No'} />
            <Fact label="Last attempt" value={training.lastAttemptAt ? agoText(new Date(training.lastAttemptAt).toISOString(), now) : 'None since start'} />
            <Fact
              label="Last result"
              value={lastResult ? (lastResult.ok ? 'Succeeded' : `Failed: ${lastResult.error || 'unknown error'}`) : '—'}
            />
            <Fact label="Cooldown ends" value={data.cooldownEndsAt ? formatDateTime(data.cooldownEndsAt) : '—'} />
          </dl>
          {!data.trainer.available && (
            <p className="mt-3 flex items-start gap-2 rounded-lg border border-line bg-surface-subtle p-2.5 text-xs leading-relaxed text-ink-muted">
              <HardDrive className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
              <span>
                {data.trainer.reason === 'disabled'
                  ? 'Background training is switched off here. In a deployment without Python the GitHub Actions workflow fits the model weekly and commits the artifact instead.'
                  : 'This host cannot start the trainer, so the artifact only changes when it is replaced and redeployed.'}
              </span>
            </p>
          )}
        </Panel>
      </div>
    </div>
  );
}

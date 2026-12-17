import { appendWalkFixes, distanceBetween, emptyWalk, type WalkFix } from './walk';

export const minute = 60_000;
export type Motion = { time: number; kind: 'walk' | 'idle' | 'transport' };
export type Sample = { fixes: WalkFix[]; steps: number; meters?: number };
export type Place = Pick<WalkFix, 'latitude' | 'longitude'>;
export type Span = { start: number; end: number; moving: number; closed: boolean };
export type Options = { minimum: number; home?: Place; alerts: boolean; recover: boolean };
export const defaults: Options = { minimum: 15, alerts: false, recover: true };

// Replaying Core Motion history makes the result independent of JS timer delivery.
export function walkingSpans(events: Motion[], from: number, now: number) {
  const spans: Span[] = [];
  let active: Span | undefined;
  const close = () => {
    if (active) spans.push({ ...active, closed: true });
    active = undefined;
  };
  const ordered = [...events].sort((a, b) => a.time - b.time);
  for (const [i, { time, kind }] of ordered.entries()) {
    const start = Math.max(from, Math.round(time));
    const end = Math.min(now, Math.round(ordered[i + 1]?.time ?? now));
    if (end < from || start > now) continue;
    if (kind === 'transport') { close(); continue; }
    if (active && start - active.end >= 5 * minute) close();
    if (kind !== 'walk' || end <= start) continue;
    if (!active) active = { start, end, moving: 0, closed: false };
    active.end = end;
    active.moving += end - start;
  }
  if (active) {
    if (now - active.end >= 5 * minute) close();
    else spans.push(active);
  }
  return spans;
}

export function atHome(span: Span, now: number, fixes: WalkFix[], home?: Place) {
  if (!home || now - span.end < 90_000 || !fixes.length) return false;
  const origin = { ...home, timestamp: 0, accuracy: 0 };
  const last = fixes[fixes.length - 1];
  return span.end - last.timestamp <= 90_000 && distanceBetween(last, origin) <= 90
    && fixes.some(fix => distanceBetween(fix, origin) > 160);
}

export function composeWalk(span: Span, sample: Sample, options: Options) {
  const { start, end, moving } = span;
  const duration = end - start;
  if (duration < options.minimum * minute || moving < duration * 0.75
    || sample.steps < 35 * moving / minute) return null;
  const fixes = sample.fixes.filter(fix => (fix.speed ?? 0) <= 4);
  const { progress, route } = appendWalkFixes({ progress: emptyWalk, route: [] }, fixes, start, end);
  // A full-interval pedometer estimate replaces a partial GPS total, never adds it twice.
  const partial = route.length < 2 || route[0].timestamp - start > minute
    || end - route[route.length - 1].timestamp > minute || progress.movingMs < moving * 0.65;
  const useEstimate = options.recover && partial && !!sample.meters && sample.meters > 0;
  const distanceMeters = useEstimate ? sample.meters! : progress.distanceMeters;
  if (!Number.isFinite(distanceMeters) || distanceMeters <= 0 || distanceMeters > 4 * moving / 1000) return null;
  const source = useEstimate ? 'estimated' : partial ? 'partial' : 'gps';
  return {
    id: `auto-${source}-${start}`, startedAt: start, endedAt: end, steps: sample.steps,
    route, clock: { activeMs: duration, resumedAt: null },
    progress: { ...progress, movingMs: moving, distanceMeters },
  };
}

export function walkSource(id: string) {
  if (id.startsWith('auto-estimated-')) return 'Automatic · Estimated distance';
  if (id.startsWith('auto-partial-')) return 'Automatic · Partial GPS';
  if (id.startsWith('auto-gps-')) return 'Automatic · GPS';
  return '';
}

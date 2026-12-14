import type { CompletedSession } from '../db/queries';
import { getWalkingPeriods } from './calendar';

type Best = { value: number; date: number; id?: string };
type Period = { distance: number; steps: number | null };
type Winners<K extends string> = Record<K, Best | null>;

function better(previous: Best | null, value: number | null, date: number, id?: string): Best | null {
  if (value === null || (previous && (previous.value > value ||
    (previous.value === value && previous.date >= date)))) return previous;
  return { value, date, id };
}

function add(periods: Map<number, Period>, date: number, walk: CompletedSession) {
  const period = periods.get(date) ?? { distance: 0, steps: null };
  period.distance += walk.walking_distance_meters;
  if (walk.steps !== null) period.steps = (period.steps ?? 0) + walk.steps;
  periods.set(date, period);
}

function bestPeriod(periods: Map<number, Period>) {
  const best: Winners<'distance' | 'steps'> = { distance: null, steps: null };
  for (const [date, period] of periods) {
    best.distance = better(best.distance, period.distance, date);
    best.steps = better(best.steps, period.steps, date);
  }
  return best;
}

export function recordHighlights(walks: CompletedSession[]) {
  const session: Winners<'distance' | 'steps' | 'duration' | 'average' | 'peak'> = {
    distance: null, steps: null, duration: null, average: null, peak: null,
  };
  const days = new Map<number, Period>();
  const weeks = new Map<number, Period>();
  let distance = 0;
  let steps: number | null = null;
  for (const walk of walks) {
    const { started_at: date, id } = walk;
    distance += walk.walking_distance_meters;
    if (walk.steps !== null) steps = (steps ?? 0) + walk.steps;
    session.distance = better(session.distance, walk.walking_distance_meters, date, id);
    session.steps = better(session.steps, walk.steps, date, id);
    session.duration = better(session.duration, walk.elapsed_duration, date, id);
    if (walk.moving_duration > 0) {
      session.average = better(session.average, walk.average_speed, date, id);
      session.peak = better(session.peak, walk.maximum_speed, date, id);
    }
    const { today, week } = getWalkingPeriods(date);
    add(days, today, walk);
    add(weeks, week, walk);
  }
  return { session, day: bestPeriod(days), week: bestPeriod(weeks),
    lifetime: { distance, steps, walks: walks.length } };
}

// Numeric results for the standalone GPS replay.
export function calculateWalkingRecords(walks: CompletedSession[]) {
  const { session, day, week } = recordHighlights(walks);
  const values = (group: Record<string, Best | null>) =>
    Object.fromEntries(Object.entries(group).map(([key, best]) => [key, best?.value ?? null]));
  return { session: values(session), day: values(day), week: values(week) };
}

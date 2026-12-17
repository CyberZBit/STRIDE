import type { SQLiteDatabase } from 'expo-sqlite';
import { atHome, composeWalk, minute, walkingSpans, type Motion, type Options, type Sample } from '../domain/automatic';
import { saveWalk } from './walks';

export type AutoWalk = NonNullable<ReturnType<typeof composeWalk>>;
export type AutoSensors = {
  autoActivities(from: number, to: number): Promise<Motion[] | null>;
  autoSample(from: number, to: number): Promise<Sample | null>;
  pruneAuto(before: number): Promise<void>;
};

export async function readSetting(db: SQLiteDatabase, key: string) {
  return (await db.getFirstAsync<{value: string}>('SELECT value FROM settings WHERE key = ?', key))?.value;
}

export async function setSetting(db: SQLiteDatabase, key: string, value: string) {
  await db.runAsync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', key, value);
}

// Process in chronological order. Advance only after successful writes. The cursor
// also prevents a walk the user deleted from returning on the next history scan.
export async function reconcile(db: SQLiteDatabase, sensors: AutoSensors, options: Options,
  since: number, now: number, cancelled: () => boolean, finish = false) {
  const cursor = Number(await readSetting(db, 'auto.cursor') ?? 0);
  const from = Math.max(Math.ceil(since), cursor, now - 7 * 86400000);
  const saved: AutoWalk[] = [];
  let current: AutoWalk | null = null;
  if (now <= from) return { saved, current };
  const events = await sensors.autoActivities(Math.max(since, from - 10 * minute), now);
  if (!events) throw Error('Motion history unavailable');
  // Empty results can be temporary when the device is locked.
  if (!events.length) return;
  let next = Math.max(from, now - 10 * minute);
  for (const span of walkingSpans(events, from, now)) {
    if (cancelled()) return;
    const eligible = span.end - span.start >= options.minimum * minute;
    if (!span.closed && !finish) next = Math.min(next, span.start);
    if (!eligible) continue;
    const sample = await sensors.autoSample(span.start, span.end);
    if (!sample) throw Error('Step history unavailable');
    const closed = span.closed || finish || atHome(span, now, sample.fixes, options.home);
    const walk = composeWalk(span, sample, options);
    if (closed) next = Math.max(next, span.end);
    if (!walk || cancelled()) continue;
    const overlaps = await db.getFirstAsync(
      "SELECT 1 FROM sessions WHERE status = 'completed' AND started_at < ? AND ended_at > ? LIMIT 1",
      span.end, span.start,
    );
    if (overlaps || cancelled()) continue;
    if (!closed) current = walk;
    else {
      await saveWalk(db, walk);
      saved.push(walk);
    }
  }
  if (cancelled()) return;
  await setSetting(db, 'auto.cursor', String(next));
  await sensors.pruneAuto(next);
  return { saved, current };
}

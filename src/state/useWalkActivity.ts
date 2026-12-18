import { requireOptionalNativeModule } from 'expo';
import { useCallback, useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { formatDistance, formatDuration, type DistanceUnit } from '../domain/units';
import { activeWalkTime, type WalkClock } from '../domain/walk';

type ActivityWalk = {
  id: string;
  clock: WalkClock;
  paused: boolean;
  endedAt?: number;
  progress: { distanceMeters: number };
};

const native = requireOptionalNativeModule<{
  setWalkActivity(id: string, timerStartedAt: number, distance: string, paused: boolean, elapsed: string): Promise<void>;
  clearWalkActivities(): Promise<void>;
}>('StrideNative');

export function useWalkActivity(unit: DistanceUnit) {
  const last = useRef<{ key: string; time: number } | null>(null);
  const pending = useRef(Promise.resolve());

  const lastId = useRef<string | undefined>(undefined);
  const latest = useRef<ActivityWalk | null>(null);
  const sync = useCallback((walk: ActivityWalk | null) => {
    latest.current = walk;
    if (!native) return;
    const time = Date.now();
    const step = walk && walk.endedAt === undefined ? walk : null;
    const distance = step ? `${formatDistance(step.progress.distanceMeters, unit)} ${unit}` : '';
    const id = step?.id.replace(/^auto-(estimated|gps|partial)-/, 'live-');
    const key = step ? `${id}/${step.paused}/${distance}` : '';
    if (last.current?.key === key && (!step || step.paused || time - last.current.time < 45_000)) return;
    last.current = { key, time };
    const previousId = lastId.current;
    lastId.current = id;
    const push = async () => {
      if (previousId && step && previousId !== id) await native.clearWalkActivities();
      return step ? native.setWalkActivity(
        id!, (step.clock.resumedAt ?? time) - step.clock.activeMs, distance, step.paused,
        formatDuration(activeWalkTime(step.clock, time)),
      ) : native.clearWalkActivities();
    };
    // Keep updates ordered so ending a walk cannot leave an older activity on screen.
    pending.current = pending.current.then(push).catch((error: unknown) => {
      if (last.current?.time === time) last.current = null;
      console.warn('STRIDE could not update the Lock Screen walk.', error);
    });
  }, [unit]);

  useEffect(() => {
    // ActivityKit can decline a new activity in the background. Retry on open.
    const listener = AppState.addEventListener('change', state => {
      if (state === 'active' && latest.current) {
        last.current = null;
        sync(latest.current);
      }
    });
    return () => listener.remove();
  }, [sync]);
  return sync;
}

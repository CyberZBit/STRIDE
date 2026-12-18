import { AutoRevision, useAutomatic } from './useAutomatic';
import { useRouter } from 'expo-router';
import { createContext, type PropsWithChildren, useContext, useEffect, useMemo, useState } from 'react';
import { WalkSessionScreen } from '../ui/WalkSessionScreen';
import { usePreferences } from './preferences';
import { useWalk } from './useWalk';
import { useWalkActivity } from './useWalkActivity';

const WalkSessionContext = createContext<(ReturnType<typeof useWalk> & { auto: ReturnType<typeof useAutomatic> }) | null>(null);

export function WalkSessionProvider({ children }: PropsWithChildren) {
  const router = useRouter();
  const { unit } = usePreferences();
  function onSaved(id: string) {
    router.push({ pathname: '/walk/[id]', params: { id, finished: '1' } });
  }
  const manual = useWalk(onSaved);
  const auto = useAutomatic(manual.restoring || !!manual.walk, onSaved);
  const sync = useWalkActivity(unit);
  const [now, setNow] = useState(Date.now);
  const live = useMemo(() => {
    const sample = auto.current;
    if (!sample || manual.walk) return null;
    // The sample's end is a snapshot, not the end of the session. Keep the
    // running clock anchored to the detected start.
    return {
      id: sample.id, startedAt: sample.startedAt,
      progress: sample.progress, route: sample.route, steps: sample.steps,
      paused: false, clock: { activeMs: 0, resumedAt: sample.startedAt },
    };
  }, [auto.current, manual.walk]);
  const start = live?.startedAt;
  useEffect(() => {
    if (start === undefined) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [start]);

  const tracking = live && auto.current ? {
    ...manual, walk: live, elapsed: Math.max(now, auto.current.endedAt) - live.startedAt,
    busy: auto.busy, message: auto.error || null,
    pause: () => auto.pause(sample => manual.adoptPaused({
      ...live, id: sample.id, progress: sample.progress, route: sample.route, steps: sample.steps,
      startedAt: sample.startedAt, clock: { activeMs: sample.clock.activeMs, resumedAt: null },
    })),
    finish: () => auto.change('finish'),
  } : manual;
  const { walk, elapsed } = tracking;
  useEffect(() => { sync(walk); }, [sync, walk, elapsed]);

  return (
    <WalkSessionContext.Provider value={{ ...tracking, auto }}>
      <AutoRevision.Provider value={auto.revision}>
        {children}
      </AutoRevision.Provider>
      {walk ? <WalkSessionScreen tracking={tracking} walk={walk} unit={unit} /> : null}
    </WalkSessionContext.Provider>
  );
}

export function useWalkSession() {
  const tracking = useContext(WalkSessionContext);
  if (!tracking) throw new Error('STRIDE walk session is unavailable.');
  return tracking;
}

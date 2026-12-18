import { requireOptionalNativeModule } from 'expo';
import * as Location from 'expo-location';
import { useSQLiteContext } from 'expo-sqlite';
import { createContext, useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { readSetting, reconcile, setSetting, type AutoSensors, type AutoWalk } from '../db/automatic';
import { defaults, minute, type Options } from '../domain/automatic';

type Status = { since: number; running: boolean; storageError: boolean };
const native = requireOptionalNativeModule<AutoSensors & {
  autoStatus(): Promise<Status>;
  enableAuto(enabled: boolean): Promise<void>;
  allowWalkAlerts(): Promise<boolean>;
  walkAlert(id: string, title: string, message: string): Promise<void>;
}>('StrideNative');
export const AutoRevision = createContext(0);
const permissionHelp = 'In iPhone Settings, allow Always and Precise Location for STRIDE and enable Motion & Fitness.';

export function useAutomatic(manual: boolean, onSaved: (id: string) => void) {
  const db = useSQLiteContext();
  const [options, setOptions] = useState(defaults);
  const [status, setStatus] = useState<Status>({ since: 0, running: false, storageError: false });
  const [current, setCurrent] = useState<AutoWalk | null>(null);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const manualRef = useRef(manual);
  const enabled = useRef(false);
  const generation = useRef(0);
  const pending = useRef(Promise.resolve());
  const savedCallback = useRef(onSaved);
  savedCallback.current = onSaved;
  const lastAlert = useRef(0);
  const enqueue = useCallback((task: () => Promise<void>, message: string) => {
    pending.current = pending.current.then(task).catch(() => setError(message));
    return pending.current;
  }, []);

  const scan = useCallback((finish = false, takeOver?: (walk: AutoWalk) => void) => {
    if (!native?.autoStatus) return Promise.resolve();
    const epoch = generation.current;
    const cancelled = () => manualRef.current || epoch !== generation.current;
    return enqueue(async () => {
      if (cancelled()) return;
      const state = await native.autoStatus();
      enabled.current = state.since > 0;
      setStatus(state);
      const raw = await readSetting(db, 'auto.options');
      const prefs: Options = { ...defaults, ...(raw ? JSON.parse(raw) : {}) };
      setOptions(prefs);
      if (!state.since) { setCurrent(null); return; }
      if (!state.running) { setError(permissionHelp); setCurrent(null); return; }
      const result = await reconcile(db, native, prefs, state.since, Date.now(), cancelled, finish);
      if (cancelled()) return;
      if (!result) {
        if (finish || takeOver) setError('Could not read the latest movement. Please try again.');
        return;
      }
      setError('');
      if (takeOver && result.current) {
        // Serialize the handoff with scans so auto-save cannot race a pause.
        generation.current++;
        manualRef.current = true;
        takeOver(result.current);
        setCurrent(null);
        return;
      }
      setCurrent(result.current);
      if (result.saved.length) setRevision(v => v + 1);
      const live = result.current;
      if (finish && result.saved.length) savedCallback.current(result.saved[result.saved.length - 1].id);
      if (live && prefs.alerts && lastAlert.current !== live.startedAt) {
        lastAlert.current = live.startedAt;
        await native.walkAlert('stride-start', 'Walk detected', 'STRIDE is recording your walk.');
      }
      if (result.saved.length && prefs.alerts) {
        const count = result.saved.length;
        await native.walkAlert('stride-end', count === 1 ? 'Walk saved' : `${count} walks saved`, 'See your walks in History.');
      }
    }, 'Could not sync automatic walks. STRIDE will retry when your phone is unlocked.');
  }, [db, enqueue]);

  useEffect(() => {
    manualRef.current = manual;
    if (manual || !native?.autoStatus) { setCurrent(null); return; }
    void scan();
    const listener = AppState.addEventListener('change', state => {
      if (state === 'active') void scan();
    });
    return () => { generation.current++; listener.remove(); };
  }, [manual, scan]);

  const live = !!current;
  useEffect(() => {
    if (manual || busy || !status.since) return;
    let scanning = false;
    const timer = setInterval(() => {
      if (!enabled.current || scanning) return;
      scanning = true;
      void scan().finally(() => { scanning = false; });
    }, live ? 5000 : minute / 2);
    return () => clearInterval(timer);
  }, [manual, busy, live, status.since, scan]);

  async function change(action: 'enable' | 'disable' | 'home' | 'alerts' | 'options' | 'finish', patch: Partial<Options> = {}) {
    if (!native?.autoStatus || busy) return;
    setBusy(true);
    setError('');
    generation.current++;
    try {
      await pending.current;
      if (action === 'finish') { await scan(true); return; }
      if (action === 'enable') {
        if (!(await Location.requestForegroundPermissionsAsync()).granted ||
            !(await Location.requestMotionActivityPermissionsAsync()).granted ||
            !(await Location.requestBackgroundPermissionsAsync()).granted) {
          setError(permissionHelp);
          return;
        }
        await native.enableAuto(true);
      } else if (action === 'disable') {
        await native.enableAuto(false);
        setCurrent(null);
      } else {
        const next = { ...options, ...patch };
        if (action === 'home') {
          const fix = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
          if (fix.coords.accuracy === null || fix.coords.accuracy > 75) {
            setError('Location is too imprecise. Try again near a window.');
            return;
          }
          next.home = { latitude: fix.coords.latitude, longitude: fix.coords.longitude };
        }
        if (action === 'alerts' && next.alerts && !await native.allowWalkAlerts()) {
          setError('Allow notifications for STRIDE in iPhone Settings.');
          return;
        }
        await setSetting(db, 'auto.options', JSON.stringify(next));
        setOptions(next);
      }
      await scan();
    } catch { setError('Could not update automatic tracking. Check your iPhone permissions and try again.'); }
    finally { setBusy(false); }
  }
  async function pause(takeOver: (walk: AutoWalk) => void) {
    if (!current || busy || manualRef.current) return;
    setBusy(true);
    try { await scan(false, takeOver); }
    finally { setBusy(false); }
  }
  return { status, options, current, revision, error, busy, change, pause, available: !!native?.autoStatus };
}

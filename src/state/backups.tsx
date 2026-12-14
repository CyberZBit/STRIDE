import { requireOptionalNativeModule } from 'expo';
import { useSQLiteContext } from 'expo-sqlite';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type PropsWithChildren } from 'react';
import { AppState } from 'react-native';
import { exportSnapshot, importSnapshot } from '../db/backups';

type Status = { folder: string | null; last: number | null };
type Action = 'choose' | 'now' | 'disable' | 'restore' | 'auto';
type State = { status: Status; busy: boolean; message: string; error: boolean; run: (action: Action) => Promise<void> };
const Context = createContext<State | null>(null);
const native = requireOptionalNativeModule<{
  backupStatus(): Promise<Status>;
  chooseBackupFolder(): Promise<boolean>;
  disableBackup(): Promise<void>;
  backupTempPath(): Promise<string>;
  commitBackup(): Promise<boolean>;
  pickRestore(): Promise<string | null>;
  clearBackupTemp(): Promise<void>;
}>('StrideNative');

export function BackupProvider({ children }: PropsWithChildren) {
  const db = useSQLiteContext();
  const [status, setStatus] = useState<Status>({ folder: null, last: null });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState(false);
  const working = useRef(false);

  const run = useCallback(async (action: Action) => {
    if (working.current) return;
    if (!native?.backupStatus) {
      setError(true);
      setMessage('Backups require an updated iPhone build.');
      return;
    }
    working.current = true;
    setBusy(true);
    let usedTemp = false;
    try {
      if (action === 'auto') {
        const saved = await native.backupStatus();
        setStatus(saved);
        if (!saved.folder || (saved.last && Date.now() - saved.last < 7 * 86400000)) return;
      }
      setMessage('');
      setError(false);
      if (action === 'disable') {
        await native.disableBackup();
        setMessage('Weekly backups are off. Existing files are unchanged.');
      } else if (action === 'restore') {
        usedTemp = true;
        const path = await native.pickRestore();
        if (!path) return;
        const count = await importSnapshot(db, path);
        setMessage(count ? `Restored ${count} ${count === 1 ? 'walk' : 'walks'}.` : 'No missing walks found.');
      } else {
        if (action === 'choose' && !await native.chooseBackupFolder()) return;
        usedTemp = true;
        await exportSnapshot(db, await native.backupTempPath());
        const cleaned = await native.commitBackup();
        setMessage(cleaned ? 'Backup saved to your folder.' : 'Backup saved. Some older backups could not be removed.');
      }
    } catch {
      setError(true);
      setMessage(action === 'restore' ? 'Restore failed. Check the STRIDE backup file. Your walks are unchanged.' :
        'Backup failed. Check storage and folder access, or choose the folder again.');
    } finally {
      if (usedTemp) await native.clearBackupTemp().catch(() => undefined);
      await native.backupStatus().then(setStatus).catch(() => undefined);
      working.current = false;
      setBusy(false);
    }
  }, [db]);

  useEffect(() => {
    void run('auto');
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') void run('auto');
    });
    return () => subscription.remove();
  }, [run]);

  return <Context.Provider value={{status, busy, message, error, run}}>{children}</Context.Provider>;
}

export function useBackups() {
  const value = useContext(Context);
  if (!value) throw Error('Missing backup provider');
  return value;
}

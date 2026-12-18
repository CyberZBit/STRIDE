import { Alert, Text, View } from 'react-native';
import { formatSessionDate } from '../domain/calendar';
import { useBackups } from '../state/backups';
import { ActionLink, ActionRow, Disclosure, Divider, Group, Note } from './SettingsList';
import { colors, fonts } from './theme';

export function Backups() {
  const { status, busy, run, error, message } = useBackups();

  function restore() {
    Alert.alert('Restore walks?', 'Choose a trusted STRIDE backup in Files. Only missing walks and routes will be added. Your current walks and settings stay as they are.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Choose backup', onPress: () => void run('restore') },
    ]);
  }

  return (
    <View style={{ gap: 8 }}>
      <Group>
        <Disclosure icon="icloud" color="#24A6DB" label="Weekly backups" value={status.folder ? 'On' : 'Off'}>
          {status.folder ? <Note>Folder · {status.folder}{'\n'}Last saved · {status.last ? formatSessionDate(status.last) : 'Never'}</Note> :
            <Note>Choose a private folder in iCloud Drive or on this iPhone. The first backup saves immediately.</Note>}
          <Note>STRIDE saves again when you open it after seven days. It keeps the latest 10 backups. Files include your GPS routes and have no extra password.</Note>
          {status.folder ? <ActionLink label="Back up now" disabled={busy} onPress={() => void run('now')} /> : null}
          <ActionLink label={status.folder ? 'Change folder' : 'Choose backup folder'} disabled={busy} onPress={() => void run('choose')} />
          {status.folder ? <ActionLink destructive label="Turn off weekly backups" disabled={busy} onPress={() => void run('disable')} /> : null}
        </Disclosure>
        <Divider />
        <ActionRow icon="arrow.counterclockwise" color="#6059D9" label="Restore missing walks" disabled={busy} onPress={restore} />
      </Group>
      {busy || message ? <Text accessibilityLiveRegion="polite" style={{
        fontFamily: fonts.body, fontSize: 14, marginHorizontal: 13, color: error ? colors.danger : colors.muted,
      }}>{busy ? 'Working…' : message}</Text> : null}
    </View>
  );
}

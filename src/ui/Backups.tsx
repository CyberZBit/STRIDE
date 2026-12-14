import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { formatSessionDate } from '../domain/calendar';
import { useBackups } from '../state/backups';
import { Icon } from './Icon';
import { Panel, SectionHeading } from './layout';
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
    <View style={styles.section}>
      <SectionHeading>Backups</SectionHeading>
      <Panel>
        <View style={styles.body}>
          <View style={styles.header}>
            <Icon name="cloud" color={colors.accent} size={23} />
            <Text style={styles.label}>Weekly backup {status.folder ? 'on' : 'off'}</Text>
          </View>
          <Text style={styles.detail}>
            {status.folder ? `Folder · ${status.folder}\nLast saved · ${status.last ? formatSessionDate(status.last) : 'Never'}` :
              'Choose a private folder in iCloud Drive or on this iPhone. The first backup saves immediately.'}
          </Text>
          <Text style={styles.detail}>STRIDE saves again when you open it after seven days. It keeps the latest 10 backups. Files include your GPS routes and have no extra password.</Text>
          {busy || message ? <Text accessibilityLiveRegion="polite" style={[styles.detail, error && styles.error]}>
            {busy ? 'Working…' : message}
          </Text> : null}
        </View>
        {status.folder ? <Action label="Back up now" onPress={() => void run('now')} /> : null}
        <Action label={status.folder ? 'Change folder' : 'Choose backup folder'} onPress={() => void run('choose')} />
        <Action label="Restore missing walks" onPress={restore} />
        {status.folder ? <Action label="Turn off weekly backups" onPress={() => void run('disable')} /> : null}
      </Panel>
    </View>
  );
}

function Action({ label, onPress }: { label: string; onPress: () => void }) {
  const { busy } = useBackups();
  return <Pressable disabled={busy} accessibilityRole="button" onPress={onPress}
    style={({ pressed }) => [styles.action, (pressed || busy) && { opacity: 0.5 }]}>
    <Text style={styles.link}>{label}</Text>
    <Icon name="chevron" size={13} />
  </Pressable>;
}

const styles = StyleSheet.create({
  section: { gap: 11 },
  body: { padding: 17, gap: 10 },
  header: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  label: { fontFamily: fonts.emphasis, color: colors.text, fontSize: 16 },
  detail: { fontFamily: fonts.body, color: colors.muted, fontSize: 14, lineHeight: 20 },
  action: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    borderColor: colors.border, borderTopWidth: 1, paddingHorizontal: 17, minHeight: 50 },
  link: { fontFamily: fonts.emphasis, color: colors.accent, fontSize: 15 },
  error: { color: colors.danger },
});

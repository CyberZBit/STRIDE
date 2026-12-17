import { Alert, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { useWalkSession } from '../state/walkSession';
import { ChoiceControl, Panel, SectionHeading } from './layout';
import { colors, fonts } from './theme';

export function AutomaticSettings() {
  const { auto } = useWalkSession();
  const { status, options, change, busy, error } = auto;
  const enabled = status.since > 0;
  const action = (label: string, run: () => void) => (
    <Pressable accessibilityRole="button" disabled={busy || !auto.available} onPress={run} style={styles.action}>
      <Text style={[styles.button, busy && { opacity: 0.5 }]}>{label}</Text>
    </Pressable>
  );
  function disable() {
    Alert.alert('Turn off automatic walks?', 'This clears temporary routes and any unfinished automatic walk. Saved walks will stay in History.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Turn off', style: 'destructive', onPress: () => void change('disable') },
    ]);
  }
  return <View style={styles.section}>
    <SectionHeading>Automatic walks</SectionHeading>
    <Panel>
      <View style={styles.body}>
        <Text style={styles.title}>{status.running ? 'Monitoring for walks' : enabled ? 'Monitoring paused' : 'Detect walks automatically'}</Text>
        <Text style={styles.detail}>Uses continuous location and motion in the background. Temporary GPS points stay on this iPhone for up to a week. This uses more battery.</Text>
        {auto.available ? action(enabled ? 'Turn off automatic walks' : 'Enable automatic walks',
          enabled ? disable : () => void change('enable')) : <Text style={styles.detail}>Requires the iPhone app.</Text>}
        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        {error ? action('Open iPhone Settings', () => void Linking.openSettings()) : null}
        {status.storageError ? <Text style={styles.error}>Could not write GPS points. Check available storage.</Text> : null}
        {enabled ? <>
          <Text style={styles.title}>Minimum walk length</Text>
          <ChoiceControl label="Minimum walk length" disabled={busy}
            choices={['5', '10', '15', '20'].map(value => ({ value, label: value + ' min' }))}
            value={String(options.minimum)} onChange={value => void change('options', { minimum: Number(value) })} />
          <Text style={styles.detail}>Walks end after five minutes without walking, or sooner when you stop at home.</Text>
          {action(options.home ? 'Update home to current location' : 'Use current location as home', () => void change('home'))}
          {options.home ? action('Forget home', () => void change('options', { home: undefined })) : null}
          <Text style={styles.title}>Recover missed walks</Text>
          <Text style={styles.detail}>Use motion history to estimate distance when GPS is missing. Routes show only recorded points.</Text>
          <ChoiceControl label="Recover missed walks" disabled={busy} choices={toggle} value={options.recover ? 'on' : 'off'}
            onChange={v => void change('options', { recover: v === 'on' })} />
          <Text style={styles.title}>Walk notifications</Text>
          <ChoiceControl label="Walk notifications" disabled={busy} choices={toggle} value={options.alerts ? 'on' : 'off'}
            onChange={v => void change('alerts', { alerts: v === 'on' })} />
        </> : null}
      </View>
    </Panel>
  </View>;
}
const toggle = [{ label: 'Off', value: 'off' }, { label: 'On', value: 'on' }] as const;
const styles = StyleSheet.create({
  section: { gap: 11 },
  body: { padding: 17, gap: 10 },
  title: { color: colors.text, fontFamily: fonts.emphasis, fontSize: 15 },
  detail: { color: colors.muted, fontFamily: fonts.body, fontSize: 14, lineHeight: 20 },
  action: { justifyContent: 'center', minHeight: 44 },
  button: { color: colors.accent, fontFamily: fonts.emphasis, fontSize: 15 },
  error: { color: colors.danger, fontFamily: fonts.body, fontSize: 14 },
});

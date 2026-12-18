import Constants from 'expo-constants';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { usePreferences } from '../../state/preferences';
import { AutomaticSettings } from '../../ui/AutomaticSettings';
import { Backups } from '../../ui/Backups';
import { ChoiceControl, ScreenFrame } from '../../ui/layout';
import { Disclosure, Divider, Group, Note, Setting } from '../../ui/SettingsList';
import { colors, fonts } from '../../ui/theme';

const choices = [
  { label: 'Kilometres', value: 'km' },
  { label: 'Miles', value: 'mi' },
] as const;

export default function Settings() {
  const { unit, busy, error, setUnit } = usePreferences();
  const version = Constants.expoConfig?.version;

  return (
    <ScreenFrame>
      <Text accessibilityRole="header" style={styles.title}>Settings</Text>
      <ScrollView contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="never">
        <AutomaticSettings />
        <Group>
          <Disclosure icon="ruler.fill" color="#1384EF" label="Distance units"
            value={choices.find(choice => choice.value === unit)?.label}>
            <ChoiceControl label="Distance units" value={unit} choices={choices} disabled={busy}
              onChange={next => void setUnit(next)} />
          </Disclosure>
          <Divider />
          <Setting icon="calendar" color="#F04445" label="Calendar" detail="Stockholm time · Weeks start on Monday" />
        </Group>
        {error ? <Note error>{error}</Note> : null}
        <Backups />
        {version ? <Group>
          <Setting icon="info.circle" color="#797980" label="STRIDE" value={`Version ${version}`} />
        </Group> : null}
      </ScrollView>
    </ScreenFrame>
  );
}

const styles = StyleSheet.create({
  title: { color: colors.text, fontFamily: fonts.emphasis, fontSize: 21, textAlign: 'center', paddingVertical: 12 },
  content: { alignSelf: 'center', width: '100%', maxWidth: 560, paddingHorizontal: 16,
    paddingTop: 10, paddingBottom: 32, gap: 20 },
});

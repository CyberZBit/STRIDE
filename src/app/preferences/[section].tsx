import { useLocalSearchParams, useRouter } from 'expo-router';
import { usePreferences } from '../../state/preferences';
import { useWalkSession } from '../../state/walkSession';
import { useBackups } from '../../state/backups';
import { AutomaticSettings } from '../../ui/AutomaticSettings';
import { Backups } from '../../ui/Backups';
import { ChoiceControl } from '../../ui/layout';
import { MorePage } from '../../ui/MorePage';
import { ActionRow, Divider, Group, Note, Setting } from '../../ui/SettingsList';

const choices = [{ label:'Kilometres', value:'km' }, { label:'Miles', value:'mi' }] as const;

export default function Preferences() {
  const { section } = useLocalSearchParams<{section:string}>();
  const router = useRouter();
  const { unit, busy, error, setUnit } = usePreferences();
  const { auto } = useWalkSession();
  const { status } = useBackups();
  if (section === 'walking') return <MorePage title="Automatic walks"><AutomaticSettings /></MorePage>;
  if (section === 'backups') return <MorePage title="Backup & restore"><Backups /></MorePage>;
  if (section === 'units') return <MorePage title="Distance units">
    <ChoiceControl label="Distance units" value={unit} choices={choices} disabled={busy}
      onChange={next => void setUnit(next)} />
    {error && <Note error>{error}</Note>}
  </MorePage>;
  return <MorePage title="Settings">
    <Group>
      <ActionRow icon="figure.walk" color="#FF7938" label="Automatic walks"
        value={auto.status.running ? 'On' : auto.status.since ? 'Paused' : 'Off'}
        onPress={() => router.push('/preferences/walking')} />
      <Divider />
      <ActionRow icon="ruler.fill" color="#1384EF" label="Distance units" value={unit === 'km' ? 'Kilometres' : 'Miles'}
        onPress={() => router.push('/preferences/units')} />
      <Divider />
      <ActionRow icon="icloud" color="#6059D9" label="Backup & restore" value={status.folder ? 'Weekly' : undefined}
        onPress={() => router.push('/preferences/backups')} />
    </Group>
    <Group><Setting icon="calendar" color="#F04445" label="Calendar" detail="Stockholm time · Weeks start on Monday" /></Group>
  </MorePage>;
}

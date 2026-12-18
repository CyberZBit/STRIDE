import { Alert, Linking, View } from 'react-native';
import { useWalkSession } from '../state/walkSession';
import { ChoiceControl } from './layout';
import { ActionLink, Disclosure, Divider, Group, Note, Toggle } from './SettingsList';
import { colors } from './theme';

const durations = ['5', '10', '15', '20'].map(value => ({ value, label: value + ' min' }));

export function AutomaticSettings() {
  const { auto } = useWalkSession();
  const { status, options, change, busy, error } = auto;
  const enabled = status.since > 0;
  function disable() {
    Alert.alert('Turn off automatic walks?', 'This clears temporary routes and any unfinished automatic walk. Saved walks will stay in History.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Turn off', style: 'destructive', onPress: () => void change('disable') },
    ]);
  }

  return <>
    <View style={{ gap: 8 }}>
      <Group>
        <Toggle icon="figure.walk" color={colors.accent} label="Automatic walks"
          detail={!auto.available ? 'Requires the iPhone app.' : status.running ? 'Monitoring for walks' :
            enabled ? 'Monitoring paused' : 'Detect walks automatically'}
          checked={enabled} disabled={busy || !auto.available}
          onChange={enabled ? disable : () => void change('enable')} />
      </Group>
      <View style={{ paddingHorizontal: 10 }}>
        <Note>Background location and motion tracking use more battery. Temporary GPS points stay on this iPhone for up to a week.</Note>
        {error ? <>
          <Note error>{error}</Note>
          <ActionLink label="Open iPhone Settings" disabled={busy || !auto.available} onPress={() => void Linking.openSettings()} />
        </> : null}
        {status.storageError ? <Note error>Could not write GPS points. Check available storage.</Note> : null}
      </View>
    </View>
    {enabled ? <Group>
      <Disclosure icon="stopwatch" color="#FA950C" label="Minimum walk length" value={options.minimum + ' min'}>
        <ChoiceControl label="Minimum walk length" disabled={busy} choices={durations}
          value={String(options.minimum)} onChange={value => void change('options', { minimum: Number(value) })} />
        <Note>Walks end after five minutes without walking, or sooner when you stop at home.</Note>
      </Disclosure>
      <Divider />
      <Disclosure icon="house.fill" color="#2CB66B" label="Home location" value={options.home ? 'Saved' : 'Not set'}>
        <Note>Walks can end sooner when you stop at home.</Note>
        <ActionLink label={options.home ? 'Update home to current location' : 'Use current location as home'}
          disabled={busy || !auto.available} onPress={() => void change('home')} />
        {options.home ? <ActionLink destructive label="Forget home" disabled={busy || !auto.available}
          onPress={() => void change('options', { home: undefined })} /> : null}
      </Disclosure>
      <Divider />
      <Toggle icon="clock.arrow.circlepath" color="#9559DC" label="Recover missed walks"
        detail="Motion estimates missing distance. Routes show GPS points only."
        disabled={busy} checked={options.recover} onChange={() => void change('options', { recover: !options.recover })} />
      <Divider />
      <Toggle icon="bell.fill" color="#EC4269" label="Walk notifications"
        disabled={busy} checked={options.alerts} onChange={() => void change('alerts', { alerts: !options.alerts })} />
    </Group> : null}
  </>;
}

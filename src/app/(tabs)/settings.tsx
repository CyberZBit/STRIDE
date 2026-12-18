import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { Group, ActionRow, Setting } from '../../ui/SettingsList';
import { MorePage } from '../../ui/MorePage';

export default function More() {
  const router = useRouter();
  const version = Constants.expoConfig?.version;
  return <MorePage title="More" root>
    <Group>
      <ActionRow icon="map.fill" color="#FF7938" label="Explored map"
        detail="Your routes and newly explored areas" onPress={() => router.push('/explored')} />
    </Group>
    <Group>
      <ActionRow icon="gearshape.fill" color="#80838B" label="Settings"
        detail="Walking, distance units and backups" onPress={() => router.push('/preferences/settings')} />
    </Group>
    {version && <Group><Setting icon="info.circle" color="#54545C" label="STRIDE" value={'Version ' + version} /></Group>}
  </MorePage>;
}

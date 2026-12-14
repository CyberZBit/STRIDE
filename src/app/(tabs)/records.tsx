import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { readCompletedSessions } from '../../db/queries';
import { calculateMilestones } from '../../domain/milestones';
import { recordHighlights } from '../../domain/records';
import { formatDistance, formatDuration, formatSpeed, formatSteps, type DistanceUnit } from '../../domain/units';
import { usePreferences } from '../../state/preferences';
import { useFocusedQuery } from '../../state/useFocusedQuery';
import { Icon } from '../../ui/Icon';
import { EmptyState, Page, PageHeader, SectionHeading } from '../../ui/layout';
import { ProgressBar } from '../../ui/MilestoneBoard';
import { colors, fonts } from '../../ui/theme';

const date = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Stockholm', day: 'numeric', month: 'short', year: 'numeric',
});
const metrics = {
  distance: ['Farthest walk', 'distance'], steps: ['Most steps', 'steps'],
  duration: ['Longest time', 'timer'], average: ['Fastest average', 'speed'], peak: ['Top speed', 'speed'],
} as const;
type Highlight = ReturnType<typeof recordHighlights>;
type Metric = keyof typeof metrics;
type Period = 'session' | 'day' | 'week';

function Bests({ period, data, unit }: { period: Period; data: Highlight; unit: DistanceUnit }) {
  const router = useRouter();
  const keys: Metric[] = period === 'session' ? ['distance', 'steps', 'duration', 'average', 'peak'] : ['distance', 'steps'];
  return (
    <View style={styles.section}>
      <SectionHeading>{{ session: 'Single walk', day: 'Best day', week: 'Best week' }[period]}</SectionHeading>
      {keys.map(key => {
        const best = key === 'distance' || key === 'steps' ? data[period][key] : data.session[key];
        if (!best) return null;
        const { value, id } = best;
        const formatted = key === 'distance' ? `${formatDistance(value, unit)} ${unit}` :
          key === 'steps' ? formatSteps(value) : key === 'duration' ? formatDuration(value) : formatSpeed(value, unit);
        const [label, icon] = metrics[key];
        const content = (
          <>
            <Icon name={icon} size={21} color={colors.accent} />
            <View style={styles.copy}>
              <Text style={styles.label}>{key === 'distance' && period !== 'session' ? 'Most distance' : label}</Text>
              <Text style={styles.date}>{period === 'week' ? 'Week of ' : ''}{date.format(best.date)}</Text>
            </View>
            <Text style={styles.value} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{formatted}</Text>
            {id ? <Icon name="chevron" size={12} /> : null}
          </>
        );
        return id ? (
            <Pressable key={key} accessibilityRole="link"
              onPress={() => router.push({ pathname: '/walk/[id]', params: { id } })}
              style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
              {content}
            </Pressable>
        ) : <View key={key} style={styles.row}>{content}</View>;
      })}
    </View>
  );
}

export default function Records() {
  const router = useRouter();
  const { unit } = usePreferences();
  const result = useFocusedQuery(readCompletedSessions);
  const stats = useMemo(() => result.status === 'loaded' ? {
    bests: recordHighlights(result.data), goals: calculateMilestones(result.data),
  } : null, [result]);
  const totals = stats?.bests.lifetime;
  return (
    <Page>
      <PageHeader title="Records" />
      {!stats || !totals ? <Text style={styles.detail}>
        {result.status === 'error' ? 'Could not load your walks.' : 'Loading walks…'}
      </Text> : (
        <>
          <View style={styles.summary}>
            <Text style={styles.caption}>LIFETIME DISTANCE</Text>
            <Text style={styles.number} adjustsFontSizeToFit numberOfLines={1}>
              {formatDistance(totals.distance, unit)}<Text style={styles.unit}> {unit}</Text>
            </Text>
            <Text style={styles.detail}>
              {formatSteps(totals.walks)} {totals.walks === 1 ? 'walk' : 'walks'}
              {totals.steps !== null ? `   ·   ${formatSteps(totals.steps)} recorded steps` : ''}
            </Text>
          </View>
            <Pressable accessibilityRole="link" onPress={() => router.push('/milestones')}
              style={({ pressed }) => [styles.awards, pressed && styles.pressed]}>
              <View style={styles.medal}><Icon name="medal" size={28} color={colors.accent} /></View>
              <View style={styles.progress}>
                <View style={styles.heading}>
                  <Text style={styles.label}>Milestones</Text>
                  <Text style={styles.date}>{stats.goals.unlocked} / {stats.goals.total}</Text>
                </View>
                <ProgressBar value={stats.goals.unlocked} total={stats.goals.total} />
              </View>
              <Icon name="chevron" size={14} />
            </Pressable>
          {totals.walks === 0 ?
            <EmptyState icon="records" title="No personal bests yet" description="Finish a walk to set your first record." /> :
            (['session', 'day', 'week'] as const).map(period =>
              <Bests key={period} data={stats.bests} unit={unit} period={period} />)}
        </>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  summary: { gap: 2 },
  caption: { fontFamily: fonts.emphasis, color: colors.muted, fontSize: 12, letterSpacing: 1.5 },
  number: { fontFamily: fonts.display, color: colors.accent, fontSize: 72, letterSpacing: -1, marginTop: -7 },
  unit: { fontSize: 32, letterSpacing: 0 },
  detail: { fontFamily: fonts.body, color: colors.muted, fontSize: 15 },
  awards: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16,
    backgroundColor: colors.surface, borderRadius: 18 },
  medal: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.accentWash },
  heading: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 5 },
  progress: { flex: 1, gap: 9 },
  section: { gap: 5 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: 1, borderColor: colors.border, paddingVertical: 12 },
  pressed: { opacity: 0.6 },
  copy: { flex: 1, minWidth: 0, gap: 3 },
  label: { fontFamily: fonts.emphasis, fontSize: 16, color: colors.text },
  date: { fontFamily: fonts.body, fontSize: 13, color: colors.muted },
  value: { flexShrink: 1, maxWidth: '45%', textAlign: 'right', fontFamily: fonts.emphasis, fontSize: 17, color: colors.text },
});

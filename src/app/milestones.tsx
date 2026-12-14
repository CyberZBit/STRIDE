import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, Text } from 'react-native';
import { readCompletedSessions } from '../db/queries';
import { calculateMilestones } from '../domain/milestones';
import { useFocusedQuery } from '../state/useFocusedQuery';
import { usePreferences } from '../state/preferences';
import { Page, PageHeader } from '../ui/layout';
import { MilestoneBoard } from '../ui/MilestoneBoard';
import { colors, fonts } from '../ui/theme';

export default function Milestones() {
  const router = useRouter();
  const result = useFocusedQuery(readCompletedSessions);
  const goals = useMemo(() => result.status === 'loaded' ? calculateMilestones(result.data) : null, [result]);
  const { unit } = usePreferences();
  return (
    <Page>
      <Pressable accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center' }}
        onPress={() => router.canGoBack() ? router.back() : router.replace('/records')}>
        <Text style={{ color: colors.accent, fontFamily: fonts.emphasis, fontSize: 16 }}>‹  Records</Text>
      </Pressable>
      <PageHeader title="Milestones" />
      {goals ? <MilestoneBoard milestones={goals} unit={unit} /> :
        <Text style={{ color: colors.muted }}>{result.status === 'error' ? 'Could not load milestones.' : 'Loading…'}</Text>}
    </Page>
  );
}

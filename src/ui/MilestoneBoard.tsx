import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { milestoneGroups, type calculateMilestones, type MilestoneGroup } from '../domain/milestones';
import { formatDistance, formatSteps, type DistanceUnit } from '../domain/units';
import { Icon } from './Icon';
import { Panel } from './layout';
import { colors, fonts } from './theme';

type Milestones = ReturnType<typeof calculateMilestones>;
type Goal = Milestones['groups'][MilestoneGroup][number];

const groupDescriptions: Record<MilestoneGroup, string> = {
  walk: 'Your best results in a single walk.',
  day: 'Your best results in a Stockholm calendar day.',
  week: 'Your best results in a week, Monday to Sunday.',
  lifetime: 'Totals across your saved walks.',
  streaks: 'Your longest streaks of consecutive days and weeks.',
};

function formatGoal(value: number, unit: Goal['unit'], distanceUnit: DistanceUnit): string {
  if (unit === 'distance') return `${formatDistance(value, distanceUnit)} ${distanceUnit}`;
  if (unit === 'time') {
    const minutes = Math.floor(value / 60_000);
    const hours = Math.floor(minutes / 60);
    const remainder = minutes % 60;
    if (!hours) return `${minutes} min`;
    return remainder ? `${formatSteps(hours)} h ${remainder} min` : `${formatSteps(hours)} h`;
  }
  return `${formatSteps(value)} ${unit}${value === 1 ? '' : 's'}`;
}

export function ProgressBar({ value, total }: { value: number; total: number }) {
  const percent = Math.min(100, Math.floor(value / total * 100));
  return (
    <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: percent }} style={styles.track}>
      <View style={[styles.fill, { width: `${percent}%` }]} />
    </View>
  );
}

function GoalRow({ goal, unit }: { goal: Goal; unit: DistanceUnit }) {
  const [expanded, setExpanded] = useState(false);
  const next = goal.targets.find(target => goal.progress < target);
  return (
    <View style={styles.goal}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded }}
        onPress={() => setExpanded(!expanded)} style={styles.toggle}>
        <View style={styles.row}>
          <Text style={styles.title}>{goal.label}</Text>
          <Icon name={expanded ? 'down' : 'chevron'} size={12} />
        </View>
        {next === undefined ? <Text style={styles.unlocked}>All targets reached</Text> : (
          <>
            <Text style={styles.detail}>{formatGoal(goal.progress, goal.unit, unit)} of {formatGoal(next, goal.unit, unit)}</Text>
            <ProgressBar value={goal.progress} total={next} />
          </>
        )}
      </Pressable>
      {expanded ? goal.targets.map(target => (
        <View key={target} style={styles.tier}>
          <Text style={styles.detail}>{formatGoal(target, goal.unit, unit)}</Text>
          {goal.progress >= target ? <Text style={styles.unlocked}>Earned</Text> : <Text style={styles.detail}>Locked</Text>}
        </View>
      )) : null}
    </View>
  );
}

export function MilestoneBoard({ milestones, unit }: { milestones: Milestones; unit: DistanceUnit }) {
  const [group, setGroup] = useState<MilestoneGroup | null>(null);
  return (
    <View style={styles.board}>
      <Text style={styles.hero}>{milestones.unlocked} of {milestones.total} earned</Text>
      <ProgressBar value={milestones.unlocked} total={milestones.total} />
      {milestoneGroups.map(({ label, value }) => {
        const goals = milestones.groups[value];
        const total = goals.reduce((sum, goal) => sum + goal.targets.length, 0);
        const earned = goals.reduce((sum, goal) => sum + goal.targets.filter(t => t <= goal.progress).length, 0);
        const open = group === value;
        return (
          <Panel key={value}>
            <Pressable style={styles.card} accessibilityRole="button" accessibilityState={{ expanded: open }}
              onPress={() => setGroup(open ? null : value)}>
              <View style={styles.row}>
                <Text style={styles.title}>{label}</Text>
                <Text style={styles.count}>{earned} / {total}</Text>
                <Icon name={open ? 'down' : 'chevron'} size={14} />
              </View>
              <Text style={styles.detail}>{groupDescriptions[value]}</Text>
            </Pressable>
            {open ? goals.map(goal => <GoalRow key={goal.label} goal={goal} unit={unit} />) : null}
          </Panel>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  board: { gap: 12 },
  card: { gap: 8, padding: 15 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { flex: 1, color: colors.text, fontFamily: fonts.emphasis, fontSize: 16 },
  hero: { color: colors.text, fontFamily: fonts.display, fontSize: 32 },
  count: { color: colors.accent, fontFamily: fonts.emphasis, fontSize: 15 },
  detail: { color: colors.muted, fontFamily: fonts.body, fontSize: 14, lineHeight: 20 },
  track: { height: 5, borderRadius: 3, overflow: 'hidden', backgroundColor: colors.border },
  fill: { height: '100%', backgroundColor: colors.accent },
  goal: { paddingHorizontal: 15, borderTopWidth: 1, borderColor: colors.border },
  toggle: { gap: 8, paddingVertical: 16 },
  tier: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 8,
    borderTopWidth: 1, borderColor: colors.border },
  unlocked: { color: colors.accent, fontFamily: fonts.emphasis, fontSize: 14, lineHeight: 20 },
});

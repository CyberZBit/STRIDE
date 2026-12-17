import { RouteMap } from '../../ui/RouteMap';
import { useLocalSearchParams, useRouter } from 'expo-router';
import type { SQLiteDatabase } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import { readWalkingOverview } from '../../db/queries';
import { formatHomeDate, formatWalkLabel, getWalkingPeriods } from '../../domain/calendar';
import { formatDuration, formatDistance, formatSteps } from '../../domain/units';
import { usePreferences } from '../../state/preferences';
import { useFocusedQuery } from '../../state/useFocusedQuery';
import { useWalkSession } from '../../state/walkSession';
import { Icon } from '../../ui/Icon';
import { Page, SectionHeading } from '../../ui/layout';
import { colors, fonts } from '../../ui/theme';

export default function Home() {
  const { unit } = usePreferences();
  const router = useRouter();
  const { walkSession, walkAction } = useLocalSearchParams<{ walkSession?: string; walkAction?: string }>();
  const [now, setNow] = useState(Date.now);
  const tracking = useWalkSession();
  const { walk, auto } = tracking;
  const live = auto.current;
  const { today, week, tomorrow } = getWalkingPeriods(now);
  const readOverview = useCallback(
    (db: SQLiteDatabase) => readWalkingOverview(db, today, week, tomorrow),
    [today, week, tomorrow, walk?.id],
  );
  const overview = useFocusedQuery(readOverview);
  const data = overview.status === 'loaded' ? overview.data : undefined;

  useEffect(() => {
    const refresh = () => setNow(Date.now());
    const timer = setInterval(refresh, 60_000);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    if (!walkSession || !walkAction || tracking.busy) return;
    const apply = () => {
      router.setParams({ walkSession: undefined, walkAction: undefined });
      if (walkSession !== walk?.id) return;
      if (walkAction === 'pause') tracking.pause();
      if (walkAction === 'resume' && walk.paused && walk.endedAt === undefined) void tracking.startOrResume();
      if (walkAction === 'end') void tracking.finish();
    };
    if (AppState.currentState === 'active') {
      apply();
      return;
    }
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') apply();
    });
    return () => subscription.remove();
  }, [router, tracking, walk, walkAction, walkSession]);

  return (
    <Page>
      <View style={styles.header}>
        <View style={styles.brand}>
          <View style={styles.brandMark} accessible={false}>
            <View style={[styles.markLine, styles.markLineShort]} />
            <View style={styles.markLine} />
          </View>
          <Text accessibilityRole="header" style={styles.wordmark}>STRIDE</Text>
        </View>
        <View style={styles.date}>
          <Icon name="calendar" size={14} />
          <Text style={styles.dateLabel}>{formatHomeDate(now)}</Text>
        </View>
      </View>

      <View style={styles.hero}>
        <Text style={styles.caption}>TODAY</Text>
        <Text style={styles.number} numberOfLines={1} adjustsFontSizeToFit>
          {data ? formatDistance(data.todayMeters, unit) : '—'}<Text style={styles.unit}> {unit}</Text>
        </Text>
        <Text style={styles.week}>
          This week   <Text style={styles.highlight}>{data ? formatDistance(data.weekMeters, unit) : '—'} {unit}</Text>
          {data ? `   ·   ${data.weekWalks} ${data.weekWalks === 1 ? 'walk' : 'walks'}` : ''}
        </Text>
      </View>

      <View style={styles.startArea}>
        {live ? <>
          <SectionHeading>Automatic walk in progress</SectionHeading>
          <Text style={styles.label}>{formatDistance(live.progress.distanceMeters, unit)} {unit}   ·   {formatSteps(live.steps)} steps   ·   {formatDuration(live.endedAt - live.startedAt)}</Text>
          <RouteMap live route={live.route} />
          <Pressable disabled={auto.busy} accessibilityRole="button" style={styles.startButton} onPress={() => void auto.change('finish')}>
            <Text style={styles.startLabel}>{auto.busy ? 'Saving…' : 'End walk'}</Text>
          </Pressable>
        </> : <Pressable disabled={tracking.busy || !!walk} accessibilityRole="button"
          onPress={tracking.startOrResume} style={({ pressed }) => [styles.startButton, pressed && styles.pressed]}>
          <Icon name="walk" color={colors.accentInk} size={23} />
          <Text style={styles.startLabel}>{tracking.busy ? 'Starting…' : 'Start walk'}</Text>
        </Pressable>}
        {auto.status.since && auto.error ? <Text style={styles.error}>{auto.error}</Text> : null}
        {tracking.message ? <Text style={styles.note}>{tracking.message}</Text> : null}
      </View>

      <View>
        <View style={styles.header}>
          <SectionHeading>Recent walks</SectionHeading>
            <Pressable accessibilityRole="link" onPress={() => router.push('/history')} style={styles.all}>
              <Text style={styles.link}>See all</Text>
              <Icon name="arrow" color={colors.accent} size={14} />
            </Pressable>
        </View>
        {overview.status === 'error' ? <Text style={styles.error}>Could not read your walks.</Text> : null}
        {overview.status === 'loading' ? <Text style={styles.note}>Loading walks…</Text> : null}
        {data?.recent.length === 0 ? <Text style={styles.note}>Your first walk will appear here when you finish it.</Text> : null}
        {data?.recent.map(session => {
          const label = formatWalkLabel(session.started_at);
          return (
              <Pressable key={session.id} accessibilityRole="link"
                onPress={() => router.push({ pathname: '/walk/[id]', params: { id: session.id } })}
                style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
                <View style={styles.stamp}>
                  <Text style={styles.month}>{label.month}</Text>
                  <Text style={styles.day}>{label.day}</Text>
                </View>
                <View style={styles.copy}>
                  <Text style={styles.label} numberOfLines={1}>{label.time} walk</Text>
                  <Text style={styles.note}>{label.start}  ·  {formatDuration(session.elapsed_duration)}</Text>
                </View>
                <Text style={styles.distance} numberOfLines={1}>{formatDistance(session.walking_distance_meters, unit)} {unit}</Text>
                <Icon name="chevron" size={13} />
              </Pressable>
          );
        })}
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  brandMark: {
    width: 36, height: 36, borderRadius: 10, justifyContent: 'center', alignItems: 'center',
    flexDirection: 'row', gap: 4, backgroundColor: colors.accent, overflow: 'hidden',
  },
  markLine: {
    width: 5, height: 22, borderRadius: 2, backgroundColor: colors.accentInk, transform: [{ skewX: '-20deg' }],
  },
  markLineShort: { height: 13, marginTop: 7 },
  wordmark: { fontFamily: fonts.display, fontSize: 35, color: colors.text, letterSpacing: 1.1 },
  date: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  dateLabel: { fontFamily: fonts.emphasis, fontSize: 13, color: colors.muted },
  hero: { alignItems: 'center', paddingVertical: 8 },
  caption: { color: colors.muted, fontFamily: fonts.emphasis, fontSize: 13, letterSpacing: 2 },
  number: { color: colors.text, fontFamily: fonts.display, fontSize: 108, letterSpacing: -2, marginTop: -7 },
  unit: { color: colors.accent, fontFamily: fonts.display, fontSize: 38, letterSpacing: 0 },
  week: { fontFamily: fonts.body, fontSize: 15, color: colors.muted, marginTop: 4 },
  highlight: { fontFamily: fonts.emphasis, color: colors.text },
  startArea: { gap: 10 },
  startButton: { backgroundColor: colors.accent, flexDirection: 'row', alignItems: 'center',
    justifyContent: 'center', minHeight: 60, borderRadius: 16, gap: 9 },
  startLabel: { fontFamily: fonts.emphasis, fontSize: 18, color: colors.accentInk },
  pressed: { opacity: 0.65 },
  all: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 },
  link: { fontFamily: fonts.emphasis, fontSize: 14, color: colors.accent },
  row: { flexDirection: 'row', gap: 10, alignItems: 'center', paddingVertical: 13,
    borderBottomWidth: 1, borderColor: colors.border },
  stamp: { width: 46, minHeight: 48, paddingVertical: 4, alignItems: 'center', justifyContent: 'center',
    borderRadius: 12, backgroundColor: colors.surface },
  month: { fontFamily: fonts.emphasis, fontSize: 10, letterSpacing: 0.7, color: colors.accent },
  day: { fontFamily: fonts.display, fontSize: 22, lineHeight: 24, color: colors.text },
  copy: { flex: 1, minWidth: 0, gap: 3 },
  label: { fontFamily: fonts.emphasis, fontSize: 15, color: colors.text },
  distance: { fontFamily: fonts.emphasis, fontSize: 16, color: colors.text },
  note: { fontFamily: fonts.body, fontSize: 13, lineHeight: 19, color: colors.muted },
  error: { fontFamily: fonts.body, fontSize: 14, color: colors.danger },
});

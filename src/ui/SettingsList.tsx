import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { useState, type PropsWithChildren, type ReactNode } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { Icon } from './Icon';
import { colors, fonts } from './theme';

type Row = {
  icon: SymbolViewProps['name'];
  color: string;
  label: string;
  detail?: string;
  value?: string;
  disabled?: boolean;
};

export function Group({ children }: PropsWithChildren) {
  return <View style={styles.group}>{children}</View>;
}

export function Divider() {
  return <View style={styles.divider} />;
}

export function Note({ children, error }: PropsWithChildren<{ error?: boolean }>) {
  return <Text accessibilityRole={error ? 'alert' : undefined}
    style={[styles.note, error && { color: colors.danger }]}>{children}</Text>;
}

export function Setting({ icon, color, label, detail, value, trailing }: Row & { trailing?: ReactNode }) {
  return <View style={styles.row}>
    <View accessible={false} style={[styles.tile, { backgroundColor: color }]}>
      <SymbolView name={icon} size={18} tintColor="#FFFFFF" />
    </View>
    <View style={styles.copy}>
      <Text style={styles.label}>{label}</Text>
      {detail ? <Text style={styles.detail}>{detail}</Text> : null}
    </View>
    {value ? <Text style={styles.value}>{value}</Text> : null}
    {trailing}
  </View>;
}

export function Toggle({ checked, onChange, ...row }: Row & {
  checked: boolean; onChange: () => void;
}) {
  return <Setting {...row} trailing={
    <Switch accessibilityLabel={row.label} value={checked} disabled={row.disabled}
      trackColor={{ true: colors.accent }} onValueChange={onChange} />
  } />;
}

type Action = { onPress: () => void; disabled?: boolean };

export function ActionRow({ onPress, expanded, ...row }: Row & Action & { expanded?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ expanded, disabled: row.disabled }}
    disabled={row.disabled} onPress={onPress}
    style={({ pressed }) => (pressed || row.disabled) && styles.dim}>
    <Setting {...row} trailing={<Icon name={expanded ? 'down' : 'chevron'} size={14} color="#96969E" />} />
  </Pressable>;
}

export function Disclosure({ children, ...row }: PropsWithChildren<Row>) {
  const [open, setOpen] = useState(false);
  return <>
    <ActionRow {...row} expanded={open} onPress={() => setOpen(!open)} />
    {open ? <View style={styles.options}>{children}</View> : null}
  </>;
}

export function ActionLink({ label, onPress, disabled, destructive }: Action & {
  label: string; destructive?: boolean;
}) {
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.link, (pressed || disabled) && styles.dim]}>
    <Text style={[styles.action, destructive && { color: colors.danger }]}>{label}</Text>
  </Pressable>;
}

const styles = StyleSheet.create({
  group: { backgroundColor: colors.surface, borderRadius: 22, overflow: 'hidden' },
  divider: { marginLeft: 57, height: StyleSheet.hairlineWidth, backgroundColor: '#343437' },
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 11,
    minHeight: 55, gap: 12 },
  tile: { width: 31, height: 31, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  copy: { flex: 1, gap: 2 },
  label: { fontFamily: fonts.body, color: colors.text, fontSize: 17, lineHeight: 23 },
  detail: { fontFamily: fonts.body, color: colors.muted, fontSize: 13, lineHeight: 18 },
  value: { fontFamily: fonts.body, color: colors.muted, fontSize: 15, maxWidth: '40%' },
  options: { paddingHorizontal: 15, paddingBottom: 12, gap: 4 },
  note: { fontFamily: fonts.body, color: colors.muted, fontSize: 13, lineHeight: 18, marginHorizontal: 3 },
  link: { minHeight: 44, justifyContent: 'center' },
  action: { fontFamily: fonts.emphasis, color: colors.accent, fontSize: 15 },
  dim: { opacity: 0.5 },
});

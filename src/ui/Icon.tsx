import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { colors } from './theme';

const symbols = {
  home: 'house.fill',
  history: 'clock.arrow.circlepath',
  records: 'trophy.fill',
  more: 'ellipsis',
  settings: 'gearshape.fill',
  calendar: 'calendar',
  walk: 'figure.walk',
  arrow: 'arrow.right',
  chevron: 'chevron.right',
  down: 'chevron.down',
  medal: 'medal.fill',
  distance: 'point.topleft.down.to.point.bottomright.curvepath',
  steps: 'shoeprints.fill',
  timer: 'stopwatch',
  speed: 'speedometer',
  check: 'checkmark.circle.fill',
  cloud: 'icloud',
  shield: 'lock.shield',
} as const satisfies Record<string, SymbolViewProps['name']>;

export type IconName = keyof typeof symbols;

export function Icon({ name, size = 20, color = colors.muted }: {
  name: IconName;
  size?: number;
  color?: SymbolViewProps['tintColor'];
}) {
  return <SymbolView name={symbols[name]} size={size} tintColor={color} />;
}

// Dagens symbol som billede (SVG som data-URI). PWA'en kører i browseren, så SVG'en tegnes af
// browseren uden en ekstra native-pakke (FR-019, FR-023).
import { Image } from 'react-native';
import type { ImageStyle, StyleProp } from 'react-native';
import { SYMBOL_LABELS, symbolDataUri } from './shapes';
import type { SymbolName } from './shapes';

export { SYMBOL_LABELS, SYMBOL_SHAPES, symbolDataUri, symbolSvg } from './shapes';
export type { SymbolName } from './shapes';

export function DaySymbol({
  name,
  size,
  color = '#FFFFFF',
  style,
  decorative = false,
}: {
  name: SymbolName;
  size: number;
  color?: string;
  style?: StyleProp<ImageStyle>;
  /** Mønsteret i baggrunden er pynt og skal ikke læses op. */
  decorative?: boolean;
}) {
  return (
    <Image
      source={{ uri: symbolDataUri(name, color) }}
      style={[{ width: size, height: size }, style]}
      accessible={!decorative}
      accessibilityLabel={decorative ? undefined : `Dagens symbol: ${SYMBOL_LABELS[name]}`}
      aria-hidden={decorative || undefined}
    />
  );
}

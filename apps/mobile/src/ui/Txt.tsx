import type { ReactNode } from 'react';
import { Text, type StyleProp, type TextProps, type TextStyle } from 'react-native';
import { type, type Palette, type TypeStyle } from './theme';
import { useColors } from './useTheme';

const isDisplay = (v: TypeStyle) => v === 'hero' || v === 'title' || v === 'clock';

export const Txt = ({
  v = 'body',
  c = 'text',
  center,
  style,
  children,
  ...rest
}: Omit<TextProps, 'style'> & {
  v?: TypeStyle;
  c?: keyof Palette;
  center?: boolean;
  style?: StyleProp<TextStyle>;
  children: ReactNode;
}) => {
  const colors = useColors();
  return (
    <Text
      {...(v === 'hero' || v === 'title' ? { role: 'heading' as const, 'aria-level': 1 } : v === 'heading' ? { role: 'heading' as const, 'aria-level': 2 } : {})}
      maxFontSizeMultiplier={isDisplay(v) ? 1.5 : 2.4}
      {...rest}
      style={[type[v], { color: colors[c] }, v === 'clock' && { fontVariant: ['tabular-nums'] }, center && { textAlign: 'center' }, style]}
    >
      {children}
    </Text>
  );
};

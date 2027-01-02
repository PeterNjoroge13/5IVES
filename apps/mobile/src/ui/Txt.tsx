import type { ReactNode } from 'react';
import { Text, type StyleProp, type TextProps, type TextStyle } from 'react-native';
import { type, type Palette, type TypeStyle } from './theme';
import { useSpoken } from './useSpoken';
import { useColors } from './useTheme';

/** Shrinks a big name just enough that its longest word stays on one line. */
export const fitName = (name: string, size: number): { fontSize: number; lineHeight: number } => {
  const longest = Math.max(...name.split(/\s+/).map((w) => w.length));
  const fontSize = Math.min(size, Math.floor(335 / (longest * 0.6)));
  return { fontSize, lineHeight: Math.round(fontSize * 1.05) };
};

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
  useSpoken(rest.role === 'alert' && typeof children === 'string' ? children : null);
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

import { Image } from 'expo-image';
import { View } from 'react-native';
import { Txt } from './Txt';
import { fonts } from './theme';
import { useIsDark } from './useTheme';

/** Quiet kitchen colors behind an initial, always the same one for the same person, unless they picked one. */
export const TINTS = [
  { dark: ['#2F6B58', '#EFF2E8'], light: ['#2F6B58', '#EFF2E8'] },
  { dark: ['#C9D3B4', '#10231F'], light: ['#BFCBA6', '#10231F'] },
  { dark: ['#7A5200', '#FBEBC4'], light: ['#7A5200', '#FBEBC4'] },
  { dark: ['#8FB5A6', '#10231F'], light: ['#8FB5A6', '#10231F'] },
  { dark: ['#4A5D54', '#EFF2E8'], light: ['#4A5D54', '#EFF2E8'] },
] as const;

const tintOf = (seed: string, picked?: number | null) => {
  const chosen = picked == null ? undefined : TINTS[picked];
  if (chosen) return chosen;
  let h = 7;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) % 9973;
  return TINTS[h % TINTS.length] as (typeof TINTS)[number];
};

/** Decoration: the name is always written next to it. */
export const Avatar = ({ uid, name, photoURL, tint, size }: { uid: string; name: string; photoURL: string | null; tint?: number | null; size: number }) => {
  const dark = useIsDark();
  const [bg, fg] = tintOf(uid, tint)[dark ? 'dark' : 'light'];
  const round = { width: size, height: size, borderRadius: size / 2, overflow: 'hidden' as const };
  if (photoURL) return <Image source={{ uri: photoURL }} style={round} contentFit="cover" aria-hidden />;
  return (
    <View style={[round, { backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }]} aria-hidden>
      <Txt v="heading" role="presentation" allowFontScaling={false} style={{ color: fg, fontFamily: fonts.display, fontSize: size * 0.42, lineHeight: size * 0.56, letterSpacing: 0 }}>
        {[...name.trim()][0]?.toUpperCase() ?? '?'}
      </Txt>
    </View>
  );
};

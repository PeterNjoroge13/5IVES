import { brand } from '@app/shared';
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { MARK } from './mark';
import { space } from './theme';
import { Txt } from './Txt';
import { useColors } from './useTheme';

/** The mark and the name together. The mark says nothing the name doesn't, so screen readers skip it. */
export const Logo = () => {
  const c = useColors();
  const line = { fill: 'none', strokeWidth: MARK.width, strokeLinejoin: 'round' } as const;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
      <Svg width={24} height={32} viewBox="22 10 58 80" aria-hidden>
        <Path {...line} d={MARK.bowl} stroke={c.me} />
        <Path {...line} d={MARK.flag} stroke={c.friend} />
      </Svg>
      <Txt v="heading" role="presentation">{brand.name}</Txt>
    </View>
  );
};

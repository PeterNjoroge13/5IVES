import type { RecapDoc } from '@app/shared';
import type { ComponentRef, Ref } from 'react';
import { View } from 'react-native';
import Svg, { Circle, G, Path, Text as SvgText } from 'react-native-svg';
import { monthName } from '../../lib/format';
import { ids } from '../../lib/testIds';
import { MARK } from '../../ui/mark';
import { CARD, CARD_COLOR, recapScene } from './scene';

export const RecapCard = ({ recap, showNames, ref }: { recap: RecapDoc; showNames: boolean; ref?: Ref<ComponentRef<typeof View>> }) => (
  <View ref={ref} collapsable={false} testID={ids.recap.card} role="img" accessible accessibilityLabel={`${monthName(recap.month)}: ${Math.round(recap.totalSeconds / 60)} minutes in ${recap.totalCalls} calls`} style={{ width: '100%', aspectRatio: CARD.width / CARD.height, backgroundColor: CARD_COLOR }}>
    <Svg width="100%" height="100%" viewBox={`0 0 ${CARD.width} ${CARD.height}`} aria-hidden>
      {recapScene(recap, showNames).map((s, i) =>
        s.kind === 'ring' ? (
          <Circle key={i} cx={s.x} cy={s.y} r={s.r} fill="none" stroke={s.color} strokeWidth={s.width} />
        ) : s.kind === 'mark' ? (
          <G key={i} transform={`translate(${s.x} ${s.y}) scale(${s.size / 100})`} fill="none" strokeWidth={MARK.width} strokeLinejoin="round">
            <Path d={MARK.bowl} stroke={s.bowl} />
            <Path d={MARK.flag} stroke={s.flag} />
          </G>
        ) : (
          <SvgText key={i} x={s.x} y={s.y} fontSize={s.size} fontFamily={s.font} fill={s.color} textAnchor={s.middle ? 'middle' : 'start'}>{s.text}</SvgText>
        ),
      )}
    </Svg>
  </View>
);

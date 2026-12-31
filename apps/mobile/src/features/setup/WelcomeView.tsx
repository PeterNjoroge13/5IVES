import { brand } from '@app/shared';
import { View } from 'react-native';
import { ids } from '../../lib/testIds';
import { Button, Rings, Screen, space, Txt } from '../../ui';

export const WelcomeView = ({ onStart }: { onStart: () => void }) => (
  <Screen testID={ids.screen.welcome} footer={<Button label="Get started" onPress={onStart} testID={ids.welcome.start} />}>
    <Txt v="heading" role="presentation">{brand.name}</Txt>
    <View style={{ flexGrow: 1, justifyContent: 'center', minHeight: 280 }}>
      <Rings mode="apart" size={156} />
    </View>
    <Txt v="hero">Your phone rings. So does your friend&apos;s.</Txt>
    <Txt c="soft" style={{ marginTop: space.l, marginBottom: space.l }}>{brand.tagline} Neither of you has to be the one to call.</Txt>
  </Screen>
);

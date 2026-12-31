import { router } from 'expo-router';
import { ids } from '../../lib/testIds';
import { Button, Screen, Txt } from '../../ui';

export const MissingFriend = () => (
  <Screen testID={ids.screen.notFound} title="They're not in your friends" footer={<Button label="See your friends" onPress={() => router.replace('/friends')} testID={ids.back} />}>
    <Txt c="soft">This page is only for people you&apos;re friends with.</Txt>
  </Screen>
);

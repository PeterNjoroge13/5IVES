import { router } from 'expo-router';
import { View } from 'react-native';
import { ids } from '../lib/testIds';
import { Button, Rings, Screen, space, Txt } from '../ui';

export default function NotFound() {
  return (
    <Screen testID={ids.screen.notFound} footer={<Button label="Go home" onPress={() => router.replace('/')} testID={ids.back} />}>
      <View style={{ flexGrow: 1, justifyContent: 'center' }}>
        <Rings mode="parted" size={140} />
        <Txt v="title" style={{ marginTop: space.xxl }}>Nobody picked up</Txt>
        <Txt c="soft" style={{ marginTop: space.m }}>This page doesn&apos;t exist. The link may be old.</Txt>
      </View>
    </Screen>
  );
}

import { View } from 'react-native';
import { firstName } from '../../lib/format';
import { ids } from '../../lib/testIds';
import { Avatar, CallButton, CloseIcon, fitName, LampLight, PhoneIcon, Rings, Screen, space, Txt } from '../../ui';

export interface CallFace {
  uid: string;
  name: string;
  photoURL: string | null;
  tint?: number | null;
}

/** The lamp comes on: the only fully yellow screen in the app. */
export const IncomingView = ({ friend, error, onAnswer, onDecline }: { friend: CallFace; error?: string | null; onAnswer: () => void; onDecline: () => void }) => (
  <LampLight>
    <Screen
      testID={ids.screen.incoming}
      footer={
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: space.l, paddingBottom: space.xl }}>
          <CallButton label="Not now" icon={CloseIcon} look="outline" size={84} onPress={onDecline} testID={ids.call.decline} />
          <CallButton label="Answer" icon={PhoneIcon} look="answer" size={84} onPress={onAnswer} testID={ids.call.answer} />
        </View>
      }
    >
      <View aria-live="assertive" accessibilityLiveRegion="assertive">
        <Txt v="hero" style={fitName(firstName(friend.name), 54)}>{firstName(friend.name)}</Txt>
        <Txt v="heading" c="soft" role="presentation" style={{ marginTop: space.s }} testID={ids.call.status}>Your phones are ringing.{'\n'}Five minutes?</Txt>
        {error ? <Txt role="alert" v="strong" style={{ marginTop: space.m }}>{error}</Txt> : null}
      </View>
      <View style={{ flexGrow: 1, justifyContent: 'center', minHeight: 260 }}>
        <Rings mode="ringing" size={158} photo={(size) => <Avatar {...friend} size={size} />} />
      </View>
    </Screen>
  </LampLight>
);

import { brand } from '@app/shared';
import { View } from 'react-native';
import { firstName } from '../../lib/format';
import { ids } from '../../lib/testIds';
import { Avatar, Button, InlineError, InlineLoading, photoSize, Rings, Row, Screen, space, Txt } from '../../ui';

export type Landing =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'invalid' }
  | { kind: 'valid'; name: string; photoURL: string | null };

export const InviteLandingView = ({ landing, signedIn, busy, error, stores, onAccept, onHome, onRetry }: {
  landing: Landing;
  signedIn: boolean;
  busy?: boolean;
  error?: string | null;
  /** On the web, offer the app stores. They're placeholders until the app is published. */
  stores: boolean;
  onAccept: () => void;
  onHome: () => void;
  onRetry: () => void;
}) => {
  if (landing.kind === 'loading') return <Screen testID={ids.screen.inviteLanding}><InlineLoading /></Screen>;
  if (landing.kind === 'error') return <Screen testID={ids.screen.inviteLanding} title="We couldn't open this invite"><InlineError message={landing.message} onRetry={onRetry} /></Screen>;
  if (landing.kind === 'invalid')
    return (
      <Screen testID={ids.screen.inviteLanding} footer={<Button label={signedIn ? 'Go home' : `Go to ${brand.name}`} onPress={onHome} testID={ids.invite.skip} />}>
        <View style={{ flexGrow: 1, justifyContent: 'center' }}>
          <Rings mode="parted" size={140} />
          <Txt v="title" style={{ marginTop: space.xxl }}>This invite has run out</Txt>
          <Txt c="soft" style={{ marginTop: space.m }}>Links last two weeks. Ask your friend for a new one.</Txt>
        </View>
      </Screen>
    );
  const name = firstName(landing.name);
  return (
    <Screen
      testID={ids.screen.inviteLanding}
      footer={<Button label={signedIn ? `Be friends with ${name}` : 'Get started'} busy={busy} onPress={onAccept} testID={ids.invite.accept} />}
    >
      <Txt v="heading" role="presentation">{brand.name}</Txt>
      <View style={{ flexGrow: 1, justifyContent: 'center', minHeight: 270 }}>
        <Rings mode="touching" size={156} photo={<Avatar uid={landing.name} name={landing.name} photoURL={landing.photoURL} size={photoSize(156)} />} />
      </View>
      <Txt v="title">{name} wants to talk to you more</Txt>
      <Txt c="soft" style={{ marginTop: space.m }}>Once a day, at a time neither of you knows, both your phones {brand.callNoun}. You talk for five minutes. That&apos;s all.</Txt>
      {error ? <Txt c="dangerText" role="alert" style={{ marginTop: space.m }}>{error}</Txt> : null}
      {stores && !signedIn ? (
        <View style={{ marginTop: space.l }}>
          <Row title="iPhone app" detail="Coming soon" testID={ids.invite.appStore} />
          <Row title="Android app" detail="Coming soon" testID={ids.invite.playStore} />
        </View>
      ) : null}
    </Screen>
  );
};

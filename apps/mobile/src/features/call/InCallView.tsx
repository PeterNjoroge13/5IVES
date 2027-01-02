import { STARTERS, type CallDoc, type Millis } from '@app/shared';
import { useWindowDimensions, View } from 'react-native';
import type { SessionView } from '../../calling/session';
import { clockLeft, clockSoFar, firstName, spokenLeft } from '../../lib/format';
import { ids } from '../../lib/testIds';
import { Avatar, Button, CallButton, fitName, HangUpIcon, LinkButton, MicIcon, MicOffIcon, Rings, Screen, space, SpeakerIcon, Txt, useSpoken, type RingsMode } from '../../ui';
import type { CallFace } from './IncomingView';

export type InCallState = Pick<SessionView, 'phase' | 'quality' | 'muted' | 'speaker' | 'voted' | 'error'> & { call: CallDoc | null };

const statusOf = (s: InCallState, name: string): string => {
  if (s.phase === 'ending') return 'Hanging up';
  if (s.phase === 'outgoing') return `Calling ${name}…`;
  if (s.phase === 'getting') return `Getting ${name}…`;
  if (s.quality === 'reconnecting') return 'Reconnecting…';
  if (s.phase === 'connecting') return 'Connecting…';
  if (s.quality === 'weak') return 'Weak connection';
  return 'On the line';
};
const ringsOf = (phase: SessionView['phase']): RingsMode =>
  phase === 'active' ? 'joined' : phase === 'connecting' ? 'touching' : phase === 'ending' ? 'parted' : 'ringing';

/** Name, rings, time, three buttons. Every changing part has its space reserved, so nothing jumps. */
export const InCallView = ({ friend, note, state, now, level = 0, askingStarter, onStarter, onKeepTalking, onMute, onSpeaker, onHangUp }: {
  friend: CallFace;
  /** My own reminder, in the space the questions use. They always win. */
  note?: string;
  state: InCallState;
  now: Millis;
  level?: number;
  /** Waiting for the next conversation starter. */
  askingStarter?: boolean;
  onStarter: () => void;
  onKeepTalking: () => void;
  onMute: (on: boolean) => void;
  onSpeaker: (on: boolean) => void;
  onHangUp: () => void;
}) => {
  const { height, fontScale } = useWindowDimensions();
  const { call, phase, voted } = state;
  const name = firstName(friend.name);
  const active = phase === 'active' && call?.connectedAt != null;
  const left = active && call.endsAt !== null ? call.endsAt - now : 0;
  const asking = active && !call.extended && call.promptAt !== null && now >= call.promptAt;
  const lastMinute = active && call.extended && call.warnAt !== null && now >= call.warnAt;
  const starter = call?.starter === undefined ? undefined : STARTERS[call.starter];
  useSpoken(statusOf(state, name));
  useSpoken(asking ? (voted ? 'Got it' : 'Keep talking? Only if you both say yes.') : lastMinute ? 'One more minute' : active ? starter : null);
  const size = height < 620 ? 76 : height < 720 ? 122 : 158;
  return (
    <Screen
      testID={ids.screen.inCall}
      footer={
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', paddingBottom: space.m }}>
          <CallButton label={state.muted ? 'Unmute' : 'Mute'} icon={state.muted ? MicOffIcon : MicIcon} look={state.muted ? 'on' : 'outline'} pressedState={state.muted} onPress={() => onMute(!state.muted)} testID={ids.call.mute} />
          <CallButton label="Hang up" icon={HangUpIcon} look="hangUp" onPress={onHangUp} disabled={phase === 'ending'} testID={ids.call.hangUp} />
          <CallButton label="Speaker" icon={SpeakerIcon} look={state.speaker ? 'on' : 'outline'} pressedState={state.speaker} onPress={() => onSpeaker(!state.speaker)} testID={ids.call.speaker} />
        </View>
      }
    >
      <Txt v="hero" center style={fitName(name, 44)}>{name}</Txt>
      <View aria-live="polite" accessibilityLiveRegion="polite" style={{ minHeight: 26 }}>
        <Txt c={state.quality === 'good' ? 'soft' : 'lampText'} v={state.quality === 'good' ? 'body' : 'strong'} center testID={ids.call.status}>{statusOf(state, name)}</Txt>
      </View>
      <View style={{ flexGrow: 1, justifyContent: 'center', minHeight: size * 1.5 + 12 }}>
        <Rings
          mode={ringsOf(phase)}
          size={size}
          level={active ? level : 0}
          photo={(size) => <Avatar {...friend} size={size} />}
          countdown={active && !call.extended && call.endsAt !== null ? { endsAt: call.endsAt, totalMs: call.endsAt - (call.connectedAt as number) } : null}
        />
      </View>
      <View style={{ minHeight: 60 * Math.min(fontScale, 1.5) }}>
        {active ? (
          <Txt v="clock" center testID={ids.call.clock} accessibilityLabel={call.extended ? `Talking for ${clockSoFar(now - (call.connectedAt as number))}` : spokenLeft(left)}>
            {call.extended ? clockSoFar(now - (call.connectedAt as number)) : clockLeft(left)}
          </Txt>
        ) : null}
      </View>
      <View aria-live="polite" accessibilityLiveRegion="polite" style={{ minHeight: height < 620 ? 96 : 148, justifyContent: 'center' }}>
        {asking && !voted ? (
          <View style={{ gap: space.s }}>
            <Button label="Keep talking?" hint="Only if you both say yes." onPress={onKeepTalking} testID={ids.call.keepTalking} />
            <Txt v="small" c={state.error ? 'dangerText' : 'soft'} center>{state.error ?? 'Only if you both say yes.'}</Txt>
          </View>
        ) : asking ? (
          <View style={{ gap: space.xs }} testID={ids.call.gotIt}>
            <Txt v="heading" center>Got it</Txt>
            <Txt v="small" c="soft" center>Only if you both say yes.</Txt>
          </View>
        ) : lastMinute ? (
          <View style={{ gap: space.xs }}>
            <Txt v="heading" center>One more minute</Txt>
            <Txt v="small" c="soft" center>That was a good long one. Time to say goodbye.</Txt>
          </View>
        ) : active && starter ? (
          <View>
            <Txt v="heading" center testID={ids.call.starter}>{starter}</Txt>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', columnGap: space.m }}>
              <Txt v="small" c="soft">You can both see this.</Txt>
              <LinkButton label="Another one" disabled={askingStarter} onPress={onStarter} testID={ids.call.nextStarter} />
            </View>
          </View>
        ) : active ? (
          <View>
            {note ? <Txt c="soft" center numberOfLines={3} testID={ids.call.note}>{note}</Txt> : null}
            <LinkButton label="Don't know what to talk about?" align="center" disabled={askingStarter} onPress={onStarter} testID={ids.call.nextStarter} />
          </View>
        ) : state.error ? (
          <Txt role="alert" c="dangerText" center>{state.error}</Txt>
        ) : null}
      </View>
    </Screen>
  );
};

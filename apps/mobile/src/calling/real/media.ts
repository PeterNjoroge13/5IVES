import { AudioDeviceModule, AudioEngineAvailability, AudioSession, registerGlobals } from '@livekit/react-native';
import {
  addAudioSessionActivatedListener,
  addAudioSessionDeactivatedListener,
  getAudioSession,
  setAudioSessionPortOverride,
} from 'expo-callkit-telecom';
import { AudioPresets, ConnectionState, Room, RoomEvent } from 'livekit-client';
import { Platform } from 'react-native';
import { env } from '../../lib/env';
import { MicrophoneOff, type CallMedia, type LinkQuality, type MediaHandlers } from '../types';
import { freshLink, linkQuality, type LinkState } from './link-quality';
import { callPermissions } from './permissions';

/**
 * Call sound over LiveKit. Written but needs a real phone.
 *
 * With the system call screen, the phone owns the audio session: it switches the sound on after the call is
 * answered and connected, and off when it ends. Starting LiveKit's own session too would fight it and can leave
 * the call silent, so LiveKit only follows along. Nothing here records or transcribes.
 */
const systemOwnsAudio = env.callUI === 'system';

interface Live {
  room: Room;
  /** Set before we hang up ourselves, so our own disconnect isn't reported as a lost call. */
  closing: boolean;
}

let live: Live | null = null;
let ready = false;
let muted = false;
let speaker = false;
/** Rejoining the same call must not turn a muted microphone back on. */
let lastCallId: string | null = null;

/** iPhone only: let WebRTC touch the microphone and speaker only while the system says the call may use them. */
async function followSystemAudio(): Promise<void> {
  const active = getAudioSession().isActive;
  await AudioDeviceModule.setEngineAvailability(active ? AudioEngineAvailability.default : AudioEngineAvailability.none);
  if (active) setAudioSessionPortOverride(speaker);
}

const quietly = (work: Promise<unknown>) => {
  work.catch((error: unknown) => console.warn('Call audio:', error instanceof Error ? error.message : 'failed'));
};

async function prepare(): Promise<void> {
  if (!ready) {
    ready = true;
    registerGlobals({ autoConfigureAudioSession: !systemOwnsAudio });
    if (systemOwnsAudio && Platform.OS === 'ios') {
      addAudioSessionActivatedListener(() => quietly(followSystemAudio()));
      addAudioSessionDeactivatedListener(() => quietly(followSystemAudio()));
    }
  }
  if (!systemOwnsAudio) {
    await AudioSession.startAudioSession();
    await applySpeaker();
  } else if (Platform.OS === 'ios') await followSystemAudio();
}

async function applySpeaker(): Promise<void> {
  if (systemOwnsAudio) setAudioSessionPortOverride(speaker);
  else if (Platform.OS === 'ios') await AudioSession.selectAudioOutput(speaker ? 'force_speaker' : 'default');
  else await AudioSession.selectAudioOutput(speaker ? 'speaker' : 'earpiece');
}

function watch(call: Live, handlers: MediaHandlers): void {
  const { room } = call;
  let link: LinkState = freshLink;
  let last: LinkQuality | null = null;
  const update = (change: Partial<LinkState>) => {
    link = { ...link, ...change };
    const next = linkQuality(link);
    if (call.closing || next === last) return;
    last = next;
    handlers.onQuality(next);
  };
  room
    .on(RoomEvent.SignalReconnecting, () => update({ reconnecting: true }))
    .on(RoomEvent.Reconnecting, () => update({ reconnecting: true }))
    .on(RoomEvent.Reconnected, () => update({ reconnecting: false }))
    .on(RoomEvent.ConnectionQualityChanged, (quality, participant) =>
      update(participant.isLocal ? { mine: quality } : { friend: quality }),
    )
    .on(RoomEvent.ParticipantDisconnected, () => update({ friend: 'lost' }))
    .on(RoomEvent.ParticipantConnected, () => update({ friend: 'unknown' }))
    .on(RoomEvent.Disconnected, () => {
      if (call.closing || live !== call) return;
      live = null;
      if (!systemOwnsAudio) quietly(AudioSession.stopAudioSession());
      handlers.onDisconnected();
    });
}

async function close(call: Live): Promise<void> {
  call.closing = true;
  if (live === call) live = null;
  await call.room.disconnect(true);
  if (!systemOwnsAudio && !live) await AudioSession.stopAudioSession();
}

export const realCallMedia: CallMedia = {
  /** Throws if the room can't be joined or the microphone isn't allowed. Then nothing is left running. */
  async connect(ticket, handlers) {
    if (!ticket.url) throw new Error('The server gave no audio address. Check ROOMS_MODE on the server.');
    if (live) await close(live);
    if (ticket.callId !== lastCallId) {
      muted = false;
      speaker = false;
      lastCallId = ticket.callId;
    }
    const call: Live = {
      closing: false,
      room: new Room({
        adaptiveStream: false,
        dynacast: false,
        disconnectOnPageLeave: false,
        audioCaptureDefaults: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        publishDefaults: { audioPreset: AudioPresets.speech, dtx: true, red: true },
      }),
    };
    live = call;
    try {
      // Only asks if the phone never has. Otherwise it answers at once.
      if ((await callPermissions.askMicrophone()) !== 'granted') throw new MicrophoneOff();
      await prepare();
      watch(call, handlers);
      await call.room.connect(ticket.url, ticket.token, { autoSubscribe: true });
      // Also publishes nothing yet if muted. Turning the microphone on later publishes it then.
      await call.room.localParticipant.setMicrophoneEnabled(!muted);
    } catch (error) {
      const hungUp = call.closing;
      await close(call).catch(() => undefined);
      if (hungUp) return;
      throw error;
    }
    if (!call.closing && call.room.state === ConnectionState.Connected) handlers.onConnected();
  },

  async disconnect() {
    if (live) await close(live);
  },

  async setMuted(next) {
    muted = next;
    if (live?.room.state === ConnectionState.Connected) await live.room.localParticipant.setMicrophoneEnabled(!next);
  },

  async setSpeaker(on) {
    speaker = on;
    if (live) await applySpeaker();
  },
};

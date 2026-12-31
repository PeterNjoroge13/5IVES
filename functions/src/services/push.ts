import type { Firestore } from 'firebase-admin/firestore';
import type { BatchResponse, TokenMessage } from 'firebase-admin/messaging';
import type { Device, IncomingCall, Note, PushResult, PushSender, StopRinging } from '../core/ctx';
import type { ApnsClient } from './apns';
import { onlyInEmulator, type Env } from './env';
import { apnsIncomingCall, apnsNote, fcmCallEnded, fcmIncomingCall, fcmNote } from './payloads';

const NOTHING_GONE: PushResult = { goneDevices: [], goneAlertTokens: [] };

/** devOutbox/{uid}/pushes/{id}: what a real phone would have received. One per device. */
export type DevPush = { deviceId: string; createdAt: number; fromUid: string | null } & (
  | ({ type: 'incomingCall' } & IncomingCall)
  | ({ type: 'stopRinging' } & StopRinging)
  | ({ type: 'note' } & Note)
);

export class LocalPush implements PushSender {
  constructor(
    private readonly db: Firestore,
    private readonly now: () => number,
    env: Env = process.env,
  ) {
    onlyInEmulator('The local push sender', env);
  }

  private async write(devices: Device[], fromUid: string | null, what: object): Promise<PushResult> {
    const batch = this.db.batch();
    for (const d of devices)
      batch.create(this.db.collection(`devOutbox/${d.uid}/pushes`).doc(), {
        ...what,
        deviceId: d.deviceId,
        fromUid,
        createdAt: this.now(),
      });
    await batch.commit();
    return NOTHING_GONE;
  }
  incomingCall(devices: Device[], p: IncomingCall) {
    return this.write(devices, p.caller.id, { type: 'incomingCall', ...p });
  }
  stopRinging(devices: Device[], p: StopRinging) {
    return this.write(devices, null, { type: 'stopRinging', ...p });
  }
  note(devices: Device[], n: Note) {
    // Lets account deletion find notes that mention someone.
    return this.write(devices, /^\/friend\/(.+)$/.exec(n.link)?.[1] ?? null, { type: 'note', ...n });
  }
}

export interface Fcm {
  sendEach(messages: TokenMessage[]): Promise<BatchResponse>;
}

/** APNs for iPhone, FCM for Android. */
export class RealPush implements PushSender {
  constructor(
    private readonly apns: Pick<ApnsClient, 'send'>,
    private readonly fcm: Fcm,
    private readonly bundleId: string,
    private readonly now: () => number,
  ) {}

  /** Returns the IDs of devices whose FCM token no longer exists. */
  private async viaFcm(devices: Device[], message: (d: Device) => TokenMessage): Promise<string[]> {
    if (!devices.length) return [];
    const { responses } = await this.fcm.sendEach(devices.map(message));
    return devices
      .filter((_, i) => {
        const error = responses[i]?.error;
        if (!error) return false;
        const gone = error.code === 'messaging/registration-token-not-registered';
        if (!gone) console.error('Google turned a push down', error.code);
        return gone;
      })
      .map((d) => d.deviceId);
  }

  async incomingCall(devices: Device[], p: IncomingCall): Promise<PushResult> {
    const request = apnsIncomingCall(p, this.bundleId);
    const iphones = devices.filter((d) => d.pushKind === 'apnsVoip');
    const [results, goneAndroid] = await Promise.all([
      Promise.all(iphones.map((d) => this.apns.send(d.pushToken, request))),
      this.viaFcm(
        devices.filter((d) => d.pushKind === 'fcm'),
        (d) => fcmIncomingCall(d.pushToken, p, this.now()),
      ),
    ]);
    const goneIphones = iphones.filter((_, i) => results[i] === 'gone').map((d) => d.deviceId);
    return { goneDevices: [...goneIphones, ...goneAndroid], goneAlertTokens: [] };
  }

  /**
   * Android only. On iPhone every VoIP push must become a new incoming call, and the library has no
   * "call ended" push there. An iPhone stops when the app sees users/{uid}/state/call change, or
   * at the library's own timeout.
   */
  async stopRinging(devices: Device[], p: StopRinging): Promise<PushResult> {
    const goneDevices = await this.viaFcm(
      devices.filter((d) => d.pushKind === 'fcm'),
      (d) => fcmCallEnded(d.pushToken, p),
    );
    return { goneDevices, goneAlertTokens: [] };
  }

  async note(devices: Device[], n: Note): Promise<PushResult> {
    const iphones = devices.filter((d) => d.pushKind === 'apnsVoip' && d.alertToken !== null);
    const [results, goneDevices] = await Promise.all([
      Promise.all(
        iphones.map((d) => this.apns.send(d.alertToken as string, apnsNote(n, this.bundleId, this.now()))),
      ),
      this.viaFcm(
        devices.filter((d) => d.pushKind === 'fcm'),
        (d) => fcmNote(d.pushToken, n),
      ),
    ]);
    return {
      goneDevices,
      goneAlertTokens: iphones.filter((_, i) => results[i] === 'gone').map((d) => d.deviceId),
    };
  }
}

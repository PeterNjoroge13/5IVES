import { AccessToken, RoomServiceClient, TrackSource } from 'livekit-server-sdk';
import type { RoomService } from '../core/ctx';
import { onlyInEmulator, type Env } from './env';

/** No audio server: the app's stand-in for call audio ignores the token. */
export class LocalRooms implements RoomService {
  readonly kind = 'local';
  constructor(env: Env = process.env) {
    onlyInEmulator('The local room service', env);
  }
  async ticket(roomName: string, uid: string) {
    return { token: `local.${roomName}.${uid}`, url: null, roomName };
  }
  async close() {}
  async isStillThere() {
    return false;
  }
}

const TOKEN_TTL_SECONDS = 120;

export interface LiveKitConfig {
  /** wss://your-project.livekit.cloud */
  url: string;
  apiKey: string;
  apiSecret: string;
}

const isNotFound = (e: unknown): boolean => {
  const { code, status } = e as { code?: string; status?: number };
  return code === 'not_found' || status === 404;
};

export class LiveKitRooms implements RoomService {
  readonly kind = 'livekit';
  private readonly client: Pick<RoomServiceClient, 'deleteRoom' | 'getParticipant'>;

  constructor(
    private readonly config: LiveKitConfig,
    client?: Pick<RoomServiceClient, 'deleteRoom' | 'getParticipant'>,
  ) {
    this.client =
      client ?? new RoomServiceClient(config.url.replace(/^ws/, 'http'), config.apiKey, config.apiSecret);
  }

  /** Voice in, voice out, one room, two minutes to join. Nothing that could record. */
  async ticket(roomName: string, uid: string) {
    const token = new AccessToken(this.config.apiKey, this.config.apiSecret, {
      identity: uid,
      ttl: TOKEN_TTL_SECONDS,
    });
    token.addGrant({
      roomJoin: true,
      room: roomName,
      canPublish: true,
      canPublishSources: [TrackSource.MICROPHONE],
      canSubscribe: true,
      canPublishData: false,
      canUpdateOwnMetadata: false,
    });
    return { token: await token.toJwt(), url: this.config.url, roomName };
  }

  async close(roomName: string) {
    try {
      await this.client.deleteRoom(roomName);
    } catch (e) {
      if (!isNotFound(e)) throw e; // Nobody ever joined, or it closed by itself.
    }
  }

  async isStillThere(roomName: string, uid: string, endedConnection: string) {
    try {
      return (await this.client.getParticipant(roomName, uid)).sid !== endedConnection;
    } catch {
      return false; // The grace period still covers a quick return.
    }
  }
}

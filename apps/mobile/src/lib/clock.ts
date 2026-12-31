import type { Millis } from '@app/shared';

/**
 * Estimates how far this phone's clock is from the server's.
 *
 * A server timestamp we have just received can't be in the future, and one the server wrote after
 * we asked can't be older than our question. Those two facts bound the difference. Most phones are
 * right already, so zero is used unless the bounds rule it out.
 */
export class ServerClock {
  private low = -Infinity;
  private high = Infinity;
  constructor(private readonly local: () => Millis = Date.now) {}

  received(serverTime: Millis | null | undefined): void {
    if (serverTime) this.low = Math.max(this.low, serverTime - this.local());
  }
  /** `serverTime` was written at some point after `askedAt` on this phone's clock. */
  writtenAfter(serverTime: Millis | null | undefined, askedAt: Millis): void {
    if (serverTime) this.high = Math.min(this.high, serverTime - askedAt);
  }
  get offset(): number {
    if (this.low > 0) return this.low;
    return this.high < 0 ? Math.max(this.high, this.low) : 0;
  }
  now(): Millis {
    return this.local() + this.offset;
  }
}
export const serverClock = new ServerClock();

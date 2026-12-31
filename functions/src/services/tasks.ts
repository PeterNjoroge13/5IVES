import type { Functions } from 'firebase-admin/functions';
import type { TaskQueue } from '../core/ctx';
import { onlyInEmulator, type Env } from './env';

/** Google Cloud Tasks calls the callTick function at the right moment. */
export class CloudTasks implements TaskQueue {
  constructor(private readonly functions: Pick<Functions, 'taskQueue'>) {}
  async wakeAt(callId: string, at: number) {
    await this.functions
      .taskQueue('callTick')
      .enqueue({ callId }, { scheduleTime: new Date(at), dispatchDeadlineSeconds: 60 });
  }
}

/**
 * Plain timers. The Firebase tasks emulator ignores scheduleTime and delivers at once
 * (firebase-tools 16.0.1, lib/emulator/taskQueue.js), so it can't be used for deadlines.
 * If the emulator restarts, the sweep in devTick picks up whatever was lost.
 */
export class LocalTimers implements TaskQueue {
  constructor(
    private readonly fire: (callId: string) => Promise<unknown>,
    private readonly now: () => number,
    env: Env = process.env,
  ) {
    onlyInEmulator('The local timer queue', env);
  }
  async wakeAt(callId: string, at: number) {
    setTimeout(
      () => {
        this.fire(callId).catch((e) => console.error('A local timer failed', e));
      },
      Math.max(0, at - this.now()) + 20,
    );
  }
}

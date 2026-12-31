import { Platform } from 'react-native';
import { call } from './api';
import { scrub } from './scrub';
import { appVersion } from './version';

const MAX_PER_LAUNCH = 5;
const seen = new Set<string>();

/** Tells the server that something broke, once per kind of problem. Never throws, and never says who it was. */
export const reportProblem = (error: unknown, where: string): void => {
  const e = error instanceof Error ? error : new Error(String(error));
  const message = scrub(`${e.name}: ${e.message}`, 500);
  if (seen.has(message) || seen.size >= MAX_PER_LAUNCH) return;
  seen.add(message);
  const platform = Platform.OS === 'ios' || Platform.OS === 'android' ? Platform.OS : 'web';
  call('reportProblem', { message, stack: scrub(e.stack ?? '', 4000), where: where.slice(0, 100), version: appVersion.slice(0, 40), platform }).catch(() => undefined);
};

interface GlobalErrors {
  getGlobalHandler(): (e: unknown, fatal?: boolean) => void;
  setGlobalHandler(handler: (e: unknown, fatal?: boolean) => void): void;
}
/** Catches what no screen caught. The usual handling still happens afterward. */
export const watchForProblems = (): void => {
  if (Platform.OS === 'web') {
    window.addEventListener('error', (e) => reportProblem(e.error ?? e.message, 'uncaught'));
    window.addEventListener('unhandledrejection', (e) => reportProblem(e.reason, 'promise'));
    return;
  }
  const errors = (globalThis as { ErrorUtils?: GlobalErrors }).ErrorUtils;
  if (!errors) return;
  const usual = errors.getGlobalHandler();
  errors.setGlobalHandler((e, fatal) => {
    reportProblem(e, fatal ? 'uncaught' : 'warning');
    usual(e, fatal);
  });
};

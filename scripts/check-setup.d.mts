export interface Finding {
  state: 'ok' | 'wrong' | 'later';
  what: string;
  how?: string;
}
type Values = Record<string, string | undefined>;
export const GOOGLE: { config: string; auth: string; firestore: string };
export function checkFirebase(app: Values, google?: typeof GOOGLE): Promise<Finding[]>;
export function checkLiveKit(o: { url?: string; key?: string; secret?: string }): Promise<Finding[]>;
export function checkApple(
  o: { keyId?: string; teamId?: string; bundleId?: string; appBundleId?: string; keyFile?: string },
  apple?: Record<string, string>,
): Promise<Finding[]>;

/** Stands in for firebase-functions/v2/https in the play version. */
export class HttpsError extends Error {
  constructor(readonly code: string, message: string, readonly details?: unknown) {
    super(message);
  }
}

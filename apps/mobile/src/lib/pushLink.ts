/** The pages a notification may open. Anything else is ignored, whoever sent it. */
const PAGES = [/^\/friends$/, /^\/friend\/[A-Za-z0-9_-]{1,128}$/, /^\/recap\/\d{4}-\d{2}$/];

export const pageFrom = (link: unknown): string | null =>
  typeof link === 'string' && PAGES.some((p) => p.test(link)) ? link : null;

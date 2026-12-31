import type { ProfileDraft } from './ProfileView';

/** Name and photo, kept between the first two setup pages. Nothing is saved until the second is done. */
let draft: ProfileDraft | null = null;
export const getDraft = (): ProfileDraft | null => draft;
export const setDraft = (next: ProfileDraft | null): void => {
  draft = next;
};

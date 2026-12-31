import { router, type Href } from 'expo-router';

/** Back, or somewhere sensible when the page was opened directly from a link. */
export const goBack = (otherwise: Href): void => (router.canGoBack() ? router.back() : router.replace(otherwise));

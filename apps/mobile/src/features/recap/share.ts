import type { RecapDoc } from '@app/shared';
import * as Sharing from 'expo-sharing';
import type { ComponentRef, RefObject } from 'react';
import type { View } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import { CARD } from './scene';

/** Resolves with a short line to show, or null when the share sheet said enough. */
export const shareRecap = async (card: RefObject<ComponentRef<typeof View> | null>, _recap: RecapDoc, _showNames: boolean): Promise<string | null> => {
  const uri = await captureRef(card, { format: 'png', width: CARD.width, height: CARD.height, result: 'tmpfile' });
  if (!(await Sharing.isAvailableAsync())) throw new Error("This phone can't share pictures.");
  await Sharing.shareAsync(uri.startsWith('file://') ? uri : `file://${uri}`, { mimeType: 'image/png', UTI: 'public.png' });
  return null;
};

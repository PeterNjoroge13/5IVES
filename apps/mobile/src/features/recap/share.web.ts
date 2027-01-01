import type { RecapDoc } from '@app/shared';
import type { ComponentRef, RefObject } from 'react';
import type { View } from 'react-native';
import { env } from '../../lib/env';
import { MARK } from '../../ui/mark';
import { CARD, CARD_COLOR, recapScene } from './scene';

const draw = async (recap: RecapDoc, showNames: boolean): Promise<Blob> => {
  await document.fonts.ready;
  const canvas = document.createElement('canvas');
  canvas.width = CARD.width;
  canvas.height = CARD.height;
  const g = canvas.getContext('2d');
  if (!g) throw new Error("This browser can't draw the picture.");
  g.fillStyle = CARD_COLOR;
  g.fillRect(0, 0, CARD.width, CARD.height);
  for (const s of recapScene(recap, showNames)) {
    if (s.kind === 'ring') {
      g.beginPath();
      g.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      g.lineWidth = s.width;
      g.strokeStyle = s.color;
      g.stroke();
    } else if (s.kind === 'mark') {
      g.save();
      g.translate(s.x, s.y);
      g.scale(s.size / 100, s.size / 100);
      g.lineWidth = MARK.width;
      g.lineJoin = 'round';
      g.strokeStyle = s.bowl;
      g.stroke(new Path2D(MARK.bowl));
      g.strokeStyle = s.flag;
      g.stroke(new Path2D(MARK.flag));
      g.restore();
    } else {
      g.font = `${s.size}px ${s.font}`;
      g.textAlign = s.middle ? 'center' : 'left';
      g.fillStyle = s.color;
      g.fillText(s.text, s.x, s.y);
    }
  }
  return new Promise((done, fail) => canvas.toBlob((b) => (b ? done(b) : fail(new Error("The picture couldn't be made."))), 'image/png'));
};

/** Uses the browser's share sheet when it takes pictures, and downloads the picture otherwise. */
export const shareRecap = async (_card: RefObject<ComponentRef<typeof View> | null>, recap: RecapDoc, showNames: boolean): Promise<string | null> => {
  if (env.play) return 'Sharing the picture works in the real app.';
  const blob = await draw(recap, showNames);
  const file = new File([blob], `recap-${recap.month}.png`, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return null;
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') return null;
    }
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return 'Saved to your downloads.';
};

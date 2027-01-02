import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { env } from '../../lib/env';
import { Loading } from '../../ui';
import { GALLERY } from './gallery';

/**
 * Shows the screens that the computer next to it asks for, and tells it when each is ready for a picture.
 * See scripts/take-shots.mjs, which also decides which ones. Only in builds made for that.
 */
export const Tour = () => {
  const [name, setName] = useState<string | null>(null);
  useEffect(() => {
    let over = false;
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    void (async () => {
      // Long enough for every entrance to finish.
      await wait(2500);
      while (!over) {
        const next = await fetch(`${env.shots}/after/${name ?? 'start'}`).then((r) => (r.ok ? r.text() : null), () => null);
        if (next === 'done') return;
        if (next) {
          if (!over) setName(next);
          return;
        }
        await wait(1000);
      }
    })();
    return () => {
      over = true;
    };
  }, [name]);
  const render = name ? GALLERY[name] : undefined;
  return <View key={name} style={{ flex: 1 }}>{render ? render() : <Loading />}</View>;
};

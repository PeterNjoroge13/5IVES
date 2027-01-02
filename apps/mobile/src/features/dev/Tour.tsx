import { brand } from '@app/shared';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { env } from '../../lib/env';
import { Loading } from '../../ui';
import { GALLERY } from './gallery';

/** What the App Store page shows, in order. The ringing screen is the phone's own, so it isn't one of them. */
const SHOTS = ['home-waiting', 'call-active', 'call-starter', 'after-talked-five', 'feed', 'hours', 'recap'];

/**
 * Walks through a few screens on a simulator and asks the computer next to it for a picture of each.
 * See scripts/take-shots.mjs. Only in builds made for that.
 */
export const Tour = () => {
  const [at, setAt] = useState(0);
  const name = SHOTS[at];
  useEffect(() => {
    let over = false;
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    void (async () => {
      // Long enough for every entrance to finish.
      await wait(at === 0 ? 4000 : 2500);
      while (!over) {
        const ok = await fetch(`${env.shots}/${name ? `shot/${at + 1}-${name}` : 'done'}`).then((r) => r.ok, () => false);
        if (ok) break;
        await wait(1000);
      }
      if (!over && name) setAt(at + 1);
    })();
    return () => {
      over = true;
    };
  }, [at, name]);
  const render = name ? GALLERY[name] : undefined;
  return <View key={name ?? brand.slug} style={{ flex: 1 }}>{render ? render() : <Loading />}</View>;
};

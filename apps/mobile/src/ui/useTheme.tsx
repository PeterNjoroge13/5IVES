import { createContext, use, type ReactNode } from 'react';
import { useDarkWanted } from '../lib/look';
import { palettes, type Palette } from './theme';

const Forced = createContext<Palette | null>(null);
/** Colors for the current look. */
export const useColors = (): Palette => {
  const dark = useDarkWanted();
  const forced = use(Forced);
  return forced ?? (dark ? palettes.dark : palettes.light);
};
export const useIsDark = (): boolean => useColors().bg === palettes.dark.bg;

/** The lamp is on: used by the incoming call screen only. */
export const LampLight = ({ children }: { children: ReactNode }) => {
  const c = palettes.dark;
  return (
    <Forced
      value={{ ...c, bg: c.lamp, raised: c.lamp, text: c.onLamp, soft: c.onLampSoft, edge: c.onLamp, line: c.onLampSoft, me: c.onLamp, friend: c.onLamp, dangerText: c.onLamp, lampText: c.onLamp }}
    >
      {children}
    </Forced>
  );
};

import { createContext, use, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import { palettes, type Palette } from './theme';

const Forced = createContext<Palette | null>(null);
/** Colors for the current light or dark setting. */
export const useColors = (): Palette => {
  const scheme = useColorScheme();
  const forced = use(Forced);
  return forced ?? (scheme === 'dark' ? palettes.dark : palettes.light);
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

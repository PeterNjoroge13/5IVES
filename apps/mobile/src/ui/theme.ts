import { brand } from '@app/shared';

/** Every color, size and type style. See docs/DESIGN.md. */
const { night, paper, lamp, tomato } = brand.colors;

export interface Palette {
  bg: string;
  raised: string;
  line: string;
  edge: string;
  text: string;
  soft: string;
  lamp: string;
  onLamp: string;
  onLampSoft: string;
  lampText: string;
  me: string;
  friend: string;
  tomato: string;
  onTomato: string;
  danger: string;
  onDanger: string;
  dangerText: string;
  knob: string;
  scrim: string;
  /** Apple allows its sign-in button only in black or white. */
  apple: string;
  onApple: string;
}

const shared = { lamp, onLamp: night, onLampSoft: '#4A3A08', tomato, onTomato: '#FFFFFF', danger: '#C93D25', onDanger: '#FFFFFF', knob: '#FFFFFF' };

export const palettes: { dark: Palette; light: Palette } = {
  dark: {
    ...shared,
    bg: night,
    raised: '#1A332D',
    line: '#2C4A42',
    edge: '#7FA392',
    text: paper,
    soft: '#A9BDB2',
    lampText: lamp,
    me: lamp,
    friend: '#7FA392',
    dangerText: '#F58A74',
    scrim: 'rgba(4, 12, 10, 0.72)',
    apple: '#FFFFFF',
    onApple: '#000000',
  },
  light: {
    ...shared,
    bg: paper,
    raised: '#E1E7D6',
    line: '#C6CFBB',
    edge: '#6E8478',
    text: night,
    soft: '#4A5D54',
    lampText: '#7A5200',
    me: '#D9970F',
    friend: '#2F6B58',
    dangerText: '#B23319',
    scrim: 'rgba(16, 35, 31, 0.45)',
    apple: '#000000',
    onApple: '#FFFFFF',
  },
};

export const space = { xs: 4, s: 8, m: 12, l: 16, xl: 24, xxl: 32, huge: 48, vast: 64 } as const;
export const radius = 12;
export const touch = 48;
export const columnWidth = 440;

export const fonts = {
  display: 'BricolageGrotesque_700Bold',
  displaySoft: 'BricolageGrotesque_600SemiBold',
  body: 'InstrumentSans_400Regular',
  medium: 'InstrumentSans_500Medium',
  strong: 'InstrumentSans_600SemiBold',
} as const;

export const type = {
  hero: { fontFamily: fonts.display, fontSize: 44, lineHeight: 46, letterSpacing: -1 },
  title: { fontFamily: fonts.display, fontSize: 32, lineHeight: 36, letterSpacing: -0.6 },
  heading: { fontFamily: fonts.displaySoft, fontSize: 21, lineHeight: 27, letterSpacing: -0.2 },
  body: { fontFamily: fonts.body, fontSize: 17, lineHeight: 25 },
  strong: { fontFamily: fonts.strong, fontSize: 17, lineHeight: 25 },
  small: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21 },
  smallStrong: { fontFamily: fonts.strong, fontSize: 15, lineHeight: 21 },
  clock: { fontFamily: fonts.display, fontSize: 56, lineHeight: 60, letterSpacing: -1 },
} as const;
export type TypeStyle = keyof typeof type;

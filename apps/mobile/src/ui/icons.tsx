import type { ReactNode } from 'react';
import Svg, { Circle, Path } from 'react-native-svg';

/** Our own icons: 24 x 24, one 1.9 stroke, round ends. Always hidden from screen readers; the button has the label. */
export interface IconProps {
  color: string;
  size?: number;
}
const Icon = ({ color, size = 24, children }: IconProps & { children: ReactNode }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    {children}
  </Svg>
);
const HANDSET =
  'M6.2 3.6h2.4a1 1 0 0 1 1 .8l.7 3.2a1 1 0 0 1-.3 1L8.4 10a12.6 12.6 0 0 0 5.6 5.6l1.4-1.6a1 1 0 0 1 1-.3l3.2.7a1 1 0 0 1 .8 1v2.4a2 2 0 0 1-2.1 2A16.2 16.2 0 0 1 4.2 5.7a2 2 0 0 1 2-2.1Z';

export const PhoneIcon = (p: IconProps) => <Icon {...p}><Path d={HANDSET} /></Icon>;
export const HangUpIcon = (p: IconProps) => (
  <Icon {...p}>
    <Path d="M3.2 14.9c-.6-.6-.8-1.5-.5-2.3C3.9 9.9 7.6 8.2 12 8.2s8.1 1.7 9.3 4.4c.3.8.1 1.7-.5 2.3l-1.1 1.1a1 1 0 0 1-1.2.2l-2.7-1.5a1 1 0 0 1-.5-.9v-1.7a13 13 0 0 0-6.6 0v1.7a1 1 0 0 1-.5.9l-2.7 1.5a1 1 0 0 1-1.2-.2Z" />
  </Icon>
);
export const MicIcon = (p: IconProps) => <Icon {...p}><Path d="M12 3.5a2.8 2.8 0 0 0-2.8 2.8v5a2.8 2.8 0 0 0 5.6 0v-5A2.8 2.8 0 0 0 12 3.5ZM5.8 11a6.2 6.2 0 0 0 12.4 0M12 17.2v3.3" /></Icon>;
export const MicOffIcon = (p: IconProps) => <Icon {...p}><Path d="M9.2 9.2v2.1a2.8 2.8 0 0 0 4.5 2.2M14.8 10.6V6.3a2.8 2.8 0 0 0-5.3-1.2M5.8 11a6.2 6.2 0 0 0 9.9 5M18.2 11a6 6 0 0 1-.5 2.4M12 17.2v3.3M4 4l16 16" /></Icon>;
export const SpeakerIcon = (p: IconProps) => <Icon {...p}><Path d="M4 9.5v5h3.2l4.8 4v-13l-4.8 4ZM15.5 9a4.2 4.2 0 0 1 0 6M18.2 6.4a8 8 0 0 1 0 11.2" /></Icon>;
export const BackIcon = (p: IconProps) => <Icon {...p}><Path d="M14.5 5.5 8 12l6.5 6.5" /></Icon>;
export const NextIcon = (p: IconProps) => <Icon {...p}><Path d="m9.5 5.5 6.5 6.5-6.5 6.5" /></Icon>;
export const CloseIcon = (p: IconProps) => <Icon {...p}><Path d="m6 6 12 12M18 6 6 18" /></Icon>;
export const CheckIcon = (p: IconProps) => <Icon {...p}><Path d="m5 12.5 4.6 4.6L19 7.5" /></Icon>;
export const PlusIcon = (p: IconProps) => <Icon {...p}><Path d="M12 5v14M5 12h14" /></Icon>;
export const ShareIcon = (p: IconProps) => <Icon {...p}><Path d="M12 15V3.8M7.8 7.8 12 3.6l4.2 4.2M5.5 12v7a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1v-7" /></Icon>;
export const CopyIcon = (p: IconProps) => <Icon {...p}><Path d="M9 9h9.5a1 1 0 0 1 1 1v9.5a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V10a1 1 0 0 1 1-1ZM5.5 15h-1a1 1 0 0 1-1-1V4.5a1 1 0 0 1 1-1H14a1 1 0 0 1 1 1v1" /></Icon>;
export const BellIcon = (p: IconProps) => <Icon {...p}><Path d="M6.5 16.5V10.8a5.5 5.5 0 0 1 11 0v5.7l1.3 1.3H5.2ZM10 20.3h4" /></Icon>;
export const HomeIcon = (p: IconProps) => <Icon {...p}><Path d="M4 11 12 4.2 20 11v8.3a.7.7 0 0 1-.7.7H4.7a.7.7 0 0 1-.7-.7Z" /></Icon>;
export const FeedIcon = (p: IconProps) => <Icon {...p}><Circle cx={9} cy={12} r={5.3} /><Circle cx={15} cy={12} r={5.3} /></Icon>;
export const PeopleIcon = (p: IconProps) => <Icon {...p}><Circle cx={8.8} cy={8.3} r={3.5} /><Path d="M2.8 19.8a6 6 0 0 1 12 0M15.8 5a3.5 3.5 0 0 1 0 6.6M17.6 14.3a6 6 0 0 1 3.6 5.5" /></Icon>;
export const TuneIcon = (p: IconProps) => <Icon {...p}><Path d="M4 7.5h8.5M17.5 7.5H20M4 16.5h2.5M11.5 16.5H20" /><Circle cx={15} cy={7.5} r={2.5} /><Circle cx={9} cy={16.5} r={2.5} /></Icon>;
export const CameraIcon = (p: IconProps) => <Icon {...p}><Path d="M4.5 7.5h3l1.5-2.3h6l1.5 2.3h3a1 1 0 0 1 1 1v9.5a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1V8.5a1 1 0 0 1 1-1Z" /><Circle cx={12} cy={13} r={3.3} /></Icon>;
/** Filled marks for the sign-in buttons. */
export const AppleMark = ({ color, size = 20 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill={color} aria-hidden>
    <Path d="M16.7 12.7c0-2.3 1.9-3.4 2-3.5-1.1-1.6-2.8-1.8-3.4-1.8-1.4-.1-2.8.9-3.5.9s-1.8-.8-3-.8c-1.5 0-2.9.9-3.7 2.3-1.6 2.7-.4 6.8 1.1 9 .8 1.1 1.7 2.3 2.9 2.3 1.1 0 1.6-.7 3-.7s1.8.7 3 .7 2-1.1 2.8-2.2c.9-1.3 1.2-2.5 1.2-2.6-.1 0-2.4-.9-2.4-3.6ZM14.4 5.9c.6-.8 1.1-1.9.9-2.9-.9 0-2.1.6-2.7 1.4-.6.7-1.1 1.8-1 2.8 1.1.1 2.1-.5 2.8-1.3Z" />
  </Svg>
);
/** Google asks for its own four colors, whatever the button looks like. */
export const GoogleMark = ({ size = 20 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 48 48" aria-hidden>
    <Path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
    <Path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
    <Path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
    <Path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
  </Svg>
);

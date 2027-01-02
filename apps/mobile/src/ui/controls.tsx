import type { ComponentType, ReactNode } from 'react';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Switch, TextInput, View, type TextInputProps } from 'react-native';
import { CheckIcon, NextIcon, type IconProps } from './icons';
import { fonts, radius, space, touch, type } from './theme';
import { Txt } from './Txt';
import { useColors } from './useTheme';

type Icon = ComponentType<IconProps>;

export const Button = ({
  label, onPress, kind = 'main', icon: IconC, busy, disabled, testID, hint,
}: {
  label: string;
  onPress: () => void;
  /** main: lamp yellow, one per screen. quiet: outlined. danger: can't be undone. apple: only for signing in with Apple. */
  kind?: 'main' | 'quiet' | 'danger' | 'apple';
  icon?: Icon;
  busy?: boolean;
  disabled?: boolean;
  testID: string;
  hint?: string;
}) => {
  const c = useColors();
  const [bg, fg] = kind === 'main' ? [c.lamp, c.onLamp] : kind === 'danger' ? [c.danger, c.onDanger] : kind === 'apple' ? [c.apple, c.onApple] : ['transparent', c.text];
  const off = disabled || busy;
  return (
    <Pressable
      role="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ disabled: !!off, busy: !!busy }}
      disabled={off}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: bg },
        kind === 'quiet' && { borderWidth: 1.5, borderColor: c.edge },
        pressed && { transform: [{ scale: 0.985 }], opacity: 0.86 },
        disabled && !busy && { opacity: 0.45 },
      ]}
    >
      {busy ? <ActivityIndicator color={fg} /> : IconC ? <IconC color={fg} size={22} /> : null}
      <Txt v="strong" style={{ color: fg, flexShrink: 1 }}>{label}</Txt>
    </Pressable>
  );
};

/** Text you can press. */
export const LinkButton = ({ label, onPress, testID, danger, disabled, align = 'left' }: { label: string; onPress: () => void; testID: string; danger?: boolean; disabled?: boolean; align?: 'left' | 'center' }) => (
  <Pressable
    role="button"
    accessibilityLabel={label}
    accessibilityState={{ disabled: !!disabled }}
    disabled={disabled}
    onPress={onPress}
    testID={testID}
    style={({ pressed }) => [styles.link, { alignSelf: align === 'left' ? 'flex-start' : 'center' }, (pressed || disabled) && { opacity: 0.6 }]}
  >
    <Txt v="strong" c={danger ? 'dangerText' : 'text'} style={styles.underline}>{label}</Txt>
  </Pressable>
);

export const IconButton = ({ label, icon: IconC, onPress, testID, disabled }: { label: string; icon: Icon; onPress: () => void; testID: string; disabled?: boolean }) => {
  const c = useColors();
  return (
    <Pressable role="button" accessibilityLabel={label} disabled={disabled} accessibilityState={{ disabled: !!disabled }} onPress={onPress} testID={testID} style={({ pressed }) => [styles.icon, pressed && { opacity: 0.6 }]}>
      <IconC color={c.text} />
    </Pressable>
  );
};

/** A large round control on the call screens, with its name underneath. */
export const CallButton = ({
  label, icon: IconC, onPress, testID, look, size = 72, pressedState, disabled,
}: {
  label: string;
  icon: Icon;
  onPress: () => void;
  testID: string;
  look: 'hangUp' | 'answer' | 'outline' | 'on';
  size?: number;
  /** For toggles such as mute. */
  pressedState?: boolean;
  disabled?: boolean;
}) => {
  const c = useColors();
  const [bg, fg] = look === 'hangUp' ? [c.tomato, c.onTomato] : look === 'answer' ? [c.onLamp, c.lamp] : look === 'on' ? [c.text, c.bg] : ['transparent', c.text];
  return (
    <Pressable
      role="button"
      accessibilityLabel={label}
      aria-pressed={pressedState}
      accessibilityState={{ disabled: !!disabled, ...(pressedState !== undefined && { selected: pressedState }) }}
      disabled={disabled}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [{ alignItems: 'center', gap: space.s, minWidth: 88 }, pressed && { opacity: 0.75 }, disabled && { opacity: 0.4 }]}
    >
      <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, borderWidth: look === 'outline' ? 1.8 : 0, borderColor: c.edge, alignItems: 'center', justifyContent: 'center' }}>
        <IconC color={fg} size={Math.round(size * 0.42)} />
      </View>
      <Txt v="smallStrong" center>{label}</Txt>
    </Pressable>
  );
};

export const Hairline = () => <View style={{ height: StyleSheet.hairlineWidth * 2, backgroundColor: useColors().line }} />;

/** One line in a list. Pressable when it has `onPress`. */
export const Row = ({
  title, detail, left, right, onPress, testID, danger, chevron = !!onPress,
}: {
  title: string;
  detail?: string | null;
  left?: ReactNode;
  right?: ReactNode;
  onPress?: () => void;
  testID?: string;
  danger?: boolean;
  chevron?: boolean;
}) => {
  const c = useColors();
  const body = (
    <>
      {left}
      <View style={{ flex: 1, gap: 2 }}>
        <Txt v="strong" c={danger ? 'dangerText' : 'text'}>{title}</Txt>
        {detail ? <Txt v="small" c="soft">{detail}</Txt> : null}
      </View>
      {right}
      {chevron ? <NextIcon color={c.soft} size={20} /> : null}
    </>
  );
  return (
    <View>
      {onPress ? (
        <Pressable role="button" accessibilityLabel={detail ? `${title}. ${detail}` : title} onPress={onPress} testID={testID} style={({ pressed }) => [styles.row, pressed && { backgroundColor: c.raised }]}>
          {body}
        </Pressable>
      ) : (
        <View style={styles.row} testID={testID}>{body}</View>
      )}
      <Hairline />
    </View>
  );
};

export const ToggleRow = ({ title, detail, value, onChange, testID, disabled }: { title: string; detail?: string; value: boolean; onChange: (v: boolean) => void; testID: string; disabled?: boolean }) => {
  const c = useColors();
  return (
    <Row
      title={title}
      detail={detail}
      right={
        <Switch
          value={value}
          onValueChange={onChange}
          disabled={disabled}
          accessibilityLabel={title}
          testID={testID}
          trackColor={{ true: c.lamp, false: c.edge }}
          thumbColor={c.knob}
          ios_backgroundColor={c.edge}
          {...({ activeThumbColor: c.knob } as object)}
        />
      }
    />
  );
};

/** Pick one from a short list. */
export const Choices = <T extends string>({ label, options, value, onChange, testID, disabled }: {
  label: string;
  options: readonly { id: T; title: string; detail?: string }[];
  value: T | null;
  onChange: (id: T) => void;
  testID: (id: T) => string;
  disabled?: boolean;
}) => {
  const c = useColors();
  return (
    <View role="radiogroup" accessibilityLabel={label}>
      {options.map((o) => {
        const on = o.id === value;
        return (
          <View key={o.id}>
            <Pressable role="radio" aria-checked={on} accessibilityLabel={o.detail ? `${o.title}. ${o.detail}` : o.title} disabled={disabled} onPress={() => onChange(o.id)} testID={testID(o.id)} style={({ pressed }) => [styles.row, pressed && { backgroundColor: c.raised }]}>
              <View style={[styles.radio, { borderColor: on ? c.me : c.edge, borderWidth: on ? 7 : 1.8 }]} />
              <View style={{ flex: 1, gap: 2 }}>
                <Txt v={on ? 'strong' : 'body'}>{o.title}</Txt>
                {o.detail ? <Txt v="small" c="soft">{o.detail}</Txt> : null}
              </View>
            </Pressable>
            <Hairline />
          </View>
        );
      })}
    </View>
  );
};

export const Checkbox = ({ label, value, onChange, testID }: { label: string; value: boolean; onChange: (v: boolean) => void; testID: string }) => {
  const c = useColors();
  return (
    <Pressable role="checkbox" aria-checked={value} accessibilityLabel={label} onPress={() => onChange(!value)} testID={testID} style={styles.check}>
      <View style={[styles.box, { borderColor: value ? c.lamp : c.edge, backgroundColor: value ? c.lamp : 'transparent' }]}>
        {value ? <CheckIcon color={c.onLamp} size={20} /> : null}
      </View>
      <Txt style={{ flex: 1 }}>{label}</Txt>
    </Pressable>
  );
};

export const Field = ({ label, error, ...rest }: TextInputProps & { label: string; error?: string | null; testID: string }) => {
  const c = useColors();
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: space.s }}>
      <Txt v="smallStrong">{label}</Txt>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={c.soft}
        maxFontSizeMultiplier={2}
        {...rest}
        onFocus={(e) => { setFocused(true); rest.onFocus?.(e); }}
        onBlur={(e) => { setFocused(false); rest.onBlur?.(e); }}
        style={[type.body, { fontFamily: fonts.medium, color: c.text, backgroundColor: c.raised, borderColor: error ? c.dangerText : focused ? c.text : c.edge, borderWidth: 1.5, borderRadius: radius, paddingHorizontal: space.l, paddingVertical: space.m, minHeight: 52 }, rest.multiline && { minHeight: 120, textAlignVertical: 'top' }]}
      />
      {error ? <Txt v="small" c="dangerText" role="alert">{error}</Txt> : null}
    </View>
  );
};

const styles = StyleSheet.create({
  button: { minHeight: 54, borderRadius: radius, paddingHorizontal: space.xl, paddingVertical: space.m, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.m },
  link: { minHeight: touch, justifyContent: 'center' },
  underline: { textDecorationLine: 'underline' },
  icon: { width: touch, height: touch, alignItems: 'center', justifyContent: 'center' },
  row: { minHeight: 60, paddingVertical: space.m, flexDirection: 'row', alignItems: 'center', gap: space.l },
  radio: { width: 24, height: 24, borderRadius: 12 },
  check: { flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: touch, paddingVertical: space.s },
  box: { width: 28, height: 28, borderRadius: 7, borderWidth: 1.8, alignItems: 'center', justifyContent: 'center' },
});

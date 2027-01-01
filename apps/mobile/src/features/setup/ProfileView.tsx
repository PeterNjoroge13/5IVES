import { displayNameSchema, usernameFrom, usernameSchema } from '@app/shared';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { ids } from '../../lib/testIds';
import { UsernameField, type CheckUsername, type Refused } from './UsernameField';
import { Avatar, Button, CameraIcon, Checkbox, Field, LinkButton, Screen, space, TINTS, touch, Txt, useColors, useIsDark } from '../../ui';

export interface ProfileDraft {
  name: string;
  photoURL: string | null;
  username: string;
  /** Null until they pick one. */
  tint?: number | null;
}

/** Used while signing up, and later from Settings. */
export const ProfileView = ({ initial, setup, uid, pickPhoto, checkUsername, onSave, onBack }: {
  initial: ProfileDraft;
  /** Signing up also asks for age. */
  setup: boolean;
  uid: string;
  pickPhoto: () => Promise<string | null>;
  checkUsername: CheckUsername;
  onSave: (draft: ProfileDraft) => Promise<void> | void;
  onBack: () => void;
}) => {
  const [name, setName] = useState(initial.name);
  const [photoURL, setPhoto] = useState(initial.photoURL);
  const [tint, setTint] = useState(initial.tint ?? null);
  const [username, setUsername] = useState(initial.username || (setup ? usernameFrom(initial.name) : ''));
  // While signing up it follows the name, until they type one of their own.
  const [own, setOwn] = useState(!!initial.username || !setup);
  const [refused, setRefused] = useState<Refused | null>(null);
  const [adult, setAdult] = useState(false);
  const [busy, setBusy] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    const checked = displayNameSchema.safeParse(name);
    if (!checked.success) return setNameError(checked.error.issues[0]?.message ?? 'Add your name');
    const handle = usernameSchema.safeParse(username);
    if (!handle.success) return setRefused({ message: handle.error.issues[0]?.message ?? 'Pick a username', ideas: [] });
    setBusy(true);
    setError(null);
    try {
      const { free, ideas } = handle.data === initial.username ? { free: true, ideas: [] } : await checkUsername(handle.data);
      if (free) await onSave({ name: checked.data, username: handle.data, photoURL, tint });
      else setRefused({ message: 'That one is taken.', ideas });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    setBusy(false);
  };
  const choose = async () => {
    setError(null);
    try {
      const next = await pickPhoto();
      if (next) setPhoto(next);
    } catch {
      setError("We couldn't use that picture. Try another one.");
    }
  };
  return (
    <Screen
      testID={setup ? ids.screen.you : ids.screen.profile}
      title={setup ? 'Who will your friends see?' : 'Profile'}
      onBack={onBack}
      footer={<Button label={setup ? 'Next' : 'Save'} busy={busy} disabled={!name.trim() || !username || (setup && !adult)} onPress={() => void save()} testID={setup ? ids.you.next : ids.profile.save} />}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xl, marginBottom: space.xl }}>
        <Avatar uid={uid} name={name || '?'} photoURL={photoURL} tint={tint} size={96} />
        <View style={{ flex: 1 }}>
          <Button label={photoURL ? 'Change photo' : 'Add a photo'} kind="quiet" icon={CameraIcon} onPress={() => void choose()} testID={ids.you.photo} />
          {photoURL ? <LinkButton label="Remove photo" onPress={() => setPhoto(null)} testID={ids.you.removePhoto} /> : null}
        </View>
      </View>
      <Field label="Your name" value={name} onChangeText={(t) => { setName(t); setNameError(null); if (!own) { setUsername(usernameFrom(t)); setRefused(null); } }} error={nameError} placeholder="What friends call you" autoComplete="name" autoCapitalize="words" returnKeyType="done" maxLength={60} testID={ids.you.name} />
      <UsernameField value={username} current={initial.username} check={checkUsername} refused={refused} onRefused={setRefused} onChange={(t) => { setUsername(t); setOwn(true); setRefused(null); }} />
      {!setup && !photoURL ? <TintPicker value={tint} onChange={setTint} /> : null}
      {setup ? (
        <View style={{ marginTop: space.xl }}>
          <Checkbox label="I'm 18 or older" value={adult} onChange={setAdult} testID={ids.you.adult} />
        </View>
      ) : null}
      {error ? <Txt c="dangerText" role="alert" style={{ marginTop: space.l }}>{error}</Txt> : null}
    </Screen>
  );
};

const COLOR_NAMES = ['Deep green', 'Sage', 'Brown', 'Sea', 'Gray green'];
const TintPicker = ({ value, onChange }: { value: number | null; onChange: (n: number) => void }) => {
  const c = useColors();
  const dark = useIsDark();
  return (
    <View style={{ marginTop: space.xl, gap: space.m }}>
      <Txt v="smallStrong">Your color</Txt>
      <View role="radiogroup" accessibilityLabel="Your color" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.m }}>
        {TINTS.map((t, n) => (
          <Pressable key={n} role="radio" aria-checked={value === n} accessibilityLabel={COLOR_NAMES[n]} onPress={() => onChange(n)} testID={ids.you.tint(n)} style={{ width: touch, height: touch, borderRadius: touch / 2, borderWidth: 3, borderColor: value === n ? c.text : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ width: touch - 14, height: touch - 14, borderRadius: touch / 2, backgroundColor: t[dark ? 'dark' : 'light'][0] }} />
          </Pressable>
        ))}
      </View>
    </View>
  );
};

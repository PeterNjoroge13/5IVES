import { displayNameSchema } from '@app/shared';
import { useState } from 'react';
import { View } from 'react-native';
import { ids } from '../../lib/testIds';
import { Avatar, Button, CameraIcon, Checkbox, Field, LinkButton, Screen, space, Txt } from '../../ui';

export interface ProfileDraft {
  name: string;
  photoURL: string | null;
}

/** Used while signing up, and later from Settings. */
export const ProfileView = ({ initial, setup, uid, pickPhoto, onSave, onBack }: {
  initial: ProfileDraft;
  /** Signing up also asks for age. */
  setup: boolean;
  uid: string;
  pickPhoto: () => Promise<string | null>;
  onSave: (draft: ProfileDraft) => Promise<void> | void;
  onBack: () => void;
}) => {
  const [name, setName] = useState(initial.name);
  const [photoURL, setPhoto] = useState(initial.photoURL);
  const [adult, setAdult] = useState(false);
  const [busy, setBusy] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    const checked = displayNameSchema.safeParse(name);
    if (!checked.success) return setNameError(checked.error.issues[0]?.message ?? 'Add your name');
    setBusy(true);
    setError(null);
    try {
      await onSave({ name: checked.data, photoURL });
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
      footer={<Button label={setup ? 'Next' : 'Save'} busy={busy} disabled={!name.trim() || (setup && !adult)} onPress={() => void save()} testID={setup ? ids.you.next : ids.profile.save} />}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xl, marginBottom: space.xl }}>
        <Avatar uid={uid} name={name || '?'} photoURL={photoURL} size={96} />
        <View style={{ flex: 1 }}>
          <Button label={photoURL ? 'Change photo' : 'Add a photo'} kind="quiet" icon={CameraIcon} onPress={() => void choose()} testID={ids.you.photo} />
          {photoURL ? <LinkButton label="Remove photo" onPress={() => setPhoto(null)} testID={ids.you.removePhoto} /> : null}
        </View>
      </View>
      <Field label="Your name" value={name} onChangeText={(t) => { setName(t); setNameError(null); }} error={nameError} placeholder="What friends call you" autoComplete="name" autoCapitalize="words" returnKeyType="done" maxLength={60} testID={ids.you.name} />
      {setup ? (
        <View style={{ marginTop: space.xl }}>
          <Checkbox label="I'm 18 or older" value={adult} onChange={setAdult} testID={ids.you.adult} />
        </View>
      ) : null}
      {error ? <Txt c="dangerText" role="alert" style={{ marginTop: space.l }}>{error}</Txt> : null}
    </Screen>
  );
};

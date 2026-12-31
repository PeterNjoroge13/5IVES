import { LIMITS } from '@app/shared';
import { useState } from 'react';
import { View } from 'react-native';
import { ids } from '../../lib/testIds';
import { Button, Field, space, Txt } from '../../ui';

/** One thing to bring up next time. Shown again during the call. */
export const NoteField = ({ note, name, onSave }: { note: string; name: string; onSave: (note: string) => Promise<void> }) => {
  const [text, setText] = useState(note);
  const [saved, setSaved] = useState(note);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Changed on another phone. Keep what is being typed here.
  if (note !== saved && !busy) {
    if (text === saved) setText(note);
    setSaved(note);
  }
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await onSave(text.trim());
      setText(text.trim());
      setSaved(text.trim());
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    setBusy(false);
  };
  return (
    <View style={{ marginTop: space.xxl, gap: space.m }}>
      <Field label="Something to ask next time" value={text} onChangeText={setText} multiline maxLength={LIMITS.noteMaxChars} placeholder="How did the move go?" error={error} testID={ids.friend.note} />
      <Txt v="small" c="soft">Only you can see this. It comes up while you&apos;re on a call with {name}.</Txt>
      {text.trim() !== saved ? <Button label="Save note" kind="quiet" busy={busy} onPress={() => void save()} testID={ids.friend.saveNote} /> : null}
    </View>
  );
};

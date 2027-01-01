import { usernameSchema, type ApiOutput } from '@app/shared';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { ids } from '../../lib/testIds';
import { Field, LinkButton, space, Txt } from '../../ui';

export type CheckUsername = (username: string) => Promise<ApiOutput['checkUsername']>;
export interface Refused {
  message: string;
  /** Names that are free. */
  ideas: string[];
}

/** Says whether a name is free while they type. */
export const UsernameField = ({ value, current, check, refused, onRefused, onChange }: {
  value: string;
  current: string;
  check: CheckUsername;
  refused: Refused | null;
  onRefused: (r: Refused) => void;
  onChange: (username: string) => void;
}) => {
  const [free, setFree] = useState<string | null>(null);
  useEffect(() => {
    if (!value || value === current) return;
    let wanted = true;
    const timer = setTimeout(() => {
      const read = usernameSchema.safeParse(value);
      if (!read.success) return onRefused({ message: read.error.issues[0]?.message ?? '', ideas: [] });
      // Checked again on Next, so a failure here can stay quiet.
      check(read.data).then((r) => {
        if (!wanted) return;
        if (r.free) setFree(value);
        else onRefused({ message: 'That one is taken.', ideas: r.ideas });
      }, () => undefined);
    }, 500);
    return () => {
      wanted = false;
      clearTimeout(timer);
    };
    // `check` and `onRefused` are new on every render, and only the name matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, current]);
  return (
    <View style={{ marginTop: space.xl }}>
      <Field label="Username" value={value} onChangeText={(t) => onChange(t.replace(/^@/, '').toLowerCase().replace(/\s/g, ''))} error={refused?.message} placeholder="maya.okafor" autoCapitalize="none" autoCorrect={false} autoComplete="off" spellCheck={false} maxLength={30} testID={ids.username.input} />
      {refused?.ideas.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space.l }}>
          {refused.ideas.map((idea, n) => <LinkButton key={idea} label={idea} onPress={() => onChange(idea)} testID={ids.username.idea(n)} />)}
        </View>
      ) : null}
      {refused ? null : <Txt v="small" c="soft" style={{ marginTop: space.s }}>{free === value && value ? `@${value} is free.` : 'Friends can add you with this.'}</Txt>}
    </View>
  );
};

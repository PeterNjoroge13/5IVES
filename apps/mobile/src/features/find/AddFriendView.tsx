import type { ApiOutput } from '@app/shared';
import { useState } from 'react';
import { View } from 'react-native';
import { firstName } from '../../lib/format';
import { ids } from '../../lib/testIds';
import { Avatar, Button, Field, Hairline, Row, Screen, space, Txt } from '../../ui';

export type Found = ApiOutput['findPerson']['person'];
const STANDING: Record<Exclude<NonNullable<Found>['relation'], 'none'>, string> = {
  me: "That's you.",
  friends: "You're already friends.",
  iAsked: 'Waiting for a yes.',
  theyAsked: 'They asked you too.',
};

export const AddFriendView = ({ me, found: start, onFind, onAsk, onContacts, onLink, onBack }: {
  /** My own username. */
  me: string | null;
  /** Undefined before a search, null when it found nobody. */
  found?: Found;
  onFind: (username: string) => Promise<Found>;
  onAsk: (username: string) => Promise<void>;
  onContacts?: () => void;
  onLink: () => void;
  onBack: () => void;
}) => {
  const [text, setText] = useState('');
  const [found, setFound] = useState<Found | undefined>(start);
  const [busy, setBusy] = useState<'find' | 'ask' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = async (what: 'find' | 'ask', task: () => Promise<void>) => {
    setBusy(what);
    setError(null);
    try {
      await task();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    setBusy(null);
  };
  const username = text.trim().replace(/^@/, '').toLowerCase();
  const find = () => username && !busy && void run('find', async () => setFound(await onFind(username)));
  return (
    <Screen testID={ids.screen.add} title="Add a friend" onBack={onBack}>
      <Field label="Their username" value={text} onChangeText={(t) => { setText(t); setFound(undefined); setError(null); }} error={error} placeholder="sam.rivera" autoCapitalize="none" autoCorrect={false} autoComplete="off" spellCheck={false} returnKeyType="search" onSubmitEditing={find} maxLength={30} testID={ids.add.input} />
      {found ? (
        <View testID={ids.add.person} style={{ marginTop: space.xl, gap: space.l }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.l }}>
            <Avatar uid={found.username ?? ''} name={found.displayName} photoURL={found.photoURL} tint={found.tint} size={64} />
            <View style={{ flex: 1 }}>
              <Txt v="heading">{found.displayName}</Txt>
              <Txt v="small" c="soft">@{found.username}</Txt>
              {found.relation === 'none' ? null : <Txt style={{ marginTop: space.xs }}>{STANDING[found.relation]}</Txt>}
            </View>
          </View>
          {found.relation === 'none' || found.relation === 'theyAsked' ? (
            <Button label={found.relation === 'none' ? `Ask ${firstName(found.displayName)}` : 'Say yes'} busy={busy === 'ask'} onPress={() => void run('ask', () => onAsk(found.username as string))} testID={ids.add.ask} />
          ) : null}
        </View>
      ) : (
        <View style={{ marginTop: space.l }}>
          {found === null ? <Txt role="alert" style={{ marginBottom: space.l }}>We can&apos;t find anyone called @{username || 'that'}. Check the spelling, or send them a link.</Txt> : null}
          <Button label="Find" busy={busy === 'find'} disabled={!username} onPress={find} testID={ids.add.find} />
        </View>
      )}
      <View style={{ marginTop: space.xxl }}>
        <Hairline />
        {onContacts ? <Row title="Find friends in your contacts" detail="See who's already here" onPress={onContacts} testID={ids.add.contacts} /> : null}
        <Row title="Send an invite link" detail="For someone who doesn't have the app yet" onPress={onLink} testID={ids.add.link} />
      </View>
      {me ? <Txt c="soft" selectable style={{ marginTop: space.xl }} testID={ids.add.mine}>Your username is @{me}. Friends can add you with it.</Txt> : null}
    </Screen>
  );
};

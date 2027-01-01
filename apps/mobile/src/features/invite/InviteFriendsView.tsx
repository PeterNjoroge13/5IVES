import { View } from 'react-native';
import { ids } from '../../lib/testIds';
import { Button, CopyIcon, InlineError, InlineLoading, LinkButton, radius, Rings, Screen, ShareIcon, space, Txt, useColors } from '../../ui';

export const InviteFriendsView = ({ link, error, setup, canShare, canCopy, shared, onShare, onCopy, onRetry, onDone, onContacts }: {
  link: string | null;
  error?: string | null;
  setup: boolean;
  canShare: boolean;
  canCopy: boolean;
  shared: boolean;
  onShare: () => void;
  onCopy: () => void;
  onRetry: () => void;
  onDone: () => void;
  /** Missing where there are no contacts to look in. */
  onContacts?: () => void;
}) => {
  const c = useColors();
  return (
    <Screen
      testID={ids.screen.inviteFriends}
      title={setup ? 'Invite three friends' : 'Send an invite link'}
      onBack={setup ? undefined : onDone}
      footer={
        <View style={{ gap: space.m }}>
          {canShare ? <Button label="Share link" icon={ShareIcon} disabled={!link} onPress={onShare} testID={ids.invite.share} /> : null}
          {canCopy ? <Button label="Copy link" icon={CopyIcon} kind={canShare ? 'quiet' : 'main'} disabled={!link} onPress={onCopy} testID={ids.invite.copy} /> : null}
          {setup && onContacts ? <Button label="Find friends in your contacts" kind="quiet" onPress={onContacts} testID={ids.invite.contacts} /> : null}
          {setup ? <LinkButton label={shared ? "I'm done" : 'Skip for now'} align="center" onPress={onDone} testID={ids.invite.skip} /> : null}
        </View>
      }
    >
      <Txt c="soft">{setup ? "With three, there's nearly always someone free when you are." : 'Send this to someone you would like to hear from more.'} The same link works for all of them, and you say yes to each one.</Txt>
      {setup ? <Txt v="small" c="soft" style={{ marginTop: space.m }}>Friends can see who you talked to, from the next day. You can turn that off in Settings.</Txt> : null}
      <View style={{ flexGrow: 1, justifyContent: 'center', minHeight: 250 }}>
        <Rings mode="apart" size={140} />
      </View>
      {error ? <InlineError message={error} onRetry={onRetry} /> : link ? (
        <View style={{ backgroundColor: c.raised, borderRadius: radius, padding: space.l }}>
          <Txt v="small" selectable testID={ids.invite.link}>{link}</Txt>
        </View>
      ) : <InlineLoading />}
    </Screen>
  );
};

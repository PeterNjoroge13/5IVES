import { isPaused, type Millis, type Rhythm, type UserDoc } from '@app/shared';
import { useState } from 'react';
import { View } from 'react-native';
import { hoursSummary, resumeTime, zoneCity } from '../../lib/format';
import type { Look } from '../../lib/look';
import { ids } from '../../lib/testIds';
import { Avatar, Button, Confirm, Row, Screen, space, ToggleRow, Txt } from '../../ui';

export type SettingsPage = 'profile' | 'hours' | 'timeZone' | 'pause' | 'blocked' | 'help' | 'privacy' | 'terms' | 'delete' | 'recaps' | 'rhythm' | 'look' | 'findable' | 'feed';

export const RHYTHMS: Record<Rhythm, string> = { daily: 'Every day', some: 'Every few days', weekly: 'About once a week' };
export const LOOKS: Record<Look, string> = { auto: 'Same as my phone', light: 'Light', dark: 'Dark' };

const foundBy = (me: UserDoc): string => {
  const by = [me.username && me.findByUsername !== false && 'username', me.phone && me.findByPhone !== false && 'phone number'].filter(Boolean);
  return by.length ? `People with your ${by.join(' or ')}` : 'Only people you send a link to';
};

export const SettingsView = ({ uid, me, now, hasRecaps, notifications, savingNotifications, error, look, account, downloading, onDownload, onOpen, onNotifications, onSignOut }: {
  uid: string;
  me: UserDoc;
  now: Millis;
  hasRecaps: boolean;
  notifications: boolean;
  savingNotifications?: boolean;
  error?: string | null;
  look: Look;
  /** "Apple, maya@example.com". */
  account?: string | null;
  downloading?: boolean;
  onDownload: () => void;
  onOpen: (page: SettingsPage) => void;
  onNotifications: (on: boolean) => void;
  onSignOut: () => Promise<void>;
}) => {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const paused = isPaused(me, now);
  return (
    <Screen testID={ids.screen.settings} title="Settings" bottom={false}>
      {error ? <Txt c="dangerText" role="alert" style={{ marginBottom: space.m }}>{error}</Txt> : null}
      <Row title={me.displayName} detail={me.username ? `@${me.username}` : 'Pick a username'} left={<Avatar uid={uid} name={me.displayName} photoURL={me.photoURL} tint={me.tint} size={52} />} onPress={() => onOpen('profile')} testID={ids.settings.profile} />
      <Row title="When we can call you" detail={hoursSummary(me.availability)} onPress={() => onOpen('hours')} testID={ids.settings.hours} />
      <Row title="How often" detail={RHYTHMS[me.rhythm ?? 'daily']} onPress={() => onOpen('rhythm')} testID={ids.settings.rhythm} />
      <Row title="Time zone" detail={zoneCity(me.timeZone)} onPress={() => onOpen('timeZone')} testID={ids.settings.timeZone} />
      <Row title="Take a break" detail={!paused ? 'Off' : me.pausedUntil === null ? 'Until you turn it off' : `Until ${resumeTime(me.pausedUntil, me.timeZone, now)}`} onPress={() => onOpen('pause')} testID={ids.settings.pause} />
      <ToggleRow title="Notifications" detail={`When you missed a friend, or someone says yes. Calls always come through.`} value={notifications} disabled={savingNotifications} onChange={onNotifications} testID={ids.settings.notifications} />
      <Row title="Light or dark" detail={LOOKS[look]} onPress={() => onOpen('look')} testID={ids.settings.look} />
      {hasRecaps ? <Row title="Your months" detail="Past recaps" onPress={() => onOpen('recaps')} testID={ids.settings.recaps} /> : null}
      <View style={{ marginTop: space.xxl }}>
        <Row title="Who can find you" detail={foundBy(me)} onPress={() => onOpen('findable')} testID={ids.settings.findable} />
        <Row title="Friends feed" detail={me.inFeed === false ? "You're not in it" : 'Friends see who you talked to'} onPress={() => onOpen('feed')} testID={ids.settings.feed} />
        <Row title="Blocked people" onPress={() => onOpen('blocked')} testID={ids.settings.blocked} />
        <Row title="Help" onPress={() => onOpen('help')} testID={ids.settings.help} />
        <Row title="Privacy" onPress={() => onOpen('privacy')} testID={ids.settings.privacy} />
        <Row title="Terms" onPress={() => onOpen('terms')} testID={ids.settings.terms} />
      </View>
      <View style={{ marginTop: space.xxl }}>
        <Row title="Sign out" detail={account} chevron={false} onPress={() => setAsking(true)} testID={ids.settings.signOut} />
        <Row title="Download my data" detail={downloading ? 'Getting it ready' : 'Everything we keep about you, in one file'} chevron={false} onPress={() => !downloading && onDownload()} testID={ids.settings.download} />
        <Row title="Delete account" danger onPress={() => onOpen('delete')} testID={ids.settings.deleteAccount} />
      </View>
      <Confirm
        open={asking}
        title="Sign out?"
        body={"This phone won't ring until you sign back in."}
        confirm="Sign out"
        busy={busy}
        onConfirm={() => {
          setBusy(true);
          void onSignOut().finally(() => setBusy(false));
        }}
        onClose={() => setAsking(false)}
      />
    </Screen>
  );
};

type Pause = 'off' | 'day' | 'week' | 'indefinite';
export const PauseView = ({ me, now, busy, error, onChoose, onBack }: { me: UserDoc; now: Millis; busy: Pause | null; error?: string | null; onChoose: (p: Pause) => void; onBack: () => void }) => {
  const paused = isPaused(me, now);
  return (
    <Screen testID={ids.screen.pause} title="Take a break" onBack={onBack}>
      <Txt c="soft" style={{ marginBottom: space.xl }}>
        {!paused ? "No calls until it's over. Your friends aren't told." : me.pausedUntil === null ? "You're on a break until you say so." : `You're on a break until ${resumeTime(me.pausedUntil, me.timeZone, now)}.`}
      </Txt>
      {error ? <Txt c="dangerText" role="alert" style={{ marginBottom: space.l }}>{error}</Txt> : null}
      <View style={{ gap: space.m }}>
        {paused ? <Button label="End the break" busy={busy === 'off'} disabled={!!busy} onPress={() => onChoose('off')} testID={ids.pause.option('off')} /> : null}
        <Button kind="quiet" label={paused ? 'One day from now' : 'One day'} busy={busy === 'day'} disabled={!!busy} onPress={() => onChoose('day')} testID={ids.pause.option('day')} />
        <Button kind="quiet" label={paused ? 'One week from now' : 'One week'} busy={busy === 'week'} disabled={!!busy} onPress={() => onChoose('week')} testID={ids.pause.option('week')} />
        {paused && me.pausedUntil === null ? null : <Button kind="quiet" label="Until I turn it back on" busy={busy === 'indefinite'} disabled={!!busy} onPress={() => onChoose('indefinite')} testID={ids.pause.option('indefinite')} />}
      </View>
    </Screen>
  );
};

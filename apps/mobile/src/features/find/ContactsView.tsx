import { callingCode, readPhone } from '@app/shared';
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { ids } from '../../lib/testIds';
import { Avatar, Button, Field, InlineLoading, LinkButton, Rings, Row, Screen, space, Txt } from '../../ui';
import type { Match } from './match';

export type Step =
  | { kind: 'why' }
  | { kind: 'number' }
  | { kind: 'code'; number: string }
  | { kind: 'ready' }
  | { kind: 'looking' }
  | { kind: 'refused' }
  | { kind: 'done'; people: Match[]; limited: boolean };

export interface ContactsActions {
  next(): void;
  send(number: string): Promise<void>;
  confirm(number: string, code: string): Promise<void>;
  change(): void;
  look(): Promise<void>;
  ask(phone: string): Promise<void>;
  invite(): void;
  settings(): void;
  more(): void;
  back(): void;
}

const Point = ({ title, children }: { title: string; children: string }) => (
  <View style={{ marginBottom: space.xl }}>
    <Txt v="strong">{title}</Txt>
    <Txt c="soft" style={{ marginTop: space.xs }}>{children}</Txt>
  </View>
);

/** From "what is this" to a list of friends. Every step says what happens to the numbers. */
export const ContactsView = ({ step, region, on }: { step: Step; region: string | null; on: ContactsActions }) => {
  const [text, setText] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [asked, setAsked] = useState<string[]>([]);
  const run = async (what: string, task: () => Promise<void>) => {
    setBusy(what);
    setError(null);
    try {
      await task();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    setBusy(null);
  };
  const page = (title: string, children: ReactNode, footer?: ReactNode) => (
    <Screen testID={ids.screen.contacts} title={title} onBack={on.back} footer={footer}>{children}</Screen>
  );
  const problem = error ? <Txt c="dangerText" role="alert" style={{ marginTop: space.l }}>{error}</Txt> : null;

  switch (step.kind) {
    case 'why':
      return page(
        'Find friends in your contacts',
        <>
          <Point title="First, your own number">We text you a code to check it&apos;s yours. We keep only its last two digits, and a scrambled version that can&apos;t be read back.</Point>
          <Point title="Then, your contacts">Their numbers are compared once and not kept. Names never leave your phone, and nobody gets a message.</Point>
          <Point title="It works both ways">People who have your number can find you here too. You can turn that off in Settings.</Point>
        </>,
        <Button label="Continue" onPress={on.next} testID={ids.contacts.next} />,
      );
    case 'number': {
      const home = callingCode(region);
      const send = () => {
        const read = readPhone(text, region);
        if (!read) return setError(text.trim().startsWith('+') || home ? "That doesn't look like a phone number." : 'Start with + and your country code.');
        void run('send', () => on.send(read.number));
      };
      return page(
        "What's your number?",
        <>
          <Field label="Phone number" value={text} onChangeText={(t) => { setText(t); setError(null); }} error={error} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" onSubmitEditing={send} maxLength={24} testID={ids.contacts.number} />
          <Txt v="small" c="soft" style={{ marginTop: space.m }}>{home ? `We read this as a ${home} number. For another country, start with + and its code.` : 'Start with + and your country code.'}</Txt>
        </>,
        <Button label="Text me a code" busy={busy === 'send'} disabled={!text.trim()} onPress={send} testID={ids.contacts.next} />,
      );
    }
    case 'code':
      return page(
        'Enter the code',
        <>
          <Txt c="soft" style={{ marginBottom: space.l }}>We sent it to {step.number}. It can take a minute.</Txt>
          <Field label="Code" value={code} onChangeText={(t) => { setCode(t.replace(/\D/g, '')); setError(null); }} error={error} keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" maxLength={10} testID={ids.contacts.code} />
          <View style={{ marginTop: space.m }}>
            <LinkButton label="Send another code" disabled={!!busy} onPress={() => void run('again', () => on.send(step.number))} testID={ids.contacts.again} />
            <LinkButton label="Change the number" disabled={!!busy} onPress={() => { setCode(''); setError(null); on.change(); }} testID={ids.contacts.change} />
          </View>
        </>,
        <Button label="Check" busy={busy === 'confirm'} disabled={code.length < 4} onPress={() => void run('confirm', () => on.confirm(step.number, code))} testID={ids.contacts.next} />,
      );
    case 'ready':
      return page(
        'Look in your contacts?',
        <>
          <Txt c="soft">Your phone will ask you first. The numbers are compared once and not kept. Names never leave your phone, and nobody gets a message.</Txt>
          <View style={{ flexGrow: 1, justifyContent: 'center', minHeight: 250 }}><Rings mode="apart" size={140} /></View>
          {problem}
        </>,
        <Button label="Look now" busy={busy === 'look'} onPress={() => void run('look', on.look)} testID={ids.contacts.next} />,
      );
    case 'looking':
      return page('Looking', <InlineLoading />);
    case 'refused':
      return page(
        'Contacts are off',
        <Txt c="soft">That&apos;s fine. You can still add friends by username or with a link. To look in your contacts, turn them on for this app in your phone&apos;s settings.</Txt>,
        <View style={{ gap: space.m }}>
          <Button label="Open phone settings" onPress={on.settings} testID={ids.contacts.next} />
          <Button label="Send an invite link" kind="quiet" onPress={on.invite} testID={ids.contacts.invite} />
        </View>,
      );
    case 'done':
      return page(
        step.people.length ? 'Already here' : 'Nobody new yet',
        <>
          {step.people.length ? null : <Txt c="soft">None of your other contacts can be found here. Someone may have to join first, or add their number.</Txt>}
          {step.people.map((p, n) => (
            <Row
              key={p.phone}
              title={p.savedAs}
              detail={[p.displayName !== p.savedAs && p.displayName, p.username && `@${p.username}`].filter(Boolean).join(', ')}
              left={<Avatar uid={p.phone} name={p.displayName} photoURL={p.photoURL} tint={p.tint} size={44} />}
              right={asked.includes(p.phone) ? <Txt c="soft">Asked</Txt> : <LinkButton label={busy === p.phone ? 'Asking' : 'Ask'} disabled={!!busy} onPress={() => void run(p.phone, async () => { await on.ask(p.phone); setAsked((all) => [...all, p.phone]); })} testID={ids.contacts.add(n)} />}
            />
          ))}
          {problem}
          {step.limited ? <View style={{ marginTop: space.l }}><LinkButton label="Share more contacts" onPress={on.more} testID={ids.contacts.more} /></View> : null}
        </>,
        <Button label="Send an invite link" kind={step.people.length ? 'quiet' : 'main'} onPress={on.invite} testID={ids.contacts.invite} />,
      );
  }
};

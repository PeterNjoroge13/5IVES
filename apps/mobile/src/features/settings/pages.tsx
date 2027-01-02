import { brand, legal, legalIsDraft, legalUpdated, type Millis, type Rhythm } from '@app/shared';
import { useMemo, useState } from 'react';
import { Linking, View } from 'react-native';
import { zoneCity, zoneTime } from '../../lib/format';
import type { Look } from '../../lib/look';
import { ids } from '../../lib/testIds';
import { LOOKS, RHYTHMS } from './SettingsView';
import { Button, Choices, Confirm, Field, InlineError, InlineLoading, LinkButton, notify, Row, Screen, space, Txt } from '../../ui';

/** Used if the phone can't list every zone. */
const COMMON = [
  'America/New_York', 'America/Chicago', 'America/Denver', 'America/Phoenix', 'America/Los_Angeles', 'America/Anchorage', 'Pacific/Honolulu', 'America/Toronto', 'America/Vancouver', 'America/Mexico_City', 'America/Bogota', 'America/Lima', 'America/Sao_Paulo', 'America/Buenos_Aires',
  'Europe/London', 'Europe/Dublin', 'Europe/Lisbon', 'Europe/Paris', 'Europe/Berlin', 'Europe/Madrid', 'Europe/Rome', 'Europe/Stockholm', 'Europe/Athens', 'Europe/Istanbul', 'Europe/Moscow',
  'Africa/Lagos', 'Africa/Accra', 'Africa/Cairo', 'Africa/Johannesburg', 'Africa/Nairobi', 'Africa/Addis_Ababa',
  'Asia/Dubai', 'Asia/Karachi', 'Asia/Kolkata', 'Asia/Dhaka', 'Asia/Bangkok', 'Asia/Jakarta', 'Asia/Singapore', 'Asia/Manila', 'Asia/Hong_Kong', 'Asia/Shanghai', 'Asia/Seoul', 'Asia/Tokyo', 'Australia/Perth', 'Australia/Brisbane', 'Australia/Sydney', 'Pacific/Auckland',
];
const allZones = (): string[] => {
  const list = (Intl as { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf;
  try {
    return list ? list('timeZone') : COMMON;
  } catch {
    return COMMON;
  }
};

export const TimeZoneView = ({ current, device, now, busy, error, onChoose, onBack }: { current: string; device: string; now: Millis; busy?: boolean; error?: string | null; onChoose: (zone: string) => void; onBack: () => void }) => {
  const [search, setSearch] = useState('');
  const zones = useMemo(allZones, []);
  const wanted = search.trim().toLowerCase().replace(/\s+/g, '_');
  const found = (wanted ? zones.filter((z) => z.toLowerCase().includes(wanted)) : COMMON.filter((z) => z !== current)).slice(0, 40);
  return (
    <Screen testID={ids.screen.timeZone} title="Time zone" onBack={onBack}>
      <Txt c="soft" style={{ marginBottom: space.l }}>Your hours follow this. It&apos;s {zoneTime(current, now)} in {zoneCity(current)}.</Txt>
      {device !== current ? (
        <View style={{ marginBottom: space.xl }}>
          <Button label={`Use this phone's: ${zoneCity(device)}`} busy={busy} onPress={() => onChoose(device)} testID={ids.timeZone.device} />
        </View>
      ) : null}
      {error ? <Txt c="dangerText" role="alert" style={{ marginBottom: space.l }}>{error}</Txt> : null}
      <Field label="Find a city" value={search} onChangeText={setSearch} autoCorrect={false} placeholder="Nairobi" testID={ids.timeZone.search} />
      <View style={{ marginTop: space.m }}>
        {found.map((z) => <Row key={z} title={zoneCity(z)} detail={zoneTime(z, now)} chevron={false} onPress={() => !busy && onChoose(z)} testID={ids.timeZone.option(z)} />)}
        {found.length ? null : <Txt style={{ paddingVertical: space.l }}>No match. Try the nearest big city.</Txt>}
      </View>
    </Screen>
  );
};

export const BlockedView = ({ people, error, onRetry, onUnblock, onBack }: { people: { uid: string; displayName: string }[] | null; error?: string | null; onRetry: () => void; onUnblock: (uid: string) => Promise<void>; onBack: () => void }) => {
  const [busy, setBusy] = useState<string | null>(null);
  return (
    <Screen testID={ids.screen.blocked} title="Blocked people" onBack={onBack}>
      {error ? <InlineError message={error} onRetry={onRetry} /> : !people ? <InlineLoading /> : people.length === 0 ? <Txt c="soft">Nobody. If you block someone, you can undo it here.</Txt> : null}
      {people?.map((p) => (
        <Row key={p.uid} title={p.displayName} right={<LinkButton label="Unblock" disabled={busy === p.uid} onPress={() => { setBusy(p.uid); void onUnblock(p.uid).finally(() => setBusy(null)); }} testID={ids.blocked.unblock(p.uid)} />} />
      ))}
      {people?.length ? <Txt v="small" c="soft" style={{ marginTop: space.l }}>Unblocking doesn&apos;t make you friends again. One of you would need to send an invite.</Txt> : null}
    </Screen>
  );
};

export const DeleteAccountView = ({ onDelete, onBack }: { onDelete: () => Promise<void>; onBack: () => void }) => {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <Screen testID={ids.screen.deleteAccount} title="Delete your account" onBack={onBack} footer={<Button label="Delete my account" kind="danger" onPress={() => { setError(null); setAsking(true); }} testID={ids.deleteAccount.confirm} />}>
      <Txt>This removes your profile, your friends, your hours, your notes and your recaps.</Txt>
      <Txt style={{ marginTop: space.m }}>Friends keep their own call history, without your name on it.</Txt>
      <Txt c="soft" style={{ marginTop: space.m }}>If you only want some quiet, you can take a break in Settings.</Txt>
      <Confirm
        open={asking}
        title="Delete everything?"
        body="This can't be undone."
        confirm="Delete for good"
        cancel="Keep my account"
        danger
        busy={busy}
        error={error}
        onConfirm={() => {
          setBusy(true);
          onDelete().catch((e: unknown) => setError(e instanceof Error ? e.message : String(e))).finally(() => setBusy(false));
        }}
        onClose={() => setAsking(false)}
      />
    </Screen>
  );
};

export const RhythmView = ({ value, busy, error, onChoose, onBack }: { value: Rhythm; busy?: boolean; error?: string | null; onChoose: (r: Rhythm) => void; onBack: () => void }) => (
  <Screen testID={ids.screen.rhythm} title="How often?" onBack={onBack}>
    <Txt c="soft" style={{ marginBottom: space.m }}>Never more than once a day, and only in your hours. Your friends can&apos;t see this.</Txt>
    {error ? <Txt c="dangerText" role="alert" style={{ marginBottom: space.l }}>{error}</Txt> : null}
    <Choices<Rhythm>
      label="How often"
      value={value}
      disabled={busy}
      onChange={onChoose}
      testID={ids.rhythm.option}
      options={(['daily', 'some', 'weekly'] as const).map((id) => ({ id, title: RHYTHMS[id] }))}
    />
  </Screen>
);

export const LookView = ({ value, onChoose, onBack }: { value: Look; onChoose: (l: Look) => void; onBack: () => void }) => (
  <Screen testID={ids.screen.look} title="Light or dark" onBack={onBack}>
    <Choices<Look> label="Light or dark" value={value} onChange={onChoose} testID={ids.look.option} options={(['auto', 'light', 'dark'] as const).map((id) => ({ id, title: LOOKS[id] }))} />
  </Screen>
);

export const LegalView = ({ page, onBack }: { page: 'privacy' | 'terms' | 'support'; onBack: () => void }) => (
  <Screen testID={ids.screen[page]} title={legal[page].title} onBack={onBack}>
    {page === 'support' ? null : <Txt v="small" c="soft" style={{ marginBottom: space.l }}>{legalIsDraft ? `Draft. The final version will be here before ${brand.name} opens to the public.` : `Last changed ${legalUpdated}.`}</Txt>}
    {legal[page].parts.map(([heading, text]) => (
      <View key={heading} style={{ marginBottom: space.xl }}>
        <Txt v="heading">{heading}</Txt>
        <Txt style={{ marginTop: space.xs }}>{text}</Txt>
      </View>
    ))}
    {page === 'support' ? <Button label="Write to us" kind="quiet" onPress={() => void Linking.openURL(`mailto:${brand.supportEmail}`).catch(() => notify(`Write to ${brand.supportEmail}`))} testID={ids.help.write} /> : null}
  </Screen>
);

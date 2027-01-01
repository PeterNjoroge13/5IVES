import { AVAILABILITY_PRESETS, WEEKDAYS, type Availability, type TimeWindow, type Weekday } from '@app/shared';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { DAY_NAMES, sameHours, timeLabel } from '../../lib/format';
import { ids } from '../../lib/testIds';
import { Button, Choices, CloseIcon, Hairline, IconButton, PlusIcon, radius, Row, Screen, Sheet, space, StartHere, touch, Txt, useColors } from '../../ui';

type Preset = keyof typeof AVAILABILITY_PRESETS | 'custom';
const presetOf = (a: Availability): Preset =>
  (Object.keys(AVAILABILITY_PRESETS) as (keyof typeof AVAILABILITY_PRESETS)[]).find((k) => sameHours(AVAILABILITY_PRESETS[k], a)) ?? 'custom';

const HALF_HOURS = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`);
const MAX_WINDOWS = 3;

/** Used while signing up, and later from Settings. */
export const HoursView = ({ initial, setup, zone, onSave, onBack }: {
  initial: Availability;
  setup: boolean;
  zone: string;
  onSave: (a: Availability) => Promise<void>;
  onBack: () => void;
}) => {
  const [hours, setHours] = useState(initial);
  const [preset, setPreset] = useState<Preset>(presetOf(initial));
  const [picking, setPicking] = useState<{ day: Weekday; index: number; side: 'start' | 'end' } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const empty = WEEKDAYS.every((d) => hours[d].length === 0);

  const choose = (id: Preset) => {
    setPreset(id);
    if (id !== 'custom') setHours(AVAILABILITY_PRESETS[id]);
  };
  const setDay = (day: Weekday, windows: TimeWindow[]) => {
    setError(null);
    setHours({ ...hours, [day]: windows });
  };
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await onSave(hours);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    setBusy(false);
  };
  const current = picking ? hours[picking.day][picking.index] : undefined;
  return (
    <Screen
      testID={setup ? ids.screen.hoursSetup : ids.screen.hours}
      title="When can we call you?"
      onBack={onBack}
      footer={<Button label={setup ? 'Next' : 'Save'} busy={busy} disabled={empty} onPress={() => void save()} testID={ids.hours.save} />}
    >
      <Txt c="soft" style={{ marginBottom: space.m }}>We only ever call inside these hours. Times are for {zone}.</Txt>
      <Choices<Preset>
        label="Hours"
        value={preset}
        onChange={choose}
        testID={ids.hours.preset}
        options={[
          { id: 'evenings', title: 'Evenings', detail: 'Every day, 6 to 9 pm' },
          { id: 'lunch', title: 'Lunch', detail: 'Every day, noon to 2 pm' },
          { id: 'weekends', title: 'Weekends', detail: 'Saturday and Sunday, 10 am to 9 pm' },
          { id: 'offWork', title: 'Evenings and weekends', detail: '6 to 10 pm, and from 10 am on Saturday and Sunday' },
          { id: 'allDay', title: 'Most of the day', detail: 'Every day, 9 am to 10 pm' },
          { id: 'custom', title: 'My own times', detail: 'Pick the days and times yourself' },
        ]}
      />
      {preset === 'custom' ? (
        <View style={{ marginTop: space.l }}>
          {WEEKDAYS.map((day) => (
            <View key={day}>
              <View style={{ paddingVertical: space.s }}>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: space.m }}>
                  <Txt v="strong">{DAY_NAMES[day]}</Txt>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space.l }}>
                  {hours[day].length && WEEKDAYS.some((d) => !sameDay(hours[d], hours[day])) ? (
                    <DayAction label="Copy to all" says={`Use ${DAY_NAMES[day]}'s times every day`} onPress={() => setHours(Object.fromEntries(WEEKDAYS.map((d) => [d, hours[day]])) as Availability)} testID={ids.hours.copy(day)} />
                  ) : null}
                  {hours[day].length < MAX_WINDOWS ? (
                    <AddHours first={hours[day].length === 0} day={DAY_NAMES[day]} onPress={() => setDay(day, [...hours[day], nextWindow(hours[day])])} testID={ids.hours.addWindow(day)} />
                  ) : null}
                  </View>
                </View>
                <View>
                  {hours[day].map((w, i) => (
                    <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: space.s, marginBottom: space.s }}>
                      <TimeButton value={w.start} label={`${DAY_NAMES[day]} from ${timeLabel(w.start)}`} onPress={() => setPicking({ day, index: i, side: 'start' })} testID={ids.hours.start(day, i)} />
                      <Txt c="soft">to</Txt>
                      <TimeButton value={w.end} label={`${DAY_NAMES[day]} until ${timeLabel(w.end)}`} onPress={() => setPicking({ day, index: i, side: 'end' })} testID={ids.hours.end(day, i)} />
                      <IconButton label={`Remove ${DAY_NAMES[day]} ${timeLabel(w.start)} to ${timeLabel(w.end)}`} icon={CloseIcon} onPress={() => setDay(day, hours[day].filter((_, n) => n !== i))} testID={ids.hours.remove(day, i)} />
                    </View>
                  ))}
                </View>
              </View>
              <Hairline />
            </View>
          ))}
        </View>
      ) : null}
      {empty ? <Txt role="alert" style={{ marginTop: space.l }}>Pick at least one time.</Txt> : null}
      {error ? <Txt c="dangerText" role="alert" style={{ marginTop: space.l }}>{error}</Txt> : null}

      <Sheet open={!!picking} onClose={() => setPicking(null)} label={picking?.side === 'end' ? 'Until' : 'From'}>
        <Txt v="heading" style={{ marginBottom: space.s }}>{picking ? `${DAY_NAMES[picking.day]}, ${picking.side === 'start' ? 'from' : 'until'}` : ''}</Txt>
        {picking && current
          ? (picking.side === 'end' ? [...HALF_HOURS.slice(1), '24:00'] : HALF_HOURS)
              .filter((t) => t !== (picking.side === 'start' ? current.end : current.start))
              .map((t) => {
                const now = current[picking.side] === t;
                const row = (
                <Row
                  key={t}
                  title={timeLabel(t)}
                  detail={picking.side === 'end' && t !== '24:00' && t < current.start ? 'the next day' : null}
                  chevron={false}
                  right={now ? <Txt v="small" c="soft">Now</Txt> : null}
                  onPress={() => {
                    setDay(picking.day, hours[picking.day].map((w, i) => (i === picking.index ? { ...w, [picking.side]: t } : w)));
                    setPicking(null);
                  }}
                  testID={ids.hours.time(t)}
                />
                );
                return now ? <StartHere key={t}>{row}</StartHere> : row;
              })
          : null}
      </Sheet>
    </Screen>
  );
};

const sameDay = (a: TimeWindow[], b: TimeWindow[]) => JSON.stringify(a) === JSON.stringify(b);

/** Suggests hours that don't repeat the ones already there. */
const nextWindow = (have: TimeWindow[]): TimeWindow =>
  [{ start: '18:00', end: '21:00' }, { start: '12:00', end: '14:00' }, { start: '08:00', end: '09:00' }].find((w) => !have.some((h) => h.start === w.start)) ?? { start: '21:00', end: '22:00' };

const TimeButton = ({ value, label, onPress, testID }: { value: string; label: string; onPress: () => void; testID: string }) => {
  const c = useColors();
  return (
    <Pressable role="button" accessibilityLabel={label} onPress={onPress} testID={testID} style={({ pressed }) => ({ flex: 1, minHeight: touch, borderRadius: radius, borderWidth: 1.5, borderColor: c.edge, backgroundColor: pressed ? c.raised : 'transparent', justifyContent: 'center', alignItems: 'center', paddingHorizontal: space.xs })}>
      <Txt v="smallStrong">{timeLabel(value)}</Txt>
    </Pressable>
  );
};
const DayAction = ({ label, says, onPress, testID }: { label: string; says: string; onPress: () => void; testID: string }) => (
  <Pressable role="button" accessibilityLabel={says} onPress={onPress} testID={testID} style={({ pressed }) => ({ minHeight: touch, justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}>
    <Txt v="small" c="soft" style={{ textDecorationLine: 'underline' }}>{label}</Txt>
  </Pressable>
);
const AddHours = ({ first, day, onPress, testID }: { first: boolean; day: string; onPress: () => void; testID: string }) => {
  const c = useColors();
  return (
    <Pressable role="button" accessibilityLabel={`Add hours on ${day}`} onPress={onPress} testID={testID} style={({ pressed }) => ({ minHeight: touch, flexDirection: 'row', alignItems: 'center', gap: space.s, opacity: pressed ? 0.6 : 1 })}>
      <PlusIcon color={c.soft} size={18} />
      <Txt v="small" c="soft">{first ? 'Quiet. Add times' : 'Add more'}</Txt>
    </Pressable>
  );
};

import { talkedFor, type RecapDoc } from '@app/shared';
import { useRef, useState, type ComponentRef } from 'react';
import { View } from 'react-native';
import { monthName } from '../../lib/format';
import { ids } from '../../lib/testIds';
import { Avatar, Button, notify, Row, Screen, ShareIcon, space, ToggleRow, Txt, useColors } from '../../ui';
import { RecapCard } from './RecapCard';
import { shareRecap } from './share';

export const RecapView = ({ recap, others, photoOf, onOpen, onBack }: { recap: RecapDoc; others: RecapDoc[]; photoOf: (uid: string) => string | null; onOpen: (month: string) => void; onBack: () => void }) => {
  const c = useColors();
  const card = useRef<ComponentRef<typeof View>>(null);
  const [showNames, setShowNames] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const month = monthName(recap.month);
  const share = async () => {
    setBusy(true);
    setError(null);
    try {
      const said = await shareRecap(card, recap, showNames);
      if (said) notify(said);
    } catch {
      setError("The picture couldn't be shared. Try again.");
    }
    setBusy(false);
  };
  return (
    <Screen testID={ids.screen.recap} title={`Your ${month}`} onBack={onBack}>
      <View style={{ borderWidth: 1, borderColor: c.line }}>
        <RecapCard ref={card} recap={recap} showNames={showNames} />
      </View>
      <View style={{ marginTop: space.s }}>
        <ToggleRow title="Show names in the picture" detail="Off, so your friends stay private." value={showNames} onChange={setShowNames} testID={ids.recap.names} />
      </View>
      <View style={{ marginTop: space.l }}>
        <Button label="Share picture" icon={ShareIcon} busy={busy} onPress={() => void share()} testID={ids.recap.share} />
        {error ? <Txt c="dangerText" role="alert" style={{ marginTop: space.m }}>{error}</Txt> : null}
      </View>
      <Txt v="heading" style={{ marginTop: space.huge, marginBottom: space.s }}>Who you talked to</Txt>
      {recap.people.map((p, i) => (
        <Row key={`${p.uid}-${i}`} title={p.displayName} detail={`${p.calls} ${p.calls === 1 ? 'call' : 'calls'}, ${talkedFor(p.seconds)}`} left={<Avatar uid={p.uid} name={p.displayName} photoURL={photoOf(p.uid)} size={44} />} />
      ))}
      {others.length ? (
        <View style={{ marginTop: space.xxl }}>
          <Txt v="heading" style={{ marginBottom: space.s }}>Other months</Txt>
          {others.map((r) => <Row key={r.month} title={`${monthName(r.month)} ${r.month.slice(0, 4)}`} detail={`${r.totalCalls} ${r.totalCalls === 1 ? 'call' : 'calls'}`} onPress={() => onOpen(r.month)} />)}
        </View>
      ) : null}
    </Screen>
  );
};

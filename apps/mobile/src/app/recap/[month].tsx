import { router, useLocalSearchParams } from 'expo-router';
import { RecapView } from '../../features/recap/RecapView';
import { useData } from '../../lib/data';
import { goBack } from '../../lib/nav';
import { Screen, Txt } from '../../ui';
import { ids } from '../../lib/testIds';

export default function Recap() {
  const { month } = useLocalSearchParams<{ month: string }>();
  const { recaps, person } = useData();
  const back = () => goBack('/home');
  const recap = recaps.find((r) => r.month === month);
  if (!recap) return <Screen testID={ids.screen.notFound} title="Nothing here yet" onBack={back}><Txt c="soft">Recaps arrive on the first of the month, when there&apos;s something to look back on.</Txt></Screen>;
  return <RecapView key={month} recap={recap} others={recaps.filter((r) => r.month !== month)} photoOf={(uid) => person(uid).photoURL} onOpen={(m) => router.replace(`/recap/${m}`)} onBack={back} />;
}

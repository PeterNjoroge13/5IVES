import { router } from 'expo-router';
import { contactsOn } from '../../features/find/contacts';
import { FindableView } from '../../features/find/FindableView';
import { call } from '../../lib/api';
import { useData } from '../../lib/data';
import { goBack } from '../../lib/nav';

export default function Find() {
  const { me } = useData();
  if (!me) return null;
  return (
    <FindableView
      me={me}
      contacts={contactsOn}
      onToggle={async (change) => void (await call('setFindable', change))}
      onPhone={() => router.push('/contacts?number=new')}
      onRemove={async () => void (await call('removePhone', {}))}
      onBack={() => goBack('/settings')}
    />
  );
}

import { FeedSettingsView } from '../../features/feed/FeedSettingsView';
import { call } from '../../lib/api';
import { useData } from '../../lib/data';
import { goBack } from '../../lib/nav';

export default function FeedSettings() {
  const { me } = useData();
  if (!me) return null;
  return <FeedSettingsView on={me.inFeed !== false} onToggle={async (on) => void (await call('setInFeed', { on }))} onBack={() => goBack('/settings')} />;
}

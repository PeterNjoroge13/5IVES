import { router } from 'expo-router';
import { getDraft, setDraft } from '../../features/setup/draft';
import { pickPhoto } from '../../features/setup/photo';
import { ProfileView } from '../../features/setup/ProfileView';
import { call } from '../../lib/api';
import { signOut, useAuth } from '../../lib/auth';

export default function You() {
  const { uid, suggestedName } = useAuth();
  return (
    <ProfileView
      setup
      uid={uid ?? ''}
      initial={getDraft() ?? { name: suggestedName, photoURL: null, username: '' }}
      pickPhoto={pickPhoto}
      checkUsername={(username) => call('checkUsername', { username })}
      onSave={(draft) => {
        setDraft(draft);
        router.push('/setup/hours');
      }}
      onBack={() => {
        setDraft(null);
        void signOut();
      }}
    />
  );
}

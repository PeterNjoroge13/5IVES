import { pickPhoto } from '../../features/setup/photo';
import { ProfileView } from '../../features/setup/ProfileView';
import { call } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useData } from '../../lib/data';
import { goBack } from '../../lib/nav';
import { notify } from '../../ui';

export default function Profile() {
  const { uid } = useAuth();
  const { me } = useData();
  if (!uid || !me) return null;
  const back = () => goBack('/settings');
  return (
    <ProfileView
      setup={false}
      uid={uid}
      initial={{ name: me.displayName, photoURL: me.photoURL, username: me.username ?? '', tint: me.tint ?? null }}
      pickPhoto={pickPhoto}
      checkUsername={(username) => call('checkUsername', { username })}
      onSave={async (d) => {
        if (d.username !== me.username) await call('setUsername', { username: d.username });
        await call('updateProfile', { displayName: d.name, tint: d.tint ?? null, ...(d.photoURL !== me.photoURL && { photoURL: d.photoURL }) });
        notify('Saved.');
        back();
      }}
      onBack={back}
    />
  );
}

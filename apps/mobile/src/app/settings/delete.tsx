import { signOut as endSession } from 'firebase/auth';
import { DeleteAccountView } from '../../features/settings/pages';
import { unlinkApple } from '../../features/settings/unlinkApple';
import { call } from '../../lib/api';
import { auth } from '../../lib/firebase';
import { goBack } from '../../lib/nav';

export default function DeleteAccount() {
  return (
    <DeleteAccountView
      onBack={() => goBack('/settings')}
      onDelete={async () => {
        if (!(await unlinkApple())) throw new Error('Nothing was deleted. Confirm with Apple to finish.');
        await call('deleteAccount', { confirm: true });
        await endSession(auth);
      }}
    />
  );
}

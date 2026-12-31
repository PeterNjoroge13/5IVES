import { InviteFriends } from '../features/invite/InviteFriends';
import { goBack } from '../lib/nav';

export default function Invite() {
  return <InviteFriends setup={false} onDone={() => goBack('/home')} />;
}

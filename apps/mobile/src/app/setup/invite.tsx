import { router } from 'expo-router';
import { InviteFriends } from '../../features/invite/InviteFriends';
import { setFinishingSetup } from '../../lib/flow';

export default function SetupInvite() {
  return <InviteFriends setup onDone={() => void setFinishingSetup(false).then(() => router.replace('/home'))} />;
}

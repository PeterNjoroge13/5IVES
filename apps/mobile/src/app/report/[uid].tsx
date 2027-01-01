import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { MissingFriend } from '../../features/friends/MissingFriend';
import { ReportView } from '../../features/friends/ReportView';
import { call } from '../../lib/api';
import { useData } from '../../lib/data';
import { firstName } from '../../lib/format';
import { goBack } from '../../lib/nav';
import { notify } from '../../ui';

export default function Report() {
  const { uid } = useLocalSearchParams<{ uid: string }>();
  const { friends, requests } = useData();
  // Kept, because blocking from here removes them from the list.
  const [friend] = useState(() => [...friends, ...requests].find((f) => f.uid === uid));
  const name = friend?.name;
  if (!name) return <MissingFriend />;
  return (
    <ReportView
      name={name}
      onBack={() => goBack(friend?.friendship.status === 'accepted' ? `/friend/${uid}` : '/friends')}
      onSend={async (reason, details) => {
        await call('reportUser', { friendUid: uid, reason, details });
      }}
      onBlock={async () => {
        await call('blockUser', { friendUid: uid });
        notify(`${firstName(name)} is blocked.`);
        router.replace('/friends');
      }}
    />
  );
}

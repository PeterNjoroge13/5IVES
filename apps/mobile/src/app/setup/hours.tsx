import { AVAILABILITY_PRESETS } from '@app/shared';
import { Redirect } from 'expo-router';
import { getDraft } from '../../features/setup/draft';
import { HoursView } from '../../features/setup/HoursView';
import { call } from '../../lib/api';
import { setFinishingSetup } from '../../lib/flow';
import { zoneCity } from '../../lib/format';
import { goBack } from '../../lib/nav';
import { deviceZone } from '../../lib/zone';

export default function SetupHours() {
  const draft = getDraft();
  if (!draft) return <Redirect href="/setup/you" />;
  const timeZone = deviceZone();
  return (
    <HoursView
      setup
      zone={zoneCity(timeZone)}
      initial={AVAILABILITY_PRESETS.evenings}
      onBack={() => goBack('/setup/you')}
      onSave={async (availability) => {
        // Set first: the router moves on as soon as the account is ready.
        await setFinishingSetup(true);
        await call('completeOnboarding', { displayName: draft.name, photoURL: draft.photoURL, timeZone, availability, isAdultConfirmed: true, ...(draft.username && { username: draft.username }) });
      }}
    />
  );
}

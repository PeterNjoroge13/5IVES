import { HoursView } from '../../features/setup/HoursView';
import { call } from '../../lib/api';
import { useData } from '../../lib/data';
import { zoneCity } from '../../lib/format';
import { goBack } from '../../lib/nav';
import { notify } from '../../ui';

export default function Hours() {
  const { me } = useData();
  if (!me) return null;
  const back = () => goBack('/settings');
  return (
    <HoursView
      setup={false}
      zone={zoneCity(me.timeZone)}
      initial={me.availability}
      onSave={async (availability) => {
        await call('updateAvailability', { availability });
        notify('Saved.');
        back();
      }}
      onBack={back}
    />
  );
}

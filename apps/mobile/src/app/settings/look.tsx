import { LookView } from '../../features/settings/pages';
import { setLook, useLook } from '../../lib/look';
import { goBack } from '../../lib/nav';

export default function LookPage() {
  return <LookView value={useLook()} onChoose={setLook} onBack={() => goBack('/settings')} />;
}

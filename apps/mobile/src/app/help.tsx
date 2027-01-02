import { LegalView } from '../features/settings/pages';
import { goBack } from '../lib/nav';

export default function Help() {
  return <LegalView page="support" onBack={() => goBack('/')} />;
}

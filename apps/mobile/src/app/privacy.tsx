import { LegalView } from '../features/settings/pages';
import { goBack } from '../lib/nav';

export default function Privacy() {
  return <LegalView page="privacy" onBack={() => goBack('/')} />;
}

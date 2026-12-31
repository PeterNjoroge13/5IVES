import { LegalView } from '../features/settings/pages';
import { goBack } from '../lib/nav';

export default function Terms() {
  return <LegalView page="terms" onBack={() => goBack('/')} />;
}

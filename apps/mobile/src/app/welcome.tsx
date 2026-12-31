import { router } from 'expo-router';
import { WelcomeView } from '../features/setup/WelcomeView';

export default function Welcome() {
  return <WelcomeView onStart={() => router.push('/sign-in')} />;
}

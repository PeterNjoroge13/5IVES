import { router, useLocalSearchParams } from 'expo-router';
import { GALLERY } from '../../features/dev/gallery';
import { goBack } from '../../lib/nav';
import { ids } from '../../lib/testIds';
import { Row, Screen } from '../../ui';

export default function Gallery() {
  const { show } = useLocalSearchParams<{ show?: string }>();
  const render = show ? GALLERY[show] : undefined;
  if (render) return render();
  return (
    <Screen testID={ids.screen.gallery} title="Every screen" onBack={() => goBack('/')}>
      {Object.keys(GALLERY).map((name) => <Row key={name} title={name} onPress={() => router.push(`/dev/gallery?show=${name}`)} />)}
    </Screen>
  );
}

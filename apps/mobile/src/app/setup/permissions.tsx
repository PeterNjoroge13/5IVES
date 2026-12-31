import { router } from 'expo-router';
import { Linking } from 'react-native';
import { askPermissions } from '../../features/setup/permissions';
import { PermissionsView } from '../../features/setup/PermissionsView';

export default function Permissions() {
  return <PermissionsView ask={askPermissions} onNext={() => router.replace('/setup/invite')} onOpenSettings={() => void Linking.openSettings()} />;
}

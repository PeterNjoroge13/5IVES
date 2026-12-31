import { addNetworkStateListener, getNetworkStateAsync } from 'expo-network';
import { useEffect, useState } from 'react';

/** False only when the device itself says it has no connection. */
export const useOnline = (): boolean => {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    let live = true;
    const apply = (s: { isConnected?: boolean }) => live && setOnline(s.isConnected !== false);
    getNetworkStateAsync().then(apply, () => undefined);
    const sub = addNetworkStateListener(apply);
    return () => {
      live = false;
      sub.remove();
    };
  }, []);
  return online;
};

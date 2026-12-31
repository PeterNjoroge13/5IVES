import { useEffect, useState } from 'react';
import { serverClock } from './clock';

/** The server's time, refreshed on a beat. Pass null to stop. */
export const useNow = (everyMs: number | null): number => {
  const [now, setNow] = useState(() => serverClock.now());
  useEffect(() => {
    if (everyMs === null) return;
    const beat = () => setNow(serverClock.now());
    beat();
    const timer = setInterval(beat, everyMs);
    return () => clearInterval(timer);
  }, [everyMs]);
  return now;
};

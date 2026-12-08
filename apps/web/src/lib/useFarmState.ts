import { useEffect, useState } from 'react';
import { loadFarmState } from './farmState';
import { retainFarmStateRealtime } from './farmStateRealtime';

export function useFarmState() {
  const [farm, setFarm] = useState(loadFarmState);

  useEffect(() => {
    const refresh = () => setFarm(loadFarmState());
    window.addEventListener('agrismart:farm-state', refresh);
    window.addEventListener('storage', refresh);
    const releaseRealtime = retainFarmStateRealtime();

    return () => {
      window.removeEventListener('agrismart:farm-state', refresh);
      window.removeEventListener('storage', refresh);
      releaseRealtime();
    };
  }, []);

  return farm;
}

import { useEffect, useState } from 'react';

/**
 * Hook ringan untuk memperbarui timestamp `now` secara berkala
 * agar label waktu relatif (misalnya "Just now", "10m ago") tetap mutakhir.
 */
export function useNowTick(intervalMs = 30_000): number {
  const [now, setNow] = useState<number>(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(Date.now());
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [intervalMs]);

  return now;
}

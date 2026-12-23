import { useEffect, useState } from 'react';
import { wallpapers } from '../../data/wallpapers';
import { MOBILE_BREAKPOINT } from '../../os/apps';
import { WallpaperId } from '../../types/os';

/** The current time, re-rendered exactly when the minute turns over. */
export function useMinuteClock(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timer = 0;
    const tick = () => {
      const date = new Date();
      setNow(date);
      timer = window.setTimeout(tick, 60_000 - (date.getSeconds() * 1000 + date.getMilliseconds()) + 20);
    };
    tick();
    // A backgrounded tab throttles timers, so catch up the moment it is seen again.
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      window.clearTimeout(timer);
      tick();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);
  return now;
}

export interface BatteryInfo {
  /** 0–1 */
  level: number;
  charging: boolean;
}

interface BatteryManagerLike extends EventTarget {
  level: number;
  charging: boolean;
}

/** The visitor's real battery where the browser exposes it; a full, plugged-in MacBook otherwise. */
export function useBattery(): BatteryInfo {
  const [info, setInfo] = useState<BatteryInfo>({ level: 1, charging: true });
  useEffect(() => {
    const nav = navigator as Navigator & { getBattery?: () => Promise<BatteryManagerLike> };
    if (!nav.getBattery) return;
    let manager: BatteryManagerLike | null = null;
    let cancelled = false;
    const read = () => {
      if (manager) setInfo({ level: manager.level, charging: manager.charging });
    };
    nav.getBattery().then(
      (m) => {
        if (cancelled) return;
        manager = m;
        read();
        m.addEventListener('levelchange', read);
        m.addEventListener('chargingchange', read);
      },
      () => undefined,
    );
    return () => {
      cancelled = true;
      manager?.removeEventListener('levelchange', read);
      manager?.removeEventListener('chargingchange', read);
    };
  }, []);
  return info;
}

const brightTopCache = new Map<string, boolean>();

/**
 * True when the strip of wallpaper under the menu bar is bright. macOS picks
 * the bar's text colour from the wallpaper, not from the appearance: a light
 * appearance over a dark picture still gets white menu titles.
 */
export function useWallpaperTopIsBright(id: WallpaperId): boolean {
  const image = wallpapers.find((w) => w.id === id)?.image;
  const [bright, setBright] = useState(() => (image ? (brightTopCache.get(image) ?? false) : false));

  useEffect(() => {
    // Live wallpapers are drawn on a near-black canvas.
    if (!image) {
      setBright(false);
      return;
    }
    const cached = brightTopCache.get(image);
    if (cached !== undefined) {
      setBright(cached);
      return;
    }
    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      let result = false;
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 32;
        canvas.height = 20;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (ctx) {
          ctx.drawImage(img, 0, 0, 32, 20);
          const { data } = ctx.getImageData(0, 0, 32, 2);
          let sum = 0;
          for (let i = 0; i < data.length; i += 4) {
            sum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
          }
          result = sum / (data.length / 4) / 255 > 0.6;
        }
      } catch {
        /* a tainted canvas: keep the safe default, white text with a shadow */
      }
      brightTopCache.set(image, result);
      if (!cancelled) setBright(result);
    };
    img.src = image;
    return () => {
      cancelled = true;
    };
  }, [image]);

  return bright;
}

/** True at phone width, where the bar shows only the Apple menu, the app name, Spotlight, Control Center and the time. */
export function useIsPhone(): boolean {
  const [phone, setPhone] = useState(() => window.innerWidth <= MOBILE_BREAKPOINT);
  useEffect(() => {
    const query = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT}px)`);
    const onChange = () => setPhone(query.matches);
    onChange();
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);
  return phone;
}

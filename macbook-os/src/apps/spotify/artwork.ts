import { useEffect } from 'react';
import { createStore } from '../../os/createStore';

/**
 * Cover art and the colour washes derived from it.
 *
 * Artwork is looked up through Spotify's public oEmbed endpoint (the same
 * service that powers the embeds), keyed "track:<id>" or "playlist:<id>".
 * Offline, nothing resolves and every surface falls back to its placeholder.
 */
interface ArtState {
  /** key → image URL. An empty string means the lookup failed. */
  art: Record<string, string>;
  /** image URL → "r, g, b". */
  tint: Record<string, string>;
}

const store = createStore<ArtState>({ art: {}, tint: {} });
const pending = new Set<string>();

function lookup(key: string) {
  if (pending.has(key) || key in store.get().art) return;
  pending.add(key);
  const [kind, id] = key.split(':');
  const resolve = (url: string) => store.set((s) => ({ art: { ...s.art, [key]: url } }));
  fetch(`https://open.spotify.com/oembed?url=${encodeURIComponent(`https://open.spotify.com/${kind}/${id}`)}`)
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
    .then((data: { thumbnail_url?: string }) => resolve(data.thumbnail_url ?? ''))
    .catch(() => resolve(''));
}

/** The artwork URL for a track or playlist, or undefined until (and unless) it resolves. */
export function useArtwork(kind: 'track' | 'playlist', id: string | undefined): string | undefined {
  const key = id ? `${kind}:${id}` : '';
  const url = store.use((s) => (key ? s.art[key] : undefined));
  useEffect(() => {
    if (key) lookup(key);
  }, [key]);
  return url || undefined;
}

export const artworkOf = (kind: 'track' | 'playlist', id: string): string | undefined =>
  store.get().art[`${kind}:${id}`] || undefined;

/** Average an image down to one colour, then pull it into the range Spotify uses behind white text. */
function sample(url: string) {
  if (pending.has(url) || url in store.get().tint) return;
  pending.add(url);
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    try {
      const size = 24;
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = size;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, size, size);
      const { data } = ctx.getImageData(0, 0, size, size);
      let r = 0;
      let g = 0;
      let b = 0;
      let weight = 0;
      for (let i = 0; i < data.length; i += 4) {
        // Saturated pixels count for more, so a colourful cover does not average to mud.
        const max = Math.max(data[i], data[i + 1], data[i + 2]);
        const min = Math.min(data[i], data[i + 1], data[i + 2]);
        const w = 1 + ((max - min) / 255) * 4;
        r += data[i] * w;
        g += data[i + 1] * w;
        b += data[i + 2] * w;
        weight += w;
      }
      r /= weight;
      g /= weight;
      b /= weight;
      const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const target = Math.max(62, Math.min(118, luma));
      const k = target / Math.max(1, luma);
      const tint = [r, g, b].map((c) => Math.round(Math.min(255, c * k))).join(', ');
      store.set((s) => ({ tint: { ...s.tint, [url]: tint } }));
    } catch {
      /* a tainted canvas: keep the fallback tint */
    }
  };
  img.src = url;
}

/** The wash colour ("r, g, b") sampled from an image, or the fallback until it is ready. */
export function useTint(url: string | undefined, fallback: string): string {
  const tint = store.use((s) => (url ? s.tint[url] : undefined));
  useEffect(() => {
    if (url) sample(url);
  }, [url]);
  return tint ?? fallback;
}

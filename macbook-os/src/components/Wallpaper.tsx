import '../styles/wallpaper.css';
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { WallpaperOption, wallpapers } from '../data/wallpapers';
import { useOS } from '../os/store';
import { WallpaperId } from '../types/os';
import { LiveMode, runLiveWallpaper } from './desktop/liveWallpaper';

interface WallpaperProps {
  blurred?: boolean;
}

interface Layer {
  key: number;
  id: WallpaperId;
  /** The layer that was on screen when the wallpaper mounted: it never fades in. */
  instant: boolean;
}

/** Safety net for the cross-fade: if `animationend` never arrives, the old layer still goes. */
const CROSSFADE_TIMEOUT_MS = 1100;
/**
 * The most layers ever mounted: the opaque one at the bottom and the fades still running above it.
 * Only a visitor clicking through wallpapers several times a second reaches it.
 */
const MAX_LAYERS = 4;

const findWallpaper = (id: WallpaperId): WallpaperOption => wallpapers.find((w) => w.id === id) ?? wallpapers[0];

const LiveCanvas: React.FC<{ mode: LiveMode; lowRes: boolean }> = ({ mode, lowRes }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    return runLiveWallpaper(ref.current, mode, lowRes);
  }, [mode, lowRes]);
  return <canvas ref={ref} className="wp-canvas" />;
};

interface LayerProps {
  layer: Layer;
  lowRes: boolean;
  /** The layer is fully opaque: everything underneath can be dropped. */
  onCovered: (key: number) => void;
}

const WallpaperLayer: React.FC<LayerProps> = ({ layer, lowRes, onCovered }) => {
  const option = findWallpaper(layer.id);
  const isImage = option.kind === 'image' && !!option.image;
  // A picture only starts fading in once it has pixels; a canvas paints its first frame on mount.
  const [ready, setReady] = useState(!isImage);
  // The picture was not in memory when the layer mounted (a cold first load): ease it in when it arrives.
  const [late, setLate] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);
  const markReady = useCallback(() => setReady(true), []);

  useLayoutEffect(() => {
    const img = imgRef.current;
    if (!img) return;
    if (img.complete) setReady(true);
    else setLate(true);
  }, []);

  useEffect(() => {
    if (layer.instant || !ready) return;
    const timer = window.setTimeout(() => onCovered(layer.key), CROSSFADE_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, [layer.instant, layer.key, ready, onCovered]);

  return (
    <div
      className={`wp-layer ${layer.instant ? (!late ? 'is-instant' : ready ? 'is-instant is-late' : '') : ready ? 'is-in' : ''}`}
      onAnimationEnd={(e) => {
        if (e.target === e.currentTarget) onCovered(layer.key);
      }}
    >
      {isImage ? (
        <img
          ref={imgRef}
          src={option.image}
          alt=""
          className="wp-img"
          draggable={false}
          decoding="async"
          onLoad={markReady}
          onError={markReady}
        />
      ) : (
        <LiveCanvas mode={option.id === 'cipher-rain' ? 'cipher-rain' : 'protocol-mesh'} lowRes={lowRes} />
      )}
    </div>
  );
};

/**
 * The desktop picture. Changing it cross-fades: the new wallpaper fades in over
 * whatever is on screen, and a layer is removed only once a layer above it is
 * completely opaque. The bottom layer is therefore always opaque, so there is
 * never a frame of black, however quickly the wallpaper is changed.
 */
export const Wallpaper: React.FC<WallpaperProps> = ({ blurred = false }) => {
  const wallpaper = useOS((s) => s.wallpaper);
  const nextKey = useRef(1);
  const [layers, setLayers] = useState<Layer[]>(() => [{ key: 0, id: wallpaper, instant: true }]);

  useEffect(() => {
    setLayers((current) => {
      if (current[current.length - 1].id === wallpaper) return current;
      const next = [...current, { key: nextKey.current++, id: wallpaper, instant: false }];
      // Over the cap, the oldest unfinished fade goes: it is the one most hidden by the fades above it.
      // Never the bottom layer, which is the only one known to be opaque.
      while (next.length > MAX_LAYERS) next.splice(1, 1);
      return next;
    });
  }, [wallpaper]);

  const dropBelow = useCallback((key: number) => {
    setLayers((current) => (current[0].key < key && current.some((l) => l.key === key) ? current.filter((l) => l.key >= key) : current));
  }, []);

  return (
    <div className={`os-wallpaper ${blurred ? 'is-blurred' : ''}`} aria-hidden="true">
      <div className="wp-stack">
        {layers.map((layer) => (
          <WallpaperLayer key={layer.key} layer={layer} lowRes={blurred} onCovered={dropBelow} />
        ))}
      </div>
      <div className="wp-vignette" />
    </div>
  );
};

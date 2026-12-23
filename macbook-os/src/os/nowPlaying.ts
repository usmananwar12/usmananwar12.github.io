import { createStore } from './createStore';

export interface NowPlayingTrack {
  title: string;
  artist: string;
  /** Artwork image URL, if there is one. */
  artwork?: string;
  /** A CSS colour or gradient to stand in for artwork. */
  tint?: string;
}

export interface NowPlayingState {
  /** null when nothing has been played yet. */
  track: NowPlayingTrack | null;
  isPlaying: boolean;
}

/**
 * What the Mac is playing. The music app publishes here; Control Center and
 * anything else that shows "Now Playing" subscribes.
 *
 *   publish:   nowPlaying.set({ track, isPlaying: true })
 *   subscribe: const track = nowPlaying.use((s) => s.track)
 */
export const nowPlaying = createStore<NowPlayingState>({ track: null, isPlaying: false });

/**
 * Transport controls. The music app assigns these while it is running and
 * clears them (sets undefined) when it quits; other surfaces call them.
 */
export const nowPlayingControls: {
  toggle?: () => void;
  next?: () => void;
  previous?: () => void;
} = {};

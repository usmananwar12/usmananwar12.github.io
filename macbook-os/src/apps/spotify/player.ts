import { createStore } from '../../os/createStore';
import { COLLECTIONS, CollectionId, Track } from './catalog';

/**
 * Playback for the Spotify app.
 *
 * Sound comes from Spotify's own embedded player: one iframe (rendered in the
 * Now Playing view) that this module drives with the embed's postMessage
 * protocol, the same messages Spotify's iFrame API sends. Signed-out visitors
 * hear Spotify's 30 second preview, so while the embed is the one playing, the
 * transport shows the preview's length and position.
 *
 * When the embed cannot be reached (offline), the transport still runs on a
 * local clock against the full track length, so the app stays explorable.
 */
export type RepeatMode = 'off' | 'all' | 'one';

export interface PlayerState {
  /** Where the queue came from; null for an ad-hoc list such as search results or an artist. */
  contextId: CollectionId | null;
  contextName: string;
  queue: Track[];
  /** Index into `queue`, or -1 when nothing has been played yet. */
  index: number;
  isPlaying: boolean;
  /** Length in seconds of what the transport is showing. */
  duration: number;
  shuffle: boolean;
  repeat: RepeatMode;
  /** The embed: still loading, ready for commands, or unreachable. */
  engine: 'idle' | 'loading' | 'ready' | 'offline';
  /** True while the position on screen is the embed's real playback. */
  live: boolean;
  /** The browser refused to start audio without a click inside the embed. */
  needsGesture: boolean;
  /** Bumped whenever the position jumps, so progress bars re-read it. */
  seekSeq: number;
}

const initial: PlayerState = {
  contextId: null,
  contextName: '',
  queue: [],
  index: -1,
  isPlaying: false,
  duration: 0,
  shuffle: false,
  repeat: 'off',
  engine: 'idle',
  live: false,
  needsGesture: false,
  seekSeq: 0,
};

const store = createStore<PlayerState>(initial);

/** The playhead is `anchor.position` plus the time elapsed since `anchor.at`, while playing. */
const anchor = { position: 0, at: 0 };
/** While the embed is loading a track we asked it to play, the clock waits for it. */
let buffering = false;
let frame: HTMLIFrameElement | null = null;
let readyTimer = 0;
let gestureTimer = 0;
let ticker = 0;
/** Set when we pause the embed ourselves, so its "paused" echo is not read as the track ending. */
let pauseRequested = false;
/** True once the embed has reported real playback since we last asked it to play. */
let confirmed = false;
/**
 * A position chosen while paused. The embed ignores a seek unless it is playing, so the
 * seek is sent the moment playback resumes.
 */
let pendingSeek: number | null = null;

const READY_TIMEOUT_MS = 5000;
const GESTURE_TIMEOUT_MS = 3000;
const EMBED_ORIGIN = 'https://open.spotify.com';

const now = () => performance.now();

export function getPosition(): number {
  const { isPlaying, duration } = store.get();
  const elapsed = isPlaying && !buffering ? (now() - anchor.at) / 1000 : 0;
  return Math.max(0, Math.min(duration || Infinity, anchor.position + elapsed));
}

function setAnchor(position: number) {
  anchor.position = position;
  anchor.at = now();
}

export const currentTrack = (s: PlayerState = store.get()): Track | null => s.queue[s.index] ?? null;

function send(command: string, extra?: Record<string, unknown>) {
  frame?.contentWindow?.postMessage({ command, ...extra }, EMBED_ORIGIN);
}

/** Move the embed's playhead. It only seeks to whole seconds from 1 up; the start is a `play`. */
function sendSeek(seconds: number) {
  if (seconds < 1) send('play');
  else send('seek', { timestamp: Math.floor(seconds) });
}

function stopTicker() {
  window.clearInterval(ticker);
  ticker = 0;
}

/** On the local clock nothing tells us a track ended, so look four times a second. */
function startTicker() {
  if (ticker) return;
  ticker = window.setInterval(() => {
    const s = store.get();
    if (!s.isPlaying) return stopTicker();
    if (s.duration <= 0 || buffering) return;
    // A live preview normally announces its own end; the margin covers an embed that goes quiet instead.
    const overdue = (now() - anchor.at) / 1000 + anchor.position - s.duration;
    if (overdue >= (s.live ? 1.5 : 0)) advance(true);
  }, 250);
}

function load(index: number, queue: Track[] = store.get().queue) {
  const track = queue[index];
  if (!track) return;
  const { engine } = store.get();
  const same = currentTrack()?.id === track.id;
  window.clearTimeout(gestureTimer);
  pauseRequested = false;
  confirmed = false;
  pendingSeek = null;
  setAnchor(0);
  // The embed reloads for a new track; until it answers, hold the playhead at zero.
  const reachable = engine !== 'offline' && navigator.onLine !== false;
  buffering = reachable;
  store.set((s) => ({
    queue,
    index,
    isPlaying: true,
    duration: track.seconds,
    live: false,
    needsGesture: false,
    engine: !reachable ? 'offline' : same && engine === 'ready' ? 'ready' : 'loading',
    seekSeq: s.seekSeq + 1,
  }));
  if (same && engine === 'ready') {
    send('play');
    armGestureTimer();
  } else if (reachable) {
    armReadyTimer();
  }
  startTicker();
}

/** If the embed never reports ready (offline, blocked), fall back to the local clock. */
function armReadyTimer() {
  window.clearTimeout(readyTimer);
  readyTimer = window.setTimeout(() => {
    if (store.get().engine !== 'loading') return;
    buffering = false;
    setAnchor(0);
    store.set((s) => ({ engine: 'offline', seekSeq: s.seekSeq + 1 }));
  }, READY_TIMEOUT_MS);
}

/** The embed is up but stayed silent after `play`: the browser wants a click inside it. */
function armGestureTimer() {
  window.clearTimeout(gestureTimer);
  confirmed = false;
  gestureTimer = window.setTimeout(() => {
    const s = store.get();
    if (confirmed || !s.isPlaying || s.engine !== 'ready') return;
    buffering = false;
    setAnchor(0);
    store.set({ isPlaying: false, needsGesture: true, seekSeq: s.seekSeq + 1 });
  }, GESTURE_TIMEOUT_MS);
}

function advance(auto: boolean) {
  const s = store.get();
  if (s.queue.length === 0) return;
  if (auto && s.repeat === 'one') return restart();
  let next = s.index + 1;
  if (s.shuffle && s.queue.length > 1) {
    do next = Math.floor(Math.random() * s.queue.length);
    while (next === s.index);
  }
  if (next >= s.queue.length) {
    if (auto && s.repeat === 'off') {
      // The end of the list: stop, rewound, on the last track.
      send('pause');
      pauseRequested = true;
      setAnchor(0);
      store.set({ isPlaying: false, live: false, seekSeq: s.seekSeq + 1 });
      return;
    }
    next = 0;
  }
  load(next);
}

function restart() {
  const s = store.get();
  pendingSeek = null;
  setAnchor(0);
  if (s.engine === 'ready') {
    send('play');
    armGestureTimer();
  }
  store.set({ isPlaying: true, seekSeq: s.seekSeq + 1 });
  startTicker();
}

interface EmbedUpdate {
  isPaused: boolean;
  isBuffering: boolean;
  duration: number;
  position: number;
}

function onMessage(e: MessageEvent) {
  if (!frame || e.source !== frame.contentWindow || e.origin !== EMBED_ORIGIN) return;
  const data = e.data as { type?: string; payload?: EmbedUpdate } | null;
  if (!data || typeof data !== 'object') return;

  if (data.type === 'ready') {
    window.clearTimeout(readyTimer);
    send('load_complete_ack');
    store.set({ engine: 'ready' });
    if (store.get().isPlaying) {
      send('play');
      armGestureTimer();
    }
    return;
  }

  if (data.type !== 'playback_update' || !data.payload) return;
  const { isPaused, isBuffering, duration, position } = data.payload;
  if (!duration) return; // still resolving the stream
  const s = store.get();
  const seconds = duration / 1000;
  const at = position / 1000;

  if (isPaused) {
    const requested = pauseRequested;
    pauseRequested = false;
    // A "paused" echo before playback was ever confirmed is the embed's idle state: the gesture timer decides.
    if (s.isPlaying && !confirmed && !requested) return;
    if (s.isPlaying && s.live && !requested && getPosition() >= seconds - 1.2) return advance(true);
    buffering = false;
    // A position picked while paused outranks where the embed says it stopped.
    if (pendingSeek === null) setAnchor(at);
    // Paused from inside the embed itself, or simply reporting where it stopped.
    if (s.isPlaying || s.duration !== seconds) {
      store.set({ isPlaying: false, duration: seconds, live: true, seekSeq: s.seekSeq + 1 });
    }
    return;
  }

  // Playing (or about to): the embed is now the clock.
  window.clearTimeout(gestureTimer);
  confirmed = true;
  if (pendingSeek !== null) {
    // It has resumed from where it stopped: now it will take the seek made while it was paused.
    const target = pendingSeek;
    pendingSeek = null;
    sendSeek(target);
    setAnchor(target);
    if (!s.live || s.duration !== seconds) store.set({ live: true, duration: seconds, seekSeq: s.seekSeq + 1 });
    return;
  }
  buffering = isBuffering;
  const drift = Math.abs(getPosition() - at);
  setAnchor(at);
  if (!s.isPlaying || !s.live || s.duration !== seconds || s.needsGesture || drift > 0.6) {
    store.set({ isPlaying: true, live: true, duration: seconds, needsGesture: false, seekSeq: s.seekSeq + 1 });
    startTicker();
  }
}

export const player = {
  get: store.get,
  use: store.use,
  subscribe: store.subscribe,

  /** Play a list from one of its tracks. */
  play(queue: Track[], index: number, context: { id: CollectionId | null; name: string }) {
    store.set({ contextId: context.id, contextName: context.name });
    load(index, queue);
  },

  /** The big green button: start or resume a collection, or pause it if it is the one playing. */
  toggleCollection(id: CollectionId) {
    const s = store.get();
    const collection = COLLECTIONS.find((c) => c.id === id);
    if (!collection || collection.tracks.length === 0) return;
    if (s.contextId === id && s.index !== -1) return player.toggle();
    const index = s.shuffle ? Math.floor(Math.random() * collection.tracks.length) : 0;
    player.play(collection.tracks, index, { id, name: collection.name });
  },

  toggle() {
    const s = store.get();
    if (s.index === -1) {
      const first = COLLECTIONS[0];
      return player.play(first.tracks, 0, { id: first.id, name: first.name });
    }
    if (s.isPlaying) {
      setAnchor(getPosition());
      buffering = false;
      pauseRequested = true;
      send('pause');
      store.set({ isPlaying: false, seekSeq: s.seekSeq + 1 });
    } else {
      setAnchor(anchor.position);
      if (s.engine === 'ready') {
        // Back at the very start, `play` restarts the track; anywhere else it resumes (and then seeks).
        const fromStart = pendingSeek !== null && pendingSeek < 1;
        if (fromStart) pendingSeek = null;
        send(s.live && !fromStart ? 'resume' : 'play');
        if (!s.live) armGestureTimer();
      }
      store.set({ isPlaying: true, needsGesture: false, seekSeq: s.seekSeq + 1 });
      startTicker();
    }
  },

  next() {
    if (store.get().index !== -1) advance(false);
  },

  /** Like every music player: back to the start first, the previous track if already near it. */
  previous() {
    const s = store.get();
    if (s.index === -1) return;
    if (getPosition() > 3 || s.index === 0) {
      player.seek(0);
    } else {
      load(s.index - 1);
    }
  },

  seek(seconds: number) {
    const s = store.get();
    const target = Math.max(0, Math.min(s.duration, seconds));
    setAnchor(target);
    if (s.live) {
      if (s.isPlaying) sendSeek(target);
      else pendingSeek = target;
    }
    store.set({ seekSeq: s.seekSeq + 1 });
  },

  toggleShuffle() {
    store.set((s) => ({ shuffle: !s.shuffle }));
  },

  cycleRepeat() {
    store.set((s) => ({ repeat: s.repeat === 'off' ? 'all' : s.repeat === 'all' ? 'one' : 'off' }));
  },

  /** The Now Playing view hands over its iframe; null when the app quits. */
  attach(el: HTMLIFrameElement | null) {
    if (el === frame) return;
    frame = el;
    if (el) window.addEventListener('message', onMessage);
    else window.removeEventListener('message', onMessage);
  },

  /** Quit: stop everything and forget the queue. */
  reset() {
    window.clearTimeout(readyTimer);
    window.clearTimeout(gestureTimer);
    stopTicker();
    buffering = false;
    pendingSeek = null;
    setAnchor(0);
    store.set(initial);
  },
};

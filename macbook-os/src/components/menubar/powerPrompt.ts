import { createStore } from '../../os/createStore';
import { os } from '../../os/store';

export type PowerRequest = 'restart' | 'shut-down' | 'log-out';

interface PowerPromptState {
  /** The action waiting on the visitor's answer, or null when no alert is up. */
  request: PowerRequest | null;
  /** "Reopen windows when logging back in". Like the real checkbox, it remembers the last answer. */
  reopenWindows: boolean;
}

/** The "Are you sure you want to shut down your computer now?" alert. PowerAlert.tsx draws it. */
export const powerPrompt = createStore<PowerPromptState>({ request: null, reopenWindows: true });

/**
 * Ask before restarting, shutting down or logging out, as the Apple menu does.
 * Anything that offers those actions should call this rather than `os.restart()` directly.
 */
export function requestPower(request: PowerRequest) {
  if (os.get().power !== 'desktop') return;
  // The alert is a window of its own: whatever layer or panel asked for it gets out of the way.
  os.setOverlay(null);
  powerPrompt.set({ request });
}

export function cancelPowerRequest() {
  if (powerPrompt.get().request) powerPrompt.set({ request: null });
}

/** Carry out the pending request. */
export function confirmPowerRequest() {
  const { request, reopenWindows } = powerPrompt.get();
  if (!request) return;
  powerPrompt.set({ request: null });
  // Windows left open come back after the next login, with each app starting fresh.
  if (!reopenWindows) os.closeAllWindows();
  if (request === 'restart') os.setPower('restarting');
  else if (request === 'shut-down') os.setPower('shutting-down');
  else os.lock();
}

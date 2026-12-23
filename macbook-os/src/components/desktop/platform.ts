/** True on Apple hardware, where the modifier is ⌘ and Control-click is a secondary click. */
export const IS_APPLE = typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/.test(navigator.platform);

/** True where the primary pointer is a finger: no hover, no right button, a long press instead. */
export const IS_TOUCH = typeof window !== 'undefined' && window.matchMedia('(hover: none) and (pointer: coarse)').matches;

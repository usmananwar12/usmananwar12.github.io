import { useSyncExternalStore } from 'react';

export interface Store<T> {
  get: () => T;
  set: (patch: Partial<T> | ((state: T) => Partial<T>)) => void;
  subscribe: (listener: () => void) => () => void;
  /**
   * Subscribe a component to one slice of the store.
   * The selector must return a primitive or an object that already lives in the
   * state (`s => s.windows`, `s => s.theme`). Never build a new array or object
   * inside it, or the component re-renders forever. Derive with `useMemo` instead.
   */
  use: <S>(selector: (state: T) => S) => S;
}

/** A minimal external store. Use it for any state more than one component needs. */
export function createStore<T extends object>(initial: T): Store<T> {
  let state = initial;
  const listeners = new Set<() => void>();

  const get = () => state;

  const set: Store<T>['set'] = (patch) => {
    const next = typeof patch === 'function' ? patch(state) : patch;
    state = { ...state, ...next };
    listeners.forEach((listener) => listener());
  };

  const subscribe: Store<T>['subscribe'] = (listener) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };

  function use<S>(selector: (s: T) => S): S {
    return useSyncExternalStore(subscribe, () => selector(state));
  }

  return { get, set, subscribe, use };
}

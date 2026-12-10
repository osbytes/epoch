/**
 * A minimal reactive store.
 *
 * @typeParam TState - Shape of the state object.
 */
export interface Store<TState extends object> {
  /** Returns the current snapshot of the store state. */
  getState: () => TState
  /** Merges a partial state update and notifies all subscribers. */
  setState: (partial: Partial<TState>) => void
  /** Registers a listener and returns an unsubscribe function. */
  subscribe: (listener: () => void) => () => void
}

/**
 * Creates a minimal reactive store.
 *
 * @typeParam TState - Shape of the state object.
 * @param initialState - The starting state of the store.
 * @returns An object with `getState`, `setState`, and `subscribe` methods.
 */
export function createStore<TState extends object>(
  initialState: TState
): Store<TState> {
  let state = { ...initialState }
  const listeners = new Set<() => void>()

  return {
    getState: () => state,
    setState: (partial) => {
      state = { ...state, ...partial }
      listeners.forEach((listener) => listener())
    },
    subscribe: (listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}

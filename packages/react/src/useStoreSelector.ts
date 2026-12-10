import { useCallback, useRef, useSyncExternalStore } from 'react'
import type { Store } from '@epochflow/core'
import { shallowEqual } from './shallowEqual'

interface SelectionCache<TState, TSelected> {
  state: TState
  selector: (state: TState) => TSelected
  selected: TSelected
}

/**
 * Subscribes to a slice of a store. The component re-renders only when the
 * slice changes (shallow equality), and an unchanged slice keeps its
 * reference, so selectors may return new objects or arrays.
 *
 * @param store - The store to read.
 * @param selector - Picks the slice; may be an inline function.
 * @returns The selected slice.
 */
export function useStoreSelector<TState extends object, TSelected>(
  store: Store<TState>,
  selector: (state: TState) => TSelected
): TSelected {
  const cache = useRef<SelectionCache<TState, TSelected> | null>(null)

  const getSelection = useCallback((): TSelected => {
    const state = store.getState()
    const cached = cache.current
    if (
      cached !== null &&
      cached.state === state &&
      cached.selector === selector
    ) {
      return cached.selected
    }
    const fresh = selector(state)
    // Keep the previous reference when nothing in the slice changed, so
    // useSyncExternalStore sees a stable snapshot and skips the re-render.
    const selected =
      cached !== null && shallowEqual(cached.selected, fresh)
        ? cached.selected
        : fresh
    cache.current = { state, selector, selected }
    return selected
  }, [store, selector])

  return useSyncExternalStore(store.subscribe, getSelection, getSelection)
}

/**
 * A mutation with a `mutate` method, such as a tRPC vanilla client
 * procedure (`trpc.workspace.create`).
 */
export interface MutateTarget<TInput, TResult> {
  mutate: (input: TInput) => Promise<TResult>
}

/**
 * A mutation with a `mutateAsync` method, such as the result of tRPC's
 * React Query `useMutation()`.
 */
export interface MutateAsyncTarget<TInput, TResult> {
  mutateAsync: (input: TInput) => Promise<TResult>
}

/** Anything `submitTo` accepts. Matched by shape, so core never imports tRPC. */
export type SubmitTarget<TInput, TResult> =
  | MutateTarget<TInput, TResult>
  | MutateAsyncTarget<TInput, TResult>

/** Where a flow sends its parsed values on submit. */
export interface SubmitConfig<TInput, TResult> {
  mutation?: (input: TInput) => Promise<TResult>
  submitTo?: SubmitTarget<TInput, TResult>
}

// A tRPC client procedure is a proxy that returns a function for any
// property, so `typeof target.mutateAsync` can't tell the two shapes apart.
// A React Query result owns `mutateAsync`; the proxy owns nothing.
function ownsMutateAsync<TInput, TResult>(
  target: SubmitTarget<TInput, TResult>
): target is MutateAsyncTarget<TInput, TResult> {
  return Object.prototype.hasOwnProperty.call(target, 'mutateAsync')
}

/**
 * Turns `mutation` or `submitTo` into a single submit function.
 *
 * @param config - The flow's `mutation` and `submitTo` options.
 * @returns The submit function, or `null` when neither is set.
 * @throws If both `mutation` and `submitTo` are set.
 */
export function resolveSubmitHandler<TInput, TResult>(
  config: SubmitConfig<TInput, TResult>
): ((input: TInput) => Promise<TResult>) | null {
  const { mutation, submitTo } = config
  if (mutation !== undefined && submitTo !== undefined) {
    throw new Error(
      'Set either mutation or submitTo in createFormFlow, not both.'
    )
  }
  if (mutation !== undefined) return mutation
  if (submitTo === undefined) return null
  if (ownsMutateAsync(submitTo)) {
    return (input) => submitTo.mutateAsync(input)
  }
  return (input) => submitTo.mutate(input)
}

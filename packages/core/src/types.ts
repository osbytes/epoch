import type {
  InferInput,
  InferOutput,
  StandardSchemaV1,
} from './validation/standardSchema'
import type { DraftSnapshot, DraftsConfig, DraftStatus } from './drafts/types'
import type { SubmitTarget } from './submit'

/** String keys of a form's values. */
export type FieldKey<TValues> = Extract<keyof TValues, string>

/**
 * Validation errors keyed by field name, or by a dotted path for nested
 * fields (for example `teammateEmails.0`). Errors that belong to the whole
 * form are stored under {@link FORM_ERROR_KEY}.
 */
export type FieldErrors<TValues> = {
  [Field in FieldKey<TValues>]?: string[]
} & { [path: string]: string[] | undefined }

/** Key used for errors that are not tied to a field. */
export const FORM_ERROR_KEY = '_form'

/**
 * High-level status of a flow.
 *
 * - `idle`: nothing in progress
 * - `hydrating`: a saved draft is being loaded
 * - `validating`: a step or the whole form is being validated
 * - `submitting`: the submit handler is running
 * - `success`: the last submit succeeded
 * - `error`: the last submit failed
 */
export type FlowStatus =
  | 'idle'
  | 'hydrating'
  | 'validating'
  | 'submitting'
  | 'success'
  | 'error'

/**
 * Represents the reactive state of a multi-step form flow.
 *
 * @typeParam TValues - The schema's input type (the form values).
 * @typeParam TStep - Union of step names.
 * @typeParam TResult - What the submit handler resolves with.
 */
export interface FlowState<
  TValues = Record<string, unknown>,
  TStep extends string = string,
  TResult = unknown,
> {
  /** Partial form values collected so far. */
  values: Partial<TValues>
  /** Validation errors keyed by field name or dotted path. */
  errors: FieldErrors<TValues>
  /** Name of the currently active step. */
  currentStep: TStep
  /** Steps the user has already visited. */
  visitedSteps: TStep[]
  /** Steps whose `when` condition currently passes, in order. */
  activeSteps: TStep[]
  /** What the flow is doing right now. */
  status: FlowStatus
  /** Whether any field has been modified since initialization. */
  isDirty: boolean
  /** Shortcut for `status === 'validating'`. */
  isValidating: boolean
  /** Shortcut for `status === 'submitting'`. */
  isSubmitting: boolean
  /** Error thrown during the last submit attempt, if any. */
  submitError: Error | null
  /** Data returned by the last successful submit. */
  data: TResult | null
  /** State of the draft connection. */
  draftStatus: DraftStatus
  /** A loaded draft waiting for `restoreDraft()` (in `prompt` restore mode). */
  pendingDraft: DraftSnapshot | null
  /** When the draft was last saved, in milliseconds since the epoch. */
  lastSavedAt: number | null
  /** Error from the last draft load or save, if any. */
  draftError: Error | null
}

/**
 * Extra check for a step, run after its schema fields pass. Useful for
 * async or server-side checks such as "is this URL slug taken?".
 *
 * Return errors keyed by field, or `null`/`undefined` when the step is valid.
 */
export type StepValidator<TValues> = (
  values: Partial<TValues>
) =>
  | FieldErrors<TValues>
  | null
  | undefined
  | Promise<FieldErrors<TValues> | null | undefined>

/** Full form of a step definition. */
export interface StepDefinition<TValues> {
  /** Fields that belong to this step. */
  fields: readonly FieldKey<TValues>[]
  /**
   * Whether the step is part of the flow for the current values. Inactive
   * steps are skipped by `next`/`back`, can't be jumped to, and their fields
   * are left out of the submitted values. Defaults to always active.
   */
  when?: (values: Partial<TValues>) => boolean
  /** Extra validation that runs after the step's schema fields pass. */
  validate?: StepValidator<TValues>
}

/** A step: either its list of fields, or a full {@link StepDefinition}. */
export type StepConfig<TValues> =
  | readonly FieldKey<TValues>[]
  | StepDefinition<TValues>

/** Step names mapped to their configuration, in display order. */
export type StepsConfig<TValues> = Record<string, StepConfig<TValues>>

/** Why a navigation call did not move. */
export type NavigationFailure =
  /** There is no active step in that direction. */
  | 'end'
  /** The target step is not active for the current values. */
  | 'inactive'
  /** The target step does not exist. */
  | 'unknown'

/**
 * Outcome of `next()` or `goTo()`.
 *
 * @typeParam TValues - The form values type.
 * @typeParam TStep - Union of step names.
 */
export type NavigationResult<TValues, TStep extends string = string> =
  | { ok: true; step: TStep }
  | { ok: false; reason: 'invalid'; errors: FieldErrors<TValues> }
  | { ok: false; reason: NavigationFailure }

/** Options for `goTo()`. */
export interface GoToOptions {
  /**
   * Jump forward without validating the steps in between.
   * Defaults to `false`.
   */
  allowSkip?: boolean
}

/**
 * Configuration object used to create a form flow.
 *
 * @typeParam TValues - The schema's input type (the form values).
 * @typeParam TOutput - The schema's output type (what gets submitted).
 * @typeParam TSteps - Step names mapped to their fields.
 * @typeParam TResult - What the submit handler resolves with.
 */
export interface FlowConfig<
  TValues,
  TOutput,
  TSteps extends StepsConfig<TValues>,
  TResult = unknown,
> {
  /** Any Standard Schema (Zod 3.24+, Zod 4, Valibot, ArkType, ...). */
  schema: StandardSchemaV1<TValues, TOutput>
  /**
   * Step names mapped to their fields (or a {@link StepDefinition} with
   * `fields`, `when` and `validate`), in display order.
   */
  steps: TSteps
  /**
   * Validate the current step before `next()` moves on, and the steps in
   * between before `goTo()` jumps forward. Defaults to `true`.
   */
  validateOnNext?: boolean
  /**
   * Saves progress (values and current step) as a draft, for example
   * `{ storage: localStorageDraft({ key: 'onboarding' }) }`.
   */
  drafts?: DraftsConfig
  /**
   * Where `submit()` sends the parsed values: a tRPC mutation such as
   * `trpc.workspace.create`, or a React Query `useMutation()` result. Its
   * input type must accept the schema's output, and `data` takes its
   * result type. Set this or `mutation`, not both.
   */
  submitTo?: SubmitTarget<TOutput, TResult>
  /** Async function called with the parsed values on submit. */
  mutation?: (input: TOutput) => Promise<TResult>
}

/** Form values type of a schema. */
export type SchemaValues<TSchema extends StandardSchemaV1> = InferInput<TSchema>

/** Parsed output type of a schema. */
export type SchemaOutput<TSchema extends StandardSchemaV1> =
  InferOutput<TSchema>

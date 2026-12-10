import type {
  InferInput,
  InferOutput,
  StandardSchemaV1,
} from './validation/standardSchema'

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
}

/** Step names mapped to the fields each step contains. */
export type StepsConfig<TValues> = Record<string, readonly FieldKey<TValues>[]>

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
  /** Step names mapped to the fields they contain, in display order. */
  steps: TSteps
  /** Optional persistence config for auto-saving draft values to localStorage. */
  persist?: {
    /** localStorage key used to store the draft. */
    key: string
    /** Debounce delay in milliseconds before persisting changes. */
    debounceMs?: number
  }
  /** Optional async handler called with the parsed values on submit. */
  mutation?: (input: TOutput) => Promise<TResult>
}

/** Form values type of a schema. */
export type SchemaValues<TSchema extends StandardSchemaV1> = InferInput<TSchema>

/** Parsed output type of a schema. */
export type SchemaOutput<TSchema extends StandardSchemaV1> =
  InferOutput<TSchema>

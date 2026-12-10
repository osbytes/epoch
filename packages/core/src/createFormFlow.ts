import type {
  FieldErrors,
  FieldKey,
  FlowConfig,
  FlowState,
  FlowStatus,
  StepsConfig,
} from './types'
import type { ValidationAdapter } from './validation/standardSchemaAdapter'
import type { PersistEngine } from './store/persist'
import type { Store } from './store/createStore'
import { createStore } from './store/createStore'
import {
  getNextStep,
  getPreviousStep,
  isLastStep,
} from './navigation/stateMachine'
import { standardSchemaAdapter } from './validation/standardSchemaAdapter'
import { createPersistEngine } from './store/persist'

/**
 * The form flow instance returned by {@link createFormFlow}.
 *
 * @typeParam TValues - The schema's input type (the form values).
 * @typeParam TOutput - The schema's output type (what gets submitted).
 * @typeParam TStep - Union of step names.
 * @typeParam TResult - What the submit handler resolves with.
 */
export interface FormFlow<
  TValues = Record<string, unknown>,
  TOutput = TValues,
  TStep extends string = string,
  TResult = unknown,
> {
  /** Reactive store holding the full form state. */
  store: Store<FlowState<TValues, TStep, TResult>>
  /** Validation adapter for per-step and full validation. */
  validator: ValidationAdapter<TValues, TOutput>
  /** Persistence engine, or `null` if persistence is disabled. */
  persistEngine: PersistEngine | null
  /** Ordered list of step names. */
  stepNames: readonly TStep[]
  /** Returns the fields that belong to a step. */
  getStepFields: (stepName: TStep) => readonly FieldKey<TValues>[]
  /**
   * Loads the saved draft into the flow. Call it on the client (the React
   * provider does this in an effect). Runs once; later calls do nothing.
   */
  hydrate: () => void
  /** Advances to the next step. Returns the new step name, or `null` if at the end. */
  next: () => TStep | null
  /** Goes back to the previous step. Returns the new step name, or `null` if at the start. */
  back: () => TStep | null
  /** Jumps directly to a named step. Returns the step name, or `null` if not found. */
  goTo: (stepName: TStep) => TStep | null
  /** Whether the current step is not the last one. */
  canNext: () => boolean
  /** Whether the current step is not the first one. */
  canBack: () => boolean
  /** Whether the user is on the final step (eligible to submit). */
  canSubmit: () => boolean
  /** Validates fields for the current step only. */
  validateCurrentStep: () => Promise<FieldErrors<TValues> | null>
  /** Validates the entire form against the schema. */
  validateAll: () => Promise<FieldErrors<TValues> | null>
  /** Merges new values into the existing form state. */
  setValues: (values: Partial<TValues>) => void
  /** Sets a single field. */
  setValue: <TField extends FieldKey<TValues>>(
    field: TField,
    value: TValues[TField]
  ) => void
  /** Validates all fields and calls the configured mutation if valid. */
  submit: () => Promise<TResult | null>
  /** Clears values, errors, progress and the saved draft. */
  reset: () => void
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function toError(error: unknown): Error {
  return error instanceof Error ? error : new Error(String(error))
}

function statusPatch(
  status: FlowStatus
): Pick<FlowState, 'status' | 'isValidating' | 'isSubmitting'> {
  return {
    status,
    isValidating: status === 'validating',
    isSubmitting: status === 'submitting',
  }
}

/**
 * Creates a typed, multi-step form flow with validation, persistence, and
 * submit support. Creating a flow never touches storage, so it is safe to
 * call at module scope in server-rendered apps.
 *
 * @typeParam TValues - Inferred from the schema's input type.
 * @typeParam TOutput - Inferred from the schema's output type.
 * @typeParam TSteps - Inferred from `steps`; its keys become the step-name union.
 * @typeParam TResult - Inferred from what `mutation` resolves with.
 * @param config - Flow configuration including schema, steps, persistence, and mutation.
 * @returns A `FormFlow` instance with navigation, validation, and reactive state.
 * @throws If `steps` is empty.
 */
export function createFormFlow<
  TValues,
  TOutput,
  const TSteps extends StepsConfig<TValues>,
  TResult = unknown,
>(
  config: FlowConfig<TValues, TOutput, TSteps, TResult>
): FormFlow<TValues, TOutput, Extract<keyof TSteps, string>, TResult> {
  type TStep = Extract<keyof TSteps, string>

  function isStepName(name: string): name is TStep {
    return Object.prototype.hasOwnProperty.call(config.steps, name)
  }

  const stepNames: readonly TStep[] = Object.keys(config.steps).filter(
    isStepName
  )
  const firstStep = stepNames[0]
  if (firstStep === undefined) {
    throw new Error('createFormFlow needs at least one step.')
  }

  const knownFields = new Set<string>(
    stepNames.flatMap((stepName) => config.steps[stepName])
  )

  function isKnownValues(value: unknown): value is Partial<TValues> {
    return isRecord(value)
  }

  function pickKnownFields(saved: Record<string, unknown>): Partial<TValues> {
    const picked = Object.fromEntries(
      Object.entries(saved).filter(([field]) => knownFields.has(field))
    )
    return isKnownValues(picked) ? picked : {}
  }

  function createInitialState(): FlowState<TValues, TStep, TResult> {
    return {
      values: {},
      errors: {},
      currentStep: firstStep,
      visitedSteps: [firstStep],
      ...statusPatch('idle'),
      isDirty: false,
      submitError: null,
      data: null,
    }
  }

  const validator = standardSchemaAdapter(config.schema)
  const store = createStore(createInitialState())
  const persistEngine =
    config.persist === undefined ? null : createPersistEngine(config.persist)
  persistEngine?.connectToStore(store)

  let hydrated = false

  function hydrate(): void {
    if (hydrated || persistEngine === null) return
    hydrated = true
    const saved = persistEngine.load()
    if (isRecord(saved)) {
      store.setState({ values: pickKnownFields(saved) })
    }
  }

  function moveTo(stepName: TStep | null): TStep | null {
    if (stepName === null) return null
    const { visitedSteps } = store.getState()
    store.setState({
      currentStep: stepName,
      visitedSteps: visitedSteps.includes(stepName)
        ? visitedSteps
        : [...visitedSteps, stepName],
    })
    return stepName
  }

  async function validateCurrentStep(): Promise<FieldErrors<TValues> | null> {
    const { currentStep, values } = store.getState()
    store.setState(statusPatch('validating'))
    const errors = await validator.validateFields(
      config.steps[currentStep],
      values
    )
    store.setState({ ...statusPatch('idle'), errors: errors ?? {} })
    return errors
  }

  async function validateAll(): Promise<FieldErrors<TValues> | null> {
    store.setState(statusPatch('validating'))
    const result = await validator.validateAll(store.getState().values)
    const errors = result.success ? null : result.errors
    store.setState({ ...statusPatch('idle'), errors: errors ?? {} })
    return errors
  }

  function setValues(values: Partial<TValues>): void {
    store.setState({
      values: { ...store.getState().values, ...values },
      isDirty: true,
    })
  }

  function setValue<TField extends FieldKey<TValues>>(
    field: TField,
    value: TValues[TField]
  ): void {
    const nextValues: Partial<TValues> = { ...store.getState().values }
    nextValues[field] = value
    store.setState({ values: nextValues, isDirty: true })
  }

  async function submit(): Promise<TResult | null> {
    const { mutation } = config
    if (mutation === undefined) {
      throw new Error(
        'No mutation configured. Provide a mutation in createFormFlow config.'
      )
    }

    store.setState(statusPatch('validating'))
    const result = await validator.validateAll(store.getState().values)
    if (!result.success) {
      store.setState({ ...statusPatch('idle'), errors: result.errors })
      return null
    }

    store.setState({
      ...statusPatch('submitting'),
      errors: {},
      submitError: null,
    })
    try {
      const data = await mutation(result.data)
      store.setState({ ...statusPatch('success'), data, isDirty: false })
      persistEngine?.clear()
      return data
    } catch (error: unknown) {
      store.setState({ ...statusPatch('error'), submitError: toError(error) })
      return null
    }
  }

  function reset(): void {
    store.setState(createInitialState())
    // Clear after the state change so the save it scheduled is cancelled too.
    persistEngine?.clear()
  }

  function currentStep(): TStep {
    return store.getState().currentStep
  }

  return {
    store,
    validator,
    persistEngine,
    stepNames,
    getStepFields: (stepName) => config.steps[stepName] ?? [],
    hydrate,
    next: () => moveTo(getNextStep(stepNames, currentStep())),
    back: () => moveTo(getPreviousStep(stepNames, currentStep())),
    goTo: (stepName) => moveTo(stepNames.includes(stepName) ? stepName : null),
    canNext: () => getNextStep(stepNames, currentStep()) !== null,
    canBack: () => getPreviousStep(stepNames, currentStep()) !== null,
    canSubmit: () => isLastStep(stepNames, currentStep()),
    validateCurrentStep,
    validateAll,
    setValues,
    setValue,
    submit,
    reset,
  }
}

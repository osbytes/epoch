import type {
  FieldErrors,
  FieldKey,
  FlowConfig,
  FlowState,
  FlowStatus,
  GoToOptions,
  NavigationResult,
  StepDefinition,
  StepsConfig,
} from './types'
import type { ValidationAdapter } from './validation/standardSchemaAdapter'
import type { Store } from './store/createStore'
import type { DraftSnapshot } from './drafts/types'
import type { DraftController } from './drafts/createDraftController'
import { createStore } from './store/createStore'
import {
  getNextStep,
  getPreviousStep,
  isLastStep,
} from './navigation/stateMachine'
import { isStepActive, mergeErrors, toStepDefinition } from './navigation/steps'
import { standardSchemaAdapter } from './validation/standardSchemaAdapter'
import { createDraftController } from './drafts/createDraftController'
import { resolveSubmitHandler } from './submit'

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
  /** Ordered list of step names. */
  stepNames: readonly TStep[]
  /** Returns the fields that belong to a step. */
  getStepFields: (stepName: TStep) => readonly FieldKey<TValues>[]
  /**
   * Loads the saved draft. Call it on the client (the React provider does
   * this in an effect). Saving starts once it has loaded. Calling it again
   * returns the same load, or retries if the last load failed.
   */
  hydrate: () => Promise<void>
  /** Applies the draft waiting in `pendingDraft` (`prompt` restore mode). */
  restoreDraft: () => void
  /** Drops the pending draft and deletes the saved one. */
  discardDraft: () => Promise<void>
  /** Saves the draft now instead of waiting for the debounce. */
  flushDraft: () => Promise<void>
  /**
   * Validates the current step (unless `validateOnNext` is `false`), then
   * moves to the next active step.
   */
  next: () => Promise<NavigationResult<TValues, TStep>>
  /** Goes back to the previous active step. Returns it, or `null` at the start. Never validates. */
  back: () => TStep | null
  /**
   * Jumps to a step. Going back, or to a visited step, always works. Jumping
   * forward to an unvisited step first validates every active step before it,
   * unless `allowSkip` is set or `validateOnNext` is `false`.
   */
  goTo: (
    stepName: TStep,
    options?: GoToOptions
  ) => Promise<NavigationResult<TValues, TStep>>
  /** Whether there is an active step after the current one. */
  canNext: () => boolean
  /** Whether there is an active step before the current one. */
  canBack: () => boolean
  /** Whether the current step is the last active step (eligible to submit). */
  canSubmit: () => boolean
  /** Whether a step is active for the current values. */
  isStepActive: (stepName: TStep) => boolean
  /** Validates the current step: its schema fields, then its `validate`. */
  validateCurrentStep: () => Promise<FieldErrors<TValues> | null>
  /** Validates the whole form (fields of inactive steps are left out). */
  validateAll: () => Promise<FieldErrors<TValues> | null>
  /** Merges new values into the existing form state. */
  setValues: (values: Partial<TValues>) => void
  /** Sets a single field. */
  setValue: <TField extends FieldKey<TValues>>(
    field: TField,
    value: TValues[TField]
  ) => void
  /**
   * Validates the whole form and calls the configured mutation with the
   * parsed output. Fields that only belong to inactive steps are left out.
   */
  submit: () => Promise<TResult | null>
  /** Clears values, errors, progress and the saved draft. */
  reset: () => void
}

/** Draft fields of a flow that has no drafts configured. */
const NO_DRAFT = {
  draftStatus: 'idle',
  pendingDraft: null,
  lastSavedAt: null,
  draftError: null,
} satisfies Pick<
  FlowState,
  'draftStatus' | 'pendingDraft' | 'lastSavedAt' | 'draftError'
>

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
 * @typeParam TResult - Inferred from what `submitTo` or `mutation` resolves with.
 * @param config - Flow configuration including schema, steps, drafts and submit target.
 * @returns A `FormFlow` instance with navigation, validation, and reactive state.
 * @throws If `steps` is empty, or both `submitTo` and `mutation` are set.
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

  const definitions = new Map<TStep, StepDefinition<TValues>>(
    stepNames.map((stepName) => [
      stepName,
      toStepDefinition(config.steps[stepName]),
    ])
  )
  const validateOnNext = config.validateOnNext ?? true
  const submitHandler = resolveSubmitHandler(config)

  function definitionOf(stepName: TStep): StepDefinition<TValues> {
    return definitions.get(stepName) ?? { fields: [] }
  }

  function fieldsOf(stepNamesToRead: readonly TStep[]): FieldKey<TValues>[] {
    return stepNamesToRead.flatMap((stepName) => definitionOf(stepName).fields)
  }

  const knownFields = new Set<string>(fieldsOf(stepNames))

  function isKnownValues(value: unknown): value is Partial<TValues> {
    return isRecord(value)
  }

  function pickFields(
    values: object,
    keep: (field: string) => boolean
  ): Partial<TValues> {
    const picked = Object.fromEntries(
      Object.entries(values).filter(([field]) => keep(field))
    )
    return isKnownValues(picked) ? picked : {}
  }

  function computeActiveSteps(values: Partial<TValues>): TStep[] {
    return stepNames.filter((stepName) =>
      isStepActive(definitionOf(stepName), values)
    )
  }

  function valuesPatch(
    values: Partial<TValues>
  ): Pick<FlowState<TValues, TStep, TResult>, 'values' | 'activeSteps'> {
    return { values, activeSteps: computeActiveSteps(values) }
  }

  function createInitialState(): FlowState<TValues, TStep, TResult> {
    const activeSteps = computeActiveSteps({})
    const startStep = activeSteps[0] ?? firstStep
    return {
      values: {},
      errors: {},
      currentStep: startStep,
      visitedSteps: [startStep],
      activeSteps,
      ...statusPatch('idle'),
      isDirty: false,
      submitError: null,
      data: null,
      ...NO_DRAFT,
    }
  }

  const validator = standardSchemaAdapter(config.schema)
  const store = createStore(createInitialState())

  function takeSnapshot(version: number): DraftSnapshot {
    const { values, currentStep } = store.getState()
    const record: Record<string, unknown> = Object.fromEntries(
      Object.entries(values)
    )
    return { version, step: currentStep, values: record, updatedAt: Date.now() }
  }

  /** Restores a draft's known fields and, if it is still active, its step. */
  function applySnapshot(snapshot: DraftSnapshot): void {
    const patch = valuesPatch(
      pickFields(snapshot.values, (field) => knownFields.has(field))
    )
    const savedStep = stepNames.find((stepName) => stepName === snapshot.step)
    const step =
      savedStep !== undefined && patch.activeSteps.includes(savedStep)
        ? savedStep
        : (patch.activeSteps[0] ?? firstStep)
    store.setState({
      ...patch,
      currentStep: step,
      visitedSteps: patch.activeSteps.slice(
        0,
        patch.activeSteps.indexOf(step) + 1
      ),
      errors: {},
      isDirty: false,
    })
  }

  const drafts: DraftController | null =
    config.drafts === undefined
      ? null
      : createDraftController({
          config: config.drafts,
          subscribe: store.subscribe,
          setDraftFields: store.setState,
          getPendingDraft: () => store.getState().pendingDraft,
          takeSnapshot,
          changeKey: () => {
            const { values, currentStep } = store.getState()
            return [values, currentStep]
          },
          applySnapshot,
        })

  let hydration: Promise<void> | null = null

  function hydrate(): Promise<void> {
    if (drafts === null) return Promise.resolve()
    if (hydration !== null) return hydration
    store.setState(statusPatch('hydrating'))
    hydration = drafts.hydrate().then(() => {
      store.setState(statusPatch('idle'))
      // Allow a retry when loading failed.
      if (store.getState().draftStatus === 'error') hydration = null
    })
    return hydration
  }

  function isActive(stepName: TStep): boolean {
    return store.getState().activeSteps.includes(stepName)
  }

  /** Values without fields that only belong to inactive steps. */
  function activeValues(): Partial<TValues> {
    const { values, activeSteps } = store.getState()
    const activeFields = new Set<string>(fieldsOf(activeSteps))
    return pickFields(
      values,
      (field) => activeFields.has(field) || !knownFields.has(field)
    )
  }

  function moveTo(stepName: TStep): TStep {
    const { visitedSteps } = store.getState()
    store.setState({
      currentStep: stepName,
      visitedSteps: visitedSteps.includes(stepName)
        ? visitedSteps
        : [...visitedSteps, stepName],
    })
    return stepName
  }

  async function runStepValidators(
    stepNamesToCheck: readonly TStep[],
    values: Partial<TValues>
  ): Promise<FieldErrors<TValues> | null> {
    const results = await Promise.all(
      stepNamesToCheck.map((stepName) =>
        definitionOf(stepName).validate?.(values)
      )
    )
    return mergeErrors(...results)
  }

  /**
   * Validates the schema fields of the given steps, then (only if those pass)
   * each step's own `validate`, so server checks never see invalid input.
   */
  async function validateSteps(
    stepNamesToCheck: readonly TStep[]
  ): Promise<FieldErrors<TValues> | null> {
    const values = store.getState().values
    store.setState(statusPatch('validating'))
    try {
      const fieldErrors = await validator.validateFields(
        fieldsOf(stepNamesToCheck),
        values
      )
      const errors =
        fieldErrors ?? (await runStepValidators(stepNamesToCheck, values))
      store.setState({ ...statusPatch('idle'), errors: errors ?? {} })
      return errors
    } catch (error: unknown) {
      store.setState(statusPatch('idle'))
      throw error
    }
  }

  function validateCurrentStep(): Promise<FieldErrors<TValues> | null> {
    return validateSteps([store.getState().currentStep])
  }

  async function validateAll(): Promise<FieldErrors<TValues> | null> {
    store.setState(statusPatch('validating'))
    const result = await validator.validateAll(activeValues())
    const errors = result.success ? null : result.errors
    store.setState({ ...statusPatch('idle'), errors: errors ?? {} })
    return errors
  }

  async function next(): Promise<NavigationResult<TValues, TStep>> {
    const { currentStep } = store.getState()
    const target = getNextStep(stepNames, currentStep, isActive)
    if (target === null) return { ok: false, reason: 'end' }

    if (validateOnNext) {
      const errors = await validateSteps([currentStep])
      if (errors !== null) return { ok: false, reason: 'invalid', errors }
    }

    return { ok: true, step: moveTo(target) }
  }

  function back(): TStep | null {
    const target = getPreviousStep(
      stepNames,
      store.getState().currentStep,
      isActive
    )
    return target === null ? null : moveTo(target)
  }

  function needsValidationBefore(
    stepName: TStep,
    options: GoToOptions
  ): boolean {
    const { currentStep, visitedSteps } = store.getState()
    const isForward =
      stepNames.indexOf(stepName) > stepNames.indexOf(currentStep)
    return (
      validateOnNext &&
      options.allowSkip !== true &&
      isForward &&
      !visitedSteps.includes(stepName)
    )
  }

  async function goTo(
    stepName: TStep,
    options: GoToOptions = {}
  ): Promise<NavigationResult<TValues, TStep>> {
    if (!stepNames.includes(stepName)) return { ok: false, reason: 'unknown' }
    if (!isActive(stepName)) return { ok: false, reason: 'inactive' }

    if (needsValidationBefore(stepName, options)) {
      const targetIndex = stepNames.indexOf(stepName)
      const stepsBefore = store
        .getState()
        .activeSteps.filter((step) => stepNames.indexOf(step) < targetIndex)
      const errors = await validateSteps(stepsBefore)
      if (errors !== null) return { ok: false, reason: 'invalid', errors }
    }

    return { ok: true, step: moveTo(stepName) }
  }

  function setValues(values: Partial<TValues>): void {
    store.setState({
      ...valuesPatch({ ...store.getState().values, ...values }),
      isDirty: true,
    })
  }

  function setValue<TField extends FieldKey<TValues>>(
    field: TField,
    value: TValues[TField]
  ): void {
    const nextValues: Partial<TValues> = { ...store.getState().values }
    nextValues[field] = value
    store.setState({ ...valuesPatch(nextValues), isDirty: true })
  }

  async function submit(): Promise<TResult | null> {
    if (submitHandler === null) {
      throw new Error(
        'Nothing to submit to. Set submitTo or mutation in createFormFlow.'
      )
    }

    store.setState(statusPatch('validating'))
    const result = await validator.validateAll(activeValues())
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
      const data = await submitHandler(result.data)
      store.setState({ ...statusPatch('success'), data, isDirty: false })
      await drafts?.clear()
      return data
    } catch (error: unknown) {
      store.setState({ ...statusPatch('error'), submitError: toError(error) })
      return null
    }
  }

  function reset(): void {
    const { draftStatus } = store.getState()
    store.setState({ ...createInitialState(), draftStatus })
    // Clear after the state change so the save it scheduled is cancelled too.
    void drafts?.clear()
  }

  function currentStep(): TStep {
    return store.getState().currentStep
  }

  return {
    store,
    validator,
    stepNames,
    getStepFields: (stepName) => definitionOf(stepName).fields,
    hydrate,
    restoreDraft: () => drafts?.restore(),
    discardDraft: () => drafts?.discard() ?? Promise.resolve(),
    flushDraft: () => drafts?.flush() ?? Promise.resolve(),
    next,
    back,
    goTo,
    canNext: () => getNextStep(stepNames, currentStep(), isActive) !== null,
    canBack: () => getPreviousStep(stepNames, currentStep(), isActive) !== null,
    canSubmit: () => isLastStep(stepNames, currentStep(), isActive),
    isStepActive: isActive,
    validateCurrentStep,
    validateAll,
    setValues,
    setValue,
    submit,
    reset,
  }
}

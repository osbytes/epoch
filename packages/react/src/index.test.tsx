import { describe, it, expect, vi } from 'vitest'
import React, { Profiler } from 'react'
import { act, render, screen, fireEvent } from '@testing-library/react'
import { z } from 'zod'
import { createFormFlow, memoryDraft } from '@epochflow/core'
import type { DraftsConfig, DraftSnapshot } from '@epochflow/core'
import { expectTypeOf } from 'vitest'
import {
  FormFlowProvider,
  useFormFlow,
  useStepFields,
  usePersistedDraft,
} from './index'
import type { AnyFormFlow, UseFormFlowReturnOf } from './index'

const TestSchema = z.object({
  firstName: z.string().min(1, 'First name is required'),
  lastName: z.string().min(1, 'Last name is required'),
  email: z.string().email('Invalid email'),
})

type TestData = z.infer<typeof TestSchema>

function createTestFlow(drafts?: DraftsConfig) {
  return createFormFlow({
    schema: TestSchema,
    steps: {
      personal: ['firstName', 'lastName'],
      contact: ['email'],
    },
    drafts,
  })
}

type TestFlow = ReturnType<typeof createTestFlow>

/** Renders and waits for the provider's draft load to finish. */
async function renderAndHydrate(ui: React.ReactElement): Promise<void> {
  await act(async () => {
    render(ui)
  })
}

/** Clicks and waits for the async work the click starts (validation, saves). */
async function click(testId: string): Promise<void> {
  await act(async () => {
    fireEvent.click(screen.getByTestId(testId))
  })
}

function TestComponent() {
  const flow = useFormFlow<TestFlow>()

  return (
    <div>
      <div data-testid="current-step">{flow.currentStep}</div>
      <div data-testid="is-dirty">{flow.isDirty ? 'dirty' : 'clean'}</div>
      <div data-testid="can-next">{flow.canNext ? 'yes' : 'no'}</div>
      <div data-testid="can-back">{flow.canBack ? 'yes' : 'no'}</div>
      <div data-testid="values">{JSON.stringify(flow.values)}</div>
      <div data-testid="errors">{JSON.stringify(flow.errors)}</div>
      <button data-testid="next-btn" onClick={flow.next}>
        Next
      </button>
      <button data-testid="back-btn" onClick={flow.back}>
        Back
      </button>
      <button
        data-testid="set-values-btn"
        onClick={() => flow.setValues({ firstName: 'John' })}
      >
        Set Values
      </button>
      <button data-testid="validate-btn" onClick={flow.validateCurrentStep}>
        Validate
      </button>
    </div>
  )
}

describe('FormFlowProvider', () => {
  it('should render children without errors', () => {
    const flow = createTestFlow()

    render(
      <FormFlowProvider flow={flow}>
        <div data-testid="child">Child Content</div>
      </FormFlowProvider>
    )

    expect(screen.getByTestId('child')).toHaveTextContent('Child Content')
  })

  it('should throw when hook is used outside provider', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})

    function BadComponent() {
      const flow = useFormFlow<TestFlow>()
      return <div>{flow.currentStep}</div>
    }

    expect(() => render(<BadComponent />)).toThrow('useFormFlow needs a flow')

    consoleError.mockRestore()
  })
})

describe('useFormFlow', () => {
  it('should read initial state from the flow', () => {
    const flow = createTestFlow()

    render(
      <FormFlowProvider flow={flow}>
        <TestComponent />
      </FormFlowProvider>
    )

    expect(screen.getByTestId('current-step')).toHaveTextContent('personal')
    expect(screen.getByTestId('is-dirty')).toHaveTextContent('clean')
    expect(screen.getByTestId('can-next')).toHaveTextContent('yes')
    expect(screen.getByTestId('can-back')).toHaveTextContent('no')
  })

  it('should update state when next is called on a valid step', async () => {
    const flow = createTestFlow()

    render(
      <FormFlowProvider flow={flow}>
        <TestComponent />
      </FormFlowProvider>
    )
    act(() => {
      flow.setValues({ firstName: 'Ada', lastName: 'Lovelace' })
    })

    await click('next-btn')

    await vi.waitFor(() => {
      expect(screen.getByTestId('current-step')).toHaveTextContent('contact')
    })
    expect(screen.getByTestId('can-next')).toHaveTextContent('no')
    expect(screen.getByTestId('can-back')).toHaveTextContent('yes')
  })

  it('should stay on an invalid step and show its errors when next is called', async () => {
    const flow = createTestFlow()

    render(
      <FormFlowProvider flow={flow}>
        <TestComponent />
      </FormFlowProvider>
    )

    await click('next-btn')

    await vi.waitFor(() => {
      expect(screen.getByTestId('errors')).toHaveTextContent('firstName')
    })
    expect(screen.getByTestId('current-step')).toHaveTextContent('personal')
  })

  it('should update state when back is called', async () => {
    const flow = createTestFlow()

    render(
      <FormFlowProvider flow={flow}>
        <TestComponent />
      </FormFlowProvider>
    )

    await click('next-btn')
    await click('back-btn')

    expect(screen.getByTestId('current-step')).toHaveTextContent('personal')
  })

  it('should set values and mark dirty', async () => {
    const flow = createTestFlow()

    render(
      <FormFlowProvider flow={flow}>
        <TestComponent />
      </FormFlowProvider>
    )

    await click('set-values-btn')

    expect(screen.getByTestId('is-dirty')).toHaveTextContent('dirty')
    expect(screen.getByTestId('values')).toHaveTextContent('"firstName":"John"')
  })

  it('should validate current step and show errors', async () => {
    const flow = createTestFlow()

    render(
      <FormFlowProvider flow={flow}>
        <TestComponent />
      </FormFlowProvider>
    )

    await click('validate-btn')

    await vi.waitFor(() => {
      expect(screen.getByTestId('errors')).toHaveTextContent('firstName')
    })
  })
})

describe('useStepFields', () => {
  function StepFieldsComponent() {
    const personal = useStepFields('personal')
    const contact = useStepFields('contact')

    return (
      <div>
        <div data-testid="personal-fields">{personal.fields.join(',')}</div>
        <div data-testid="personal-current">
          {personal.isCurrent ? 'yes' : 'no'}
        </div>
        <div data-testid="personal-visited">
          {personal.isVisited ? 'yes' : 'no'}
        </div>
        <div data-testid="contact-fields">{contact.fields.join(',')}</div>
        <div data-testid="contact-current">
          {contact.isCurrent ? 'yes' : 'no'}
        </div>
      </div>
    )
  }

  it('should return step fields and status', () => {
    const flow = createTestFlow()

    render(
      <FormFlowProvider flow={flow}>
        <StepFieldsComponent />
      </FormFlowProvider>
    )

    expect(screen.getByTestId('personal-fields')).toHaveTextContent(
      'firstName,lastName'
    )
    expect(screen.getByTestId('personal-current')).toHaveTextContent('yes')
    expect(screen.getByTestId('personal-visited')).toHaveTextContent('yes')
    expect(screen.getByTestId('contact-fields')).toHaveTextContent('email')
    expect(screen.getByTestId('contact-current')).toHaveTextContent('no')
  })

  it('should report whether a branched step is active', () => {
    const flow = createFormFlow({
      schema: TestSchema,
      steps: {
        personal: ['firstName', 'lastName'],
        contact: {
          fields: ['email'],
          when: (values) => values.firstName !== 'Solo',
        },
      },
    })

    function ActiveComponent() {
      const contact = useStepFields('contact')
      return (
        <div data-testid="contact-active">
          {contact.isActive ? 'yes' : 'no'}
        </div>
      )
    }

    render(
      <FormFlowProvider flow={flow}>
        <ActiveComponent />
      </FormFlowProvider>
    )
    expect(screen.getByTestId('contact-active')).toHaveTextContent('yes')

    act(() => {
      flow.setValues({ firstName: 'Solo' })
    })
    expect(screen.getByTestId('contact-active')).toHaveTextContent('no')
  })
})

describe('usePersistedDraft', () => {
  const savedDraft: DraftSnapshot = {
    version: 1,
    step: 'contact',
    values: { firstName: 'Saved', lastName: 'User' },
    updatedAt: 1000,
  }

  function DraftComponent() {
    const draft = usePersistedDraft()
    const { values, currentStep, reset } = useFormFlow<TestFlow>()

    return (
      <div>
        <div data-testid="draft-status">{draft.draftStatus}</div>
        <div data-testid="has-pending">
          {draft.hasPendingDraft ? 'yes' : 'no'}
        </div>
        <div data-testid="last-saved">{String(draft.lastSavedAt)}</div>
        <div data-testid="draft-values">{JSON.stringify(values)}</div>
        <div data-testid="draft-step">{currentStep}</div>
        <button data-testid="restore-draft" onClick={draft.restoreDraft}>
          Restore
        </button>
        <button
          data-testid="discard-draft"
          onClick={() => void draft.discardDraft()}
        >
          Discard
        </button>
        <button data-testid="reset" onClick={reset}>
          Reset
        </button>
      </div>
    )
  }

  it('should load and restore the draft when the provider mounts', async () => {
    const flow = createTestFlow({ storage: memoryDraft(savedDraft) })

    await renderAndHydrate(
      <FormFlowProvider flow={flow}>
        <DraftComponent />
      </FormFlowProvider>
    )

    await vi.waitFor(() => {
      expect(screen.getByTestId('draft-status')).toHaveTextContent('ready')
    })
    expect(screen.getByTestId('draft-values')).toHaveTextContent(
      '"firstName":"Saved"'
    )
    expect(screen.getByTestId('draft-step')).toHaveTextContent('contact')
  })

  it('should wait for restoreDraft in prompt mode', async () => {
    const flow = createTestFlow({
      storage: memoryDraft(savedDraft),
      restore: 'prompt',
    })

    await renderAndHydrate(
      <FormFlowProvider flow={flow}>
        <DraftComponent />
      </FormFlowProvider>
    )

    await vi.waitFor(() => {
      expect(screen.getByTestId('has-pending')).toHaveTextContent('yes')
    })
    expect(screen.getByTestId('draft-values')).toHaveTextContent('{}')

    await click('restore-draft')

    expect(screen.getByTestId('has-pending')).toHaveTextContent('no')
    expect(screen.getByTestId('draft-values')).toHaveTextContent(
      '"firstName":"Saved"'
    )
  })

  it('should delete the draft on discard', async () => {
    const storage = memoryDraft(savedDraft)
    const flow = createTestFlow({ storage, restore: 'prompt' })

    await renderAndHydrate(
      <FormFlowProvider flow={flow}>
        <DraftComponent />
      </FormFlowProvider>
    )
    await vi.waitFor(() => {
      expect(screen.getByTestId('has-pending')).toHaveTextContent('yes')
    })

    await click('discard-draft')

    expect(storage.current()).toBeNull()
    expect(screen.getByTestId('has-pending')).toHaveTextContent('no')
  })

  it('should report when the draft was saved', async () => {
    const storage = memoryDraft()
    const flow = createTestFlow({ storage, debounceMs: 0 })

    await renderAndHydrate(
      <FormFlowProvider flow={flow}>
        <DraftComponent />
      </FormFlowProvider>
    )
    await vi.waitFor(() => {
      expect(screen.getByTestId('draft-status')).toHaveTextContent('ready')
    })

    await act(async () => {
      flow.setValues({ firstName: 'Ada' })
      // Let the 0 ms debounce fire, then wait for the save it started.
      await new Promise((resolve) => setTimeout(resolve, 5))
      await flow.flushDraft()
    })

    expect(screen.getByTestId('last-saved')).not.toHaveTextContent('null')
    expect(storage.current()?.values).toEqual({ firstName: 'Ada' })
  })

  it('should clear values, step and draft on reset', async () => {
    const storage = memoryDraft(savedDraft)
    const flow = createTestFlow({ storage })

    await renderAndHydrate(
      <FormFlowProvider flow={flow}>
        <DraftComponent />
      </FormFlowProvider>
    )
    await vi.waitFor(() => {
      expect(screen.getByTestId('draft-step')).toHaveTextContent('contact')
    })

    await click('reset')
    await act(() => flow.flushDraft())

    expect(screen.getByTestId('draft-values')).toHaveTextContent('{}')
    expect(screen.getByTestId('draft-step')).toHaveTextContent('personal')
    expect(storage.current()).toBeNull()
  })

  it('should stay idle without drafts configured', () => {
    render(
      <FormFlowProvider flow={createTestFlow()}>
        <DraftComponent />
      </FormFlowProvider>
    )

    expect(screen.getByTestId('draft-status')).toHaveTextContent('idle')
    expect(screen.getByTestId('has-pending')).toHaveTextContent('no')
  })
})

describe('hook composition', () => {
  function ComposedComponent() {
    const flow = useFormFlow<TestFlow>()
    const personal = useStepFields('personal')

    return (
      <div>
        <div data-testid="step">{flow.currentStep}</div>
        <div data-testid="fields">{personal.fields.join(',')}</div>
        <button data-testid="next" onClick={flow.next}>
          Next
        </button>
      </div>
    )
  }

  it('should work when multiple hooks are used together', async () => {
    const flow = createTestFlow()

    render(
      <FormFlowProvider flow={flow}>
        <ComposedComponent />
      </FormFlowProvider>
    )

    expect(screen.getByTestId('step')).toHaveTextContent('personal')
    expect(screen.getByTestId('fields')).toHaveTextContent('firstName,lastName')
    act(() => {
      flow.setValues({ firstName: 'Ada', lastName: 'Lovelace' })
    })

    await click('next')

    await vi.waitFor(() => {
      expect(screen.getByTestId('step')).toHaveTextContent('contact')
    })
    expect(screen.getByTestId('fields')).toHaveTextContent('firstName,lastName')
  })
})

describe('useFormFlow submit', () => {
  function SubmitComponent() {
    const flow = useFormFlow<TestFlow>()

    return (
      <div>
        <div data-testid="is-submitting">
          {flow.isSubmitting ? 'submitting' : 'idle'}
        </div>
        <div data-testid="data">{JSON.stringify(flow.data)}</div>
        <div data-testid="submit-error">
          {flow.submitError ? flow.submitError.message : 'none'}
        </div>
        <div data-testid="is-dirty">{flow.isDirty ? 'dirty' : 'clean'}</div>
        <button
          data-testid="set-values-btn"
          onClick={() =>
            flow.setValues({
              firstName: 'John',
              lastName: 'Doe',
              email: 'john@example.com',
            })
          }
        >
          Set Values
        </button>
        <button data-testid="submit-btn" onClick={() => flow.submit()}>
          Submit
        </button>
      </div>
    )
  }

  it('should call mutation and show data on successful submit', async () => {
    const mockMutation = vi.fn().mockResolvedValue({ id: '123' })

    const flow = createFormFlow({
      schema: TestSchema,
      steps: {
        personal: ['firstName', 'lastName'],
        contact: ['email'],
      },
      mutation: mockMutation,
    })

    render(
      <FormFlowProvider flow={flow}>
        <SubmitComponent />
      </FormFlowProvider>
    )

    await click('set-values-btn')
    await click('submit-btn')

    await vi.waitFor(() => {
      expect(screen.getByTestId('is-submitting')).toHaveTextContent('idle')
      expect(screen.getByTestId('data')).toHaveTextContent('"id":"123"')
      expect(screen.getByTestId('is-dirty')).toHaveTextContent('clean')
    })

    expect(mockMutation).toHaveBeenCalledWith({
      firstName: 'John',
      lastName: 'Doe',
      email: 'john@example.com',
    })
  })

  it('should show error on failed submit', async () => {
    const mockMutation = vi.fn().mockRejectedValue(new Error('Server error'))

    const flow = createFormFlow({
      schema: TestSchema,
      steps: {
        personal: ['firstName'],
      },
      mutation: mockMutation,
    })

    render(
      <FormFlowProvider flow={flow}>
        <SubmitComponent />
      </FormFlowProvider>
    )

    await click('set-values-btn')
    await click('submit-btn')

    await vi.waitFor(() => {
      expect(screen.getByTestId('submit-error')).toHaveTextContent(
        'Server error'
      )
      expect(screen.getByTestId('is-dirty')).toHaveTextContent('dirty')
    })
  })

  it('should not submit when validation fails', async () => {
    const mockMutation = vi.fn().mockResolvedValue({ id: '123' })

    const flow = createFormFlow({
      schema: TestSchema,
      steps: {
        personal: ['firstName'],
      },
      mutation: mockMutation,
    })

    render(
      <FormFlowProvider flow={flow}>
        <SubmitComponent />
      </FormFlowProvider>
    )

    await click('submit-btn')

    await vi.waitFor(() => {
      expect(mockMutation).not.toHaveBeenCalled()
      expect(screen.getByTestId('is-submitting')).toHaveTextContent('idle')
    })
  })
})

describe('useFormFlow typing', () => {
  it('should type state and actions from typeof flow', () => {
    type Return = UseFormFlowReturnOf<TestFlow>
    expectTypeOf<Return['values']>().toEqualTypeOf<Partial<TestData>>()
    expectTypeOf<Return['currentStep']>().toEqualTypeOf<
      'personal' | 'contact'
    >()
    expectTypeOf<Return['goTo']>()
      .parameter(0)
      .toEqualTypeOf<'personal' | 'contact'>()
    expectTypeOf<Return['setValues']>()
      .parameter(0)
      .toEqualTypeOf<Partial<TestData>>()
  })

  it('should type data from the submit target', () => {
    const submitFlow = createFormFlow({
      schema: TestSchema,
      steps: { all: ['firstName', 'lastName', 'email'] },
      mutation: async () => ({ id: 1 }),
    })
    expect(submitFlow.stepNames).toEqual(['all'])
    type Return = UseFormFlowReturnOf<typeof submitFlow>
    expectTypeOf<Return['data']>().toEqualTypeOf<{ id: number } | null>()
    expectTypeOf<Return['submit']>().returns.resolves.toEqualTypeOf<{
      id: number
    } | null>()
  })

  it('should not accept a values type in place of a flow type', () => {
    expectTypeOf<TestData>().not.toMatchTypeOf<AnyFormFlow>()
    expectTypeOf<TestFlow>().toMatchTypeOf<AnyFormFlow>()
  })

  it('should type useStepFields step names from the flow', () => {
    expectTypeOf(useStepFields<TestFlow>)
      .parameter(0)
      .toEqualTypeOf<'personal' | 'contact'>()
  })
})

describe('useFormFlow with a flow argument', () => {
  it('should work without a provider', () => {
    const flow = createTestFlow()

    function Standalone() {
      const { currentStep } = useFormFlow(flow)
      return <div data-testid="standalone-step">{currentStep}</div>
    }

    render(<Standalone />)

    expect(screen.getByTestId('standalone-step')).toHaveTextContent('personal')
  })
})

describe('useFormFlow with a selector', () => {
  it('should re-render only when the selected slice changes', () => {
    const flow = createTestFlow()
    const onRender = vi.fn()

    function FirstName() {
      const firstName = useFormFlow(flow, (state) => state.values.firstName)
      expectTypeOf(firstName).toEqualTypeOf<string | undefined>()
      return <div data-testid="first-name">{firstName ?? ''}</div>
    }

    render(
      <Profiler id="first-name" onRender={onRender}>
        <FirstName />
      </Profiler>
    )
    const initialRenders = onRender.mock.calls.length

    act(() => {
      flow.setValues({ lastName: 'Lovelace' })
    })
    expect(onRender).toHaveBeenCalledTimes(initialRenders)

    act(() => {
      flow.setValues({ firstName: 'Ada' })
    })
    expect(onRender).toHaveBeenCalledTimes(initialRenders + 1)
    expect(screen.getByTestId('first-name')).toHaveTextContent('Ada')
  })

  it('should keep an inline object selector stable when its fields are unchanged', () => {
    const flow = createTestFlow()
    const onRender = vi.fn()

    function Progress() {
      const progress = useFormFlow(flow, (state) => ({
        step: state.currentStep,
        visited: state.visitedSteps.length,
      }))
      return (
        <div data-testid="progress">
          {progress.step}:{progress.visited}
        </div>
      )
    }

    render(
      <Profiler id="progress" onRender={onRender}>
        <Progress />
      </Profiler>
    )
    const initialRenders = onRender.mock.calls.length

    act(() => {
      flow.setValues({ firstName: 'Ada' })
    })

    expect(onRender).toHaveBeenCalledTimes(initialRenders)
    expect(screen.getByTestId('progress')).toHaveTextContent('personal:1')
  })
})

describe('re-render scope', () => {
  it('should not re-render useStepFields when only values change', () => {
    const flow = createTestFlow()
    const onRender = vi.fn()

    function ContactDot() {
      const contact = useStepFields<TestFlow>('contact')
      return (
        <div data-testid="contact-dot">{contact.isCurrent ? 'on' : 'off'}</div>
      )
    }

    render(
      <FormFlowProvider flow={flow}>
        <Profiler id="contact-dot" onRender={onRender}>
          <ContactDot />
        </Profiler>
      </FormFlowProvider>
    )
    const initialRenders = onRender.mock.calls.length

    act(() => {
      flow.setValues({ firstName: 'Ada' })
    })

    expect(onRender).toHaveBeenCalledTimes(initialRenders)
  })
})

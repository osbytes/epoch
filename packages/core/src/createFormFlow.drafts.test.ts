import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { z } from 'zod'
import { createFormFlow } from './createFormFlow'
import { memoryDraft } from './drafts/memoryDraft'
import type { DraftSnapshot, DraftsConfig, DraftStorage } from './drafts/types'

const TestSchema = z.object({
  firstName: z.string().min(1),
  lastName: z.string().min(1),
  email: z.string().email(),
})

function createDraftFlow(drafts: DraftsConfig) {
  return createFormFlow({
    schema: TestSchema,
    steps: {
      personal: ['firstName', 'lastName'],
      contact: ['email'],
      review: [],
    },
    validateOnNext: false,
    drafts,
  })
}

function snapshot(overrides: Partial<DraftSnapshot> = {}): DraftSnapshot {
  return {
    version: 1,
    step: 'contact',
    values: { firstName: 'Ada', lastName: 'Lovelace' },
    updatedAt: 1,
    ...overrides,
  }
}

describe('createFormFlow drafts', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  describe('hydrate', () => {
    it('should not load anything until hydrate is called', () => {
      const storage = memoryDraft(snapshot())
      const load = vi.spyOn(storage, 'load')

      const flow = createDraftFlow({ storage })

      expect(load).not.toHaveBeenCalled()
      expect(flow.store.getState().draftStatus).toBe('idle')
    })

    it('should restore values and the step the user was on', async () => {
      const flow = createDraftFlow({ storage: memoryDraft(snapshot()) })

      await flow.hydrate()

      const state = flow.store.getState()
      expect(state.values).toEqual({ firstName: 'Ada', lastName: 'Lovelace' })
      expect(state.currentStep).toBe('contact')
      expect(state.visitedSteps).toEqual(['personal', 'contact'])
      expect(state.isDirty).toBe(false)
      expect(state.draftStatus).toBe('ready')
      expect(state.status).toBe('idle')
    })

    it('should drop fields the flow does not know', async () => {
      const flow = createDraftFlow({
        storage: memoryDraft(
          snapshot({ values: { firstName: 'Ada', password: 'secret' } })
        ),
      })

      await flow.hydrate()

      expect(flow.store.getState().values).toEqual({ firstName: 'Ada' })
    })

    it('should fall back to the first step when the saved step is unknown', async () => {
      const flow = createDraftFlow({
        storage: memoryDraft(snapshot({ step: 'removed-step' })),
      })

      await flow.hydrate()

      expect(flow.store.getState().currentStep).toBe('personal')
    })

    it('should report hydrating while the draft loads', async () => {
      const flow = createDraftFlow({ storage: memoryDraft(snapshot()) })

      const loading = flow.hydrate()
      expect(flow.store.getState().status).toBe('hydrating')
      expect(flow.store.getState().draftStatus).toBe('loading')
      await loading

      expect(flow.store.getState().status).toBe('idle')
    })

    it('should load only once', async () => {
      const storage = memoryDraft(snapshot())
      const load = vi.spyOn(storage, 'load')
      const flow = createDraftFlow({ storage })

      await Promise.all([flow.hydrate(), flow.hydrate()])
      await flow.hydrate()

      expect(load).toHaveBeenCalledTimes(1)
    })

    it('should resolve immediately when drafts are off', async () => {
      const flow = createFormFlow({
        schema: TestSchema,
        steps: { personal: ['firstName'] },
      })

      await expect(flow.hydrate()).resolves.toBeUndefined()
      expect(flow.store.getState().draftStatus).toBe('idle')
    })
  })

  describe('versions', () => {
    it('should discard and delete a draft from another version', async () => {
      const storage = memoryDraft(snapshot({ version: 1 }))
      const flow = createDraftFlow({ storage, version: 2 })

      await flow.hydrate()

      expect(flow.store.getState().values).toEqual({})
      expect(storage.current()).toBeNull()
    })

    it('should migrate an older draft', async () => {
      const storage = memoryDraft(
        snapshot({ version: 1, values: { fullName: 'Ada Lovelace' } })
      )
      const migrate = vi.fn((values: Record<string, unknown>) => {
        const [firstName, lastName] = String(values['fullName']).split(' ')
        return { firstName, lastName }
      })
      const flow = createDraftFlow({ storage, version: 2, migrate })

      await flow.hydrate()

      expect(migrate).toHaveBeenCalledWith({ fullName: 'Ada Lovelace' }, 1)
      expect(flow.store.getState().values).toEqual({
        firstName: 'Ada',
        lastName: 'Lovelace',
      })
    })

    it('should discard the draft when migrate returns null', async () => {
      const storage = memoryDraft(snapshot({ version: 1 }))
      const flow = createDraftFlow({ storage, version: 2, migrate: () => null })

      await flow.hydrate()

      expect(flow.store.getState().values).toEqual({})
      expect(storage.current()).toBeNull()
    })
  })

  describe('prompt restore', () => {
    it('should keep the draft pending until restoreDraft is called', async () => {
      const flow = createDraftFlow({
        storage: memoryDraft(snapshot()),
        restore: 'prompt',
      })

      await flow.hydrate()
      expect(flow.store.getState().values).toEqual({})
      expect(flow.store.getState().pendingDraft).toEqual(snapshot())

      flow.restoreDraft()

      expect(flow.store.getState().values).toEqual({
        firstName: 'Ada',
        lastName: 'Lovelace',
      })
      expect(flow.store.getState().currentStep).toBe('contact')
      expect(flow.store.getState().pendingDraft).toBeNull()
    })

    it('should not re-save a draft restored from the prompt', async () => {
      const storage = memoryDraft(snapshot())
      const save = vi.spyOn(storage, 'save')
      const flow = createDraftFlow({ storage, restore: 'prompt' })
      await flow.hydrate()

      flow.restoreDraft()
      await vi.advanceTimersByTimeAsync(2000)

      expect(save).not.toHaveBeenCalled()
    })

    it('should do nothing on restoreDraft without a pending draft', async () => {
      const flow = createDraftFlow({
        storage: memoryDraft(),
        restore: 'prompt',
      })
      await flow.hydrate()

      flow.restoreDraft()

      expect(flow.store.getState().values).toEqual({})
    })

    it('should delete the draft on discardDraft', async () => {
      const storage = memoryDraft(snapshot())
      const flow = createDraftFlow({ storage, restore: 'prompt' })
      await flow.hydrate()

      await flow.discardDraft()

      expect(flow.store.getState().pendingDraft).toBeNull()
      expect(storage.current()).toBeNull()
    })
  })

  describe('saving', () => {
    it('should save values and step after the debounce', async () => {
      const storage = memoryDraft()
      const flow = createDraftFlow({ storage, debounceMs: 500 })
      await flow.hydrate()
      vi.setSystemTime(42)

      flow.setValues({ firstName: 'Grace' })
      await flow.next()
      expect(storage.current()).toBeNull()
      await vi.advanceTimersByTimeAsync(500)

      expect(storage.current()).toEqual({
        version: 1,
        step: 'contact',
        values: { firstName: 'Grace' },
        // Taken when the save fires, after the 500 ms debounce.
        updatedAt: 542,
      })
      expect(flow.store.getState().lastSavedAt).toBe(542)
      expect(flow.store.getState().draftStatus).toBe('ready')
    })

    it('should not save before the draft has loaded', async () => {
      const storage = memoryDraft(snapshot())
      const save = vi.spyOn(storage, 'save')
      const flow = createDraftFlow({ storage })

      flow.setValues({ firstName: 'Typed before load' })
      await vi.advanceTimersByTimeAsync(2000)

      expect(save).not.toHaveBeenCalled()
      expect(storage.current()).toEqual(snapshot())
    })

    it('should not re-save the draft it just restored', async () => {
      const storage = memoryDraft(snapshot())
      const save = vi.spyOn(storage, 'save')
      const flow = createDraftFlow({ storage })

      await flow.hydrate()
      await vi.advanceTimersByTimeAsync(2000)

      expect(save).not.toHaveBeenCalled()
      expect(flow.store.getState().values).toEqual(snapshot().values)
    })

    it('should not save when only errors or status change', async () => {
      const storage = memoryDraft()
      const save = vi.spyOn(storage, 'save')
      const flow = createDraftFlow({ storage })
      await flow.hydrate()

      await flow.validateCurrentStep()
      await vi.advanceTimersByTimeAsync(2000)

      expect(save).not.toHaveBeenCalled()
    })

    it('should save immediately on flushDraft', async () => {
      const storage = memoryDraft()
      const flow = createDraftFlow({ storage })
      await flow.hydrate()

      flow.setValues({ firstName: 'Ada' })
      await flow.flushDraft()

      expect(storage.current()?.values).toEqual({ firstName: 'Ada' })
    })

    it('should report a failed save and keep the form usable', async () => {
      const storage: DraftStorage = {
        load: async () => null,
        save: async () => {
          throw new Error('Server unavailable')
        },
        clear: async () => undefined,
      }
      const flow = createDraftFlow({ storage })
      await flow.hydrate()

      flow.setValues({ firstName: 'Ada' })
      await flow.flushDraft()

      expect(flow.store.getState().draftStatus).toBe('error')
      expect(flow.store.getState().draftError?.message).toBe(
        'Server unavailable'
      )
      expect(flow.store.getState().values).toEqual({ firstName: 'Ada' })
    })

    it('should keep saving off and allow a retry when loading fails', async () => {
      let failures = 1
      const backing = memoryDraft(snapshot())
      const storage: DraftStorage = {
        ...backing,
        load: async () => {
          if (failures-- > 0) throw new Error('Offline')
          return backing.load()
        },
      }
      const save = vi.spyOn(storage, 'save')
      const flow = createDraftFlow({ storage })

      await flow.hydrate()
      expect(flow.store.getState().draftStatus).toBe('error')
      flow.setValues({ firstName: 'Typed while offline' })
      await vi.advanceTimersByTimeAsync(2000)
      expect(save).not.toHaveBeenCalled()

      await flow.hydrate()
      expect(flow.store.getState().draftStatus).toBe('ready')
      expect(flow.store.getState().values).toEqual(snapshot().values)
    })
  })

  describe('reset', () => {
    it('should clear the form and the saved draft', async () => {
      const storage = memoryDraft()
      const flow = createDraftFlow({ storage })
      await flow.hydrate()
      flow.setValues({ firstName: 'Ada' })
      await flow.flushDraft()

      flow.reset()
      await vi.advanceTimersByTimeAsync(2000)

      const state = flow.store.getState()
      expect(state.values).toEqual({})
      expect(state.currentStep).toBe('personal')
      expect(state.draftStatus).toBe('ready')
      expect(storage.current()).toBeNull()
    })
  })

  describe('two devices', () => {
    it('should resume on a second flow sharing the same storage', async () => {
      const storage = memoryDraft()
      const laptop = createDraftFlow({ storage })
      await laptop.hydrate()
      laptop.setValues({ firstName: 'Ada', lastName: 'Lovelace' })
      await laptop.next()
      await laptop.flushDraft()

      const phone = createDraftFlow({ storage })
      await phone.hydrate()

      expect(phone.store.getState().currentStep).toBe('contact')
      expect(phone.store.getState().values).toEqual({
        firstName: 'Ada',
        lastName: 'Lovelace',
      })
    })
  })
})

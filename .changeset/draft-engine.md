---
'@epochflow/core': minor
'@epochflow/react': minor
---

Draft engine with pluggable storage (breaking).

- Replace `persist` with `drafts: { storage, version?, migrate?, restore?, debounceMs? }`. Drafts save the values **and the current step**, and restore both.
- `DraftStorage` is async (`load`, `save`, `clear`), so drafts can live on a server. Built in: `localStorageDraft({ key })` (safe without `localStorage`) and `memoryDraft()`.
- Versioned drafts: older versions go through `migrate` or are discarded.
- `restore: 'prompt'` keeps a loaded draft in `pendingDraft` until `restoreDraft()` or `discardDraft()`.
- Saving starts only after the draft has loaded, so an empty form never overwrites a saved draft; a failed load keeps saving off until `hydrate()` succeeds.
- New state: `draftStatus`, `pendingDraft`, `lastSavedAt`, `draftError`. New methods: `restoreDraft()`, `discardDraft()`, `flushDraft()`. `hydrate()` now returns a promise.
- `usePersistedDraft` now returns the draft state plus `restoreDraft`, `discardDraft` and `flushDraft`. Removed `createPersistEngine`, `PersistEngine`, `flow.persistEngine`, and the hook's `hasDraft`, `shouldShowRestorePrompt`, `saveDraft` and `clearDraft`.

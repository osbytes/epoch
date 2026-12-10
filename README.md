# Epoch Flow

<p align="center">
  <img
    src="docs/public/logo.svg"
    alt="Epoch Flow — multi-step form flow"
    width="160"
    height="160"
  />
</p>

> Multi-step forms that save progress on your server, typed end to end, for React + tRPC.

<!-- Org set to osbytes -->
[![CI](https://github.com/osbytes/epoch/actions/workflows/ci.yml/badge.svg)](https://github.com/osbytes/epoch/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/@epochflow/core)](https://www.npmjs.com/package/@epochflow/core)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

Epoch Flow is a small, headless library for multi-step forms. It takes your schema (Zod, Valibot, ArkType) and your tRPC API, and gives you guarded step navigation, per-step validation, drafts that follow the user across devices, and a typed submit, without replacing either.

## Features

- **Guarded navigation** — `next` / `back` / `goTo` validate before moving, so users can't skip unfinished steps
- **Branching steps** — `when: (values) => ...` hides a step; navigation and submit skip it
- **Per-step validation** — Any [Standard Schema](https://standardschema.dev) (Zod 3.24+ or 4, Valibot, ArkType), checked only for the current step's fields, plus optional async step checks (`validate`) such as "is this slug taken?"
- **Drafts** — Saves values and the current step (debounced) to `localStorage` or your own storage; resumes where the user left off, with versioning and an optional restore prompt
- **Typed tRPC mutations** — `submitTo: trpc.workspace.create`: the schema output must fit the procedure's input, and the result is typed
- **Server drafts** — `@epochflow/trpc` keeps drafts on your server, per user, so people can resume on another device
- **Headless by design** — Bring your own UI; zero styling opinions
- **Typed from the schema** — values, step names and the submit result are inferred; `goTo('reveiw')` is a type error
- **Framework-agnostic core** — Plain TypeScript store and navigation; React bindings in a separate package, with selectors to limit re-renders
- **Lightweight** — about 5 KB gzipped for core and React bindings, about 1 KB for `@epochflow/trpc`, no runtime dependencies

## Install

```bash
npm install @epochflow/react zod react react-dom
# or
pnpm add @epochflow/react zod react react-dom
```

> `@epochflow/core` is included automatically as a dependency of `@epochflow/react`.

For drafts saved on your server with tRPC v11, also install:

```bash
pnpm add @epochflow/trpc @trpc/server @trpc/client
```

Submitting to a tRPC mutation (`submitTo`) works without `@epochflow/trpc`.

## Compatibility

| Package         | Supported versions |
|-----------------|--------------------|
| React           | `^18.0.0 \| ^19.0.0` |
| React DOM       | `^18.0.0 \| ^19.0.0` |
| Validator       | Any [Standard Schema](https://standardschema.dev): Zod `^3.24` or `^4`, Valibot, ArkType |
| tRPC            | `submitTo`: any version with `mutate`; `@epochflow/trpc`: `^11.0.0` |

> **React Server Components (RSC):** Epoch Flow is currently client-only. It works inside `"use client"` boundaries in Next.js App Router.

## 30-Second Example

```tsx
import { z } from 'zod'
import { createFormFlow, localStorageDraft } from '@epochflow/core'
import { FormFlowProvider, useFormFlow } from '@epochflow/react'

const LeadSchema = z.object({
  firstName: z.string().min(1),
  lastName: z.string().min(1),
  email: z.string().email(),
})

const flow = createFormFlow({
  schema: LeadSchema,
  steps: {
    personal: ['firstName', 'lastName'],
    contact: ['email'],
  },
  drafts: { storage: localStorageDraft({ key: 'lead-draft' }) },
  mutation: async (data) => {
    const response = await fetch('/api/leads', {
      method: 'POST',
      body: JSON.stringify(data),
    })
    return response.json()
  },
})

function PersonalStep() {
  const { values, errors, setValues, next } = useFormFlow<typeof flow>()

  function handleNext() {
    // Validates this step and only moves on when it passes.
    void next()
  }

  return (
    <>
      <input
        value={values.firstName ?? ''}
        onChange={(event) => setValues({ firstName: event.target.value })}
      />
      {errors.firstName && <span>{errors.firstName}</span>}
      <button onClick={handleNext}>Next</button>
    </>
  )
}

function App() {
  return (
    <FormFlowProvider flow={flow}>
      <PersonalStep />
    </FormFlowProvider>
  )
}
```

## What about React Hook Form?

Epoch Flow provides its own lightweight controlled-state form handling (`values` / `setValues`). You can use it **alongside** React Hook Form if you prefer — for example, using RHF inside individual steps for advanced field-level validation — but **React Hook Form is not required**.

## Packages

| Package | Purpose | Install |
|---------|---------|---------|
| `@epochflow/core` | Framework-agnostic store, navigation, validation and drafts | Included with `@epochflow/react` |
| `@epochflow/react` | React provider, hooks (`useFormFlow`, `useStepFields`, `usePersistedDraft`) | `npm i @epochflow/react` |
| `@epochflow/trpc` | Server drafts over tRPC v11 (`createDraftRouter`, `trpcDraftStorage`) | `npm i @epochflow/trpc` |

## Compared to...

| Tool | What it does | How Epoch Flow differs |
|------|-------------|---------------------|
| **React Hook Form** | Performant form validation with uncontrolled inputs | Epoch Flow focuses on multi-step orchestration, persistence, and tRPC submission — not field-level performance. Use both together if you like. |
| **[Wizzard](https://github.com/ZizzX/wizzard-packages)** | Modular headless wizard engine with multiple framework bindings | Epoch Flow is smaller and more opinionated: one factory (`createFormFlow`), any Standard Schema validator, typed tRPC submits, and drafts kept on your server. |
| **Rolling your own** | `useReducer` + `zodResolver` + `localStorage` | Epoch Flow saves you from writing and maintaining the same glue code in every project, including the tricky parts of server drafts: not overwriting a saved draft with an empty form, newest-wins across devices, versioning. |

## Demo

A polished SaaS onboarding wizard lives in `apps/demo/`. It showcases:

- A real tRPC v11 API served by the Vite dev server (`apps/demo/server/`)
- Server drafts: refresh, or open the "continue on another device" link elsewhere, and pick up on the same step
- Per-step validation, including a server-side check that the URL slug is free
- A branching step: teams of 1-5 skip the invite step
- A step indicator that can't skip unfinished steps
- Typed submit to `trpc.workspace.create`
- Mobile-responsive layout

```bash
pnpm build          # the demo uses the built packages
cd apps/demo
pnpm dev            # http://localhost:3000
pnpm test:e2e       # Playwright; PLAYWRIGHT_CHANNEL=chrome uses your installed Chrome
```

## Documentation

- **Docs site** — Run locally with `pnpm docs:dev`. When published to GitHub Pages from this repo, the site is served under the `/epoch/` base path (see `docs/.vitepress/config.mts`).
- [Getting Started](./docs/getting-started.md) — Step-by-step tutorial
- [API Reference](./docs/api-reference.md) — Complete API documentation
- [Examples](./docs/examples.md) — Common patterns and recipes
- [Architecture](./docs/architecture.md) — How it works under the hood
- [Contributing](./CONTRIBUTING.md) — Development workflow
- [Changelog](./CHANGELOG.md) — Release history (per-package via Changesets)
- [Security](./SECURITY.md) — Vulnerability disclosure
- [Code of Conduct](./CODE_OF_CONDUCT.md) — Community guidelines

## License

MIT © Epoch Flow Contributors
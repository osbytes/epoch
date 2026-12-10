# @epochflow/react

> React hooks and provider for Epoch Flow multi-step form flows.

## Install

```bash
npm install @epochflow/react zod react react-dom
# or
pnpm add @epochflow/react zod react react-dom
```

`@epochflow/core` is included automatically.

## Usage

```tsx
import { createFormFlow } from '@epochflow/core'
import { FormFlowProvider, useFormFlow } from '@epochflow/react'

const flow = createFormFlow({
  schema: MySchema,
  steps: { step1: ['field1'], step2: ['field2'] },
})

function App() {
  return (
    <FormFlowProvider flow={flow}>
      <MyStep />
    </FormFlowProvider>
  )
}

function MyStep() {
  // Typed from the flow: values, step names, submit result.
  const { values, setValues, next } = useFormFlow<typeof flow>()
  // Or only a slice, re-rendering only when it changes:
  const field1 = useFormFlow(flow, (state) => state.values.field1)
  // ...
}
```

## What about React Hook Form?

Epoch Flow provides its own lightweight controlled-state form handling (`values` / `setValues`). You can use it **alongside** React Hook Form if you prefer — for example, using RHF inside individual steps for advanced field-level validation — but **React Hook Form is not required**.

## Documentation

Full guides and API reference live in the [repository docs folder](https://github.com/osbytes/epoch/tree/main/docs). Browse the rendered site locally with `pnpm docs:dev`, or at [the published docs site](https://osbytes.github.io/epoch/) once GitHub Pages is enabled.

## Compatibility

| Peer | Versions |
|------|-----------|
| React / React DOM | `^18.0.0 \|\| ^19.0.0` |
| Validator | Any [Standard Schema](https://standardschema.dev): Zod `^3.24` or `^4`, Valibot, ArkType |

## License

MIT © Epoch Flow Contributors
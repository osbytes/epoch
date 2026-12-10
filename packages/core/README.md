# @epochflow/core

> Framework-agnostic store, navigation, validation and drafts for multi-step forms.

## Install

```bash
npm install @epochflow/core zod
# or
pnpm add @epochflow/core zod
```

You typically don't install `core` directly — it's included as a dependency of `@epochflow/react`. Install `core` directly only if you're building a framework adapter (Vue, Svelte, etc.).

## Documentation

Full guides and API reference live in the [repository docs folder](https://github.com/osbytes/epoch/tree/main/docs). Browse the rendered site locally with `pnpm docs:dev`, or at [the published docs site](https://osbytes.github.io/epoch/) once GitHub Pages is enabled.

## Compatibility

| Peer | Versions |
|------|-----------|
| Validator | Any [Standard Schema](https://standardschema.dev): Zod `^3.24` or `^4`, Valibot, ArkType |

## License

MIT © Epoch Flow Contributors
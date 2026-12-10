---
layout: home

hero:
  name: Epoch Flow
  text: Multi-step forms that follow your users
  tagline: Guarded steps, per-step validation, drafts saved on your server, and a typed tRPC submit. Headless, for React.
  image:
    src: /logo.svg
    alt: Epoch Flow
  actions:
    - theme: brand
      text: Get started
      link: /getting-started
    - theme: alt
      text: Server drafts with tRPC
      link: /server-drafts
    - theme: alt
      text: API reference
      link: /api-reference

features:
  - title: Resume on any device
    details: '@epochflow/trpc keeps drafts on your server, per user. Saving waits for the draft to load, and the newest save wins.'
  - title: Typed from your schema
    details: Values, step names and the submit result are inferred. Any Standard Schema works, and submitTo checks your tRPC procedure's input.
  - title: Guarded, branching steps
    details: next() and goTo() validate first; steps with `when` drop out of navigation, validation and submit.
  - title: Small and headless
    details: About 5 KB gzipped for core and React bindings. Bring your own UI.
---

---
'@epochflow/core': patch
'@epochflow/react': patch
'@epochflow/trpc': patch
---

Release prep for 0.2.0.

- React: stop bundling `react/jsx-runtime`. The bundled React 18 runtime made elements React 19 would reject, and added about 6 KB gzipped; the package is now about 1.3 KB.
- Published type declarations no longer include test files.
- The three packages now version together.

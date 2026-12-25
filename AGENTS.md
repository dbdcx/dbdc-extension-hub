# AGENTS

Guidance for coding agents.

The DBDC Extension Hub lists the extensions of the registry (`../dbdc-extension-registry`) on Cloudflare Pages. HyperDB
(`hyperdb-wasm`) reads the Parquet files of the registry in the browser; `docs/architecture.md` explains how. The
project is set up like DBDC Studio (`../dbdc-studio`), which is set up like DashQL (`../dashql`), without Rust, and
takes the components, tokens and fonts of `@akohn/dashql-react` from npm.

## Rules

- Every build, test and lint is a Bazel target, see `README.md`. Don't call pnpm, tsc, vite or vitest directly, except
  `pnpm install` to update `pnpm-lock.yaml`.
- `bazel test //...` passes before a change is done. A change of a page, of `_headers` or of `_redirects` runs
  `//packages/dbdc-extension-hub:test_chromium`, which serves the site like Cloudflare Pages and the registry like
  R2.
- The schemas of the Parquet files are those of `registry.py` of the registry. `tools/registry_fixture/generate.py`
  copies them: update both together, and write the fixture again.
- Import no module of `@akohn/dashql-react` that imports `@akohn/dashql`: it brings the runtime of DashQL and its
  WebAssembly into the bundle. `components/skeleton` and `components/clipboard` do.
- A relative import of TypeScript names the file with `.js` (ESLint checks it).

## Third-party notices

`NOTICE` lists the code copied from DBDC Studio. Add an entry when you copy more, remove it when the code is deleted.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="misc/logo/wordmark-dark-theme.svg">
    <img src="misc/logo/wordmark-light-theme.svg" alt="Database.com" width="320">
  </picture>
</p>
<p align="center"><strong>Extension Hub</strong></p>

---

The website of the [registry](https://github.com/dbdcx/dbdc-extension-registry) of
[dbdcx](https://github.com/dbdcx/dbdc-extension-sdk) extensions, at
[dbdc-extension-hub.pages.dev](https://dbdc-extension-hub.pages.dev). It has no server: HyperDB reads the Parquet files
of the registry in the browser.

```sh
pnpm dev                                         # the dev server on http://localhost:9203
bazel test //...                                 # unit tests, ESLint, type check and browser test
bazel build //packages/dbdc-extension-hub:pages  # the site for Cloudflare Pages
bazel run //bazel:eslint_fix                     # writes the fixes of ESLint back
```

[Architecture](docs/architecture.md) explains how the hub reads the registry, [deployment](docs/deployment.md) how it
gets to Cloudflare Pages.

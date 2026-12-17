# DBDC Extension Hub

The extensions of the [registry](https://github.com/dbdcx/dbdc-extension-registry) of dbdcx extensions, as a website:
a list of the extensions, and a page of every extension with its functions, settings, examples and builds. It is a
React client in the spirit of [DashQL](https://github.com/ankoh/dashql), built with Bazel and Vite, in the chrome,
logo and components of DBDC Studio (`@akohn/dashql-react` in its Database.com flavor), and deployed to Cloudflare Pages.

The hub has no server of its own. [HyperDB](https://www.npmjs.com/package/hyperdb-wasm) runs in the browser and reads
the Parquet files that the registry publishes to R2 over HTTP:

```sql
-- The list: a row of every channel of an extension with its latest build
SELECT name, channel, repository, version, "commit", title, description, versions_file, versions, published,
    logo_light_theme, logo_dark_theme
FROM external('https://<registry>/dashql-extensions.parquet', format => 'parquet')

-- An extension: a row of every build with its manifest and its files
SELECT * FROM external('https://<registry>/extensions/<name>/dashql-extension-versions.parquet', format => 'parquet')
```

The schemas are those of `registry.py` of the registry (its `README.md`). The button Query of a page shows the SQL that
it ran.

An extension shows its logo left of its title: the image of its build for the color scheme of the page, which the
registry publishes next to the files, or the initial of its title without one. The images come from the registry, so
the Content-Security-Policy of `entrypoints/index.html` allows images of any `http:` and `https:` origin, like the
Parquet files, and they load in CORS mode, which the cross-origin isolation of the page needs.

## Layout

| Path | |
| --- | --- |
| `packages/dbdc-extension-hub` | The app: `src/registry` (HyperDB and the queries), `src/pages` (the list and the page of an extension), `src/app` (the chrome, the isolation of the page), `_headers` (the headers of Cloudflare Pages), `static/config.json` (the URL of the registry) |
| `packages/dbdc-extension-hub/test` | The browser test, and `registry/`, a fixture of the registry for it and for the dev server |
| `packages/dbdc-extension-registry-proxy` | The Worker of `extensions.dbdc.studio`, which serves the registry of `extensions.dbdcx.dev` (The Registry Under dbdc.studio) |
| `tools/registry_fixture` | Writes the fixture with the schemas of `registry.py`: `uv run tools/registry_fixture/generate.py` |
| `misc/logo` | The favicons of DBDC Studio |
| `bazel` | The rules of ESLint, Playwright, the browser test and the version |

## Building

Every build, test and lint is a Bazel target. `pnpm install` only updates `pnpm-lock.yaml`.

```sh
pnpm dev                                                # the dev server on http://localhost:9203
bazel build //packages/dbdc-extension-hub:pages         # the site: bazel-bin/packages/dbdc-extension-hub/pages_deploy
bazel test //...                                        # the unit tests, ESLint, the type check and the browser test
bazel test //packages/dbdc-extension-hub:test_chromium  # the pages in Chromium, as Cloudflare Pages serves them
bazel run //bazel:eslint_fix                            # the fixes of ESLint, written back
```

`pnpm dev` runs the dev server under `ibazel` in an output base of its own; `bazel run
//packages/dbdc-extension-hub:dev` runs it once. It reads the registry of `static/config.json`, like the site.
`http://localhost:9203/?registry=/registry/#/` reads the fixture instead, without the network.

## Cloudflare Pages

GitHub Actions builds the site with Bazel, `//packages/dbdc-extension-hub:pages`, and uploads it to Cloudflare
Pages with `wrangler pages deploy`, like DashQL. Cloudflare does not build the repository. The `_headers` of the site
sets the two headers that HyperDB needs:

- **Cross-origin isolation.** The threads of HyperDB share a `SharedArrayBuffer`, which needs
  `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp` on the page.
- **The encoding of its WebAssembly.** hyperdb-wasm ships its module compressed with Brotli, the raw file is above the
  25 MiB limit of Pages. `/static/assets/hyperdb-wasm.wasm.*.br` comes with `Content-Encoding: br` and
  `Content-Type: application/wasm`, so the browser decompresses it before HyperDB compiles it. The build fails if Vite
  puts it elsewhere (`hub-check-wasm` of `vite.config.tpl.ts`).

The dev server and the browser test send the same headers. The fingerprinted files under `static/` are cached for a
year, `index.html` and `static/config.json` are revalidated.

`static/config.json` names the registry, `https://extensions.dbdc.studio/`, where `dashql-extensions.parquet` is. The
registry is another origin: it answers with CORS headers, which COEP accepts.

The routes live in the hash (`#/extensions/dbdcx-tpch`) and the assets have relative paths, so the site works under any
path.

### Setup

1. A Cloudflare Pages project `dbdc-extension-hub` of the kind **Direct Upload**, with the production branch `main`.
   Don't connect the GitHub repository through Cloudflare's Git integration.
2. A Cloudflare API token with `Account > Cloudflare Pages > Edit`.
3. The secrets `CLOUDFLARE_PAGES_API_TOKEN` and `CLOUDFLARE_PAGES_ACCOUNT_ID` of the repository (Settings, Secrets and
   variables, Actions).
4. After the first deployment, the domain of the hub in the Custom domains of the project.

The workflow `Pages` (`.github/workflows/pages.yml`) builds and tests every pull request and push, and deploys `main`.
After a deployment, `curl -I https://<hub>/static/assets/hyperdb-wasm.wasm.<hash>.br` shows `Content-Encoding: br`,
and `curl -I https://<hub>/` the two headers of the isolation.

## The registry of a page

The config of the deployment, `static/config.json`, names the registry. The query parameter `registry` of the page
overrides it, e.g. for a registry that `registry.py publish --local r2` wrote and a local server serves with CORS and
ranges:

```
https://<hub>/?registry=http://localhost:8080/#/
```

## The Registry Under dbdc.studio

The registry lives in the R2 bucket of `extensions.dbdcx.dev`, a domain that some networks still block, e.g. a Zscaler
that has not allow-listed it yet. Until then, the hub reads it from `extensions.dbdc.studio`: the Worker of
`packages/dbdc-extension-registry-proxy` passes every request on to `extensions.dbdcx.dev`. An R2 bucket takes custom
domains only of its own Cloudflare account, and `dbdc.studio` is in another one.

- **Requests.** `GET`, `HEAD` and `OPTIONS` go on unchanged but for the host, so ranges and the caching headers of R2
  work as before; other methods get `405`. The paths in the Parquet files are relative, so they hold under any domain.
- **CORS.** The bucket answers, for the origins that it lists, among them the hub on Cloudflare Pages,
  `https://dbdc-extension-hub.pages.dev`. A new origin of the hub goes into that list (Setup of the registry's
  `README.md`).
- **Deploying.** wrangler deploys it into the account of the zone `dbdc.studio`, which creates the custom domain and its
  certificate. The account is not in `wrangler.toml`, as the repository is public:

  ```sh
  cd packages/dbdc-extension-registry-proxy
  CLOUDFLARE_ACCOUNT_ID=<the account of dbdc.studio> npx wrangler deploy
  ```

- **Checking.** `curl -I -H 'Origin: https://dbdc-extension-hub.pages.dev' -H 'Range: bytes=0-3'
  https://extensions.dbdc.studio/dashql-extensions.parquet` answers `206` with `Access-Control-Allow-Origin`.

When `dbdcx.dev` is allow-listed, `static/config.json` names `https://extensions.dbdcx.dev/` again, and `npx wrangler
delete` removes the Worker and its domain.

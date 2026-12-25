# Deployment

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

`static/config.json` names the registry, `https://get.dbdcx.dev/`, where `dbdcx-extensions.parquet` is. The
registry is another origin: it answers with CORS headers, which COEP accepts. The hub uses this URL for downloads
and URL-based install commands.

The routes are paths (`/extensions`, `/extensions/tpch`). The `_redirects` of the site rewrites `/extensions` and `/extensions/*` to the
entrypoint with the status 200, so a reload or a link to an extension serves the app and keeps the URL. Pages applies the rules of
`_redirects` before it looks for a file, so a new route gets a rule of its own instead of one for `/*`, which would hide
`static/`. The assets have absolute paths: the site needs the root of its domain.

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
https://<hub>/?registry=http://localhost:8080/
```

## Registry compatibility proxy

The Worker in `packages/dbdc-extension-registry-proxy` keeps existing Studio registry URLs working and provides an
alternate hostname for networks that block `dbdcx.dev`. It forwards requests to `get.dbdcx.dev`. An R2 bucket
takes custom domains only of its own Cloudflare account, and `dbdc.studio` is in another one.

- **Requests.** `GET`, `HEAD` and `OPTIONS` go on unchanged but for the host, so ranges and the caching headers of R2
  work as before; other methods get `405`. The paths in the Parquet files are relative, so they hold under any domain.
- **CORS.** The bucket answers, for the origins that it lists, among them the hub on Cloudflare Pages,
  `https://dbdc-extension-hub.pages.dev`. A new origin of the hub goes into that list (Setup of the registry's
  `docs/registry.md`).
- **Deploying.** wrangler deploys it into the account of the zone `dbdc.studio`, which creates the custom domain and its
  certificate. The account is not in `wrangler.toml`, as the repository is public:

  ```sh
  cd packages/dbdc-extension-registry-proxy
  CLOUDFLARE_ACCOUNT_ID=<the account of dbdc.studio> npx wrangler deploy
  ```

- **Checking.** `curl -sS -D - -o /dev/null -H 'Origin: https://dbdc-extension-hub.pages.dev' -H 'Range: bytes=0-3'
  https://get.dbdcx.dev/dbdcx-extensions.parquet` answers `206` with `Access-Control-Allow-Origin`. Repeat
  against the hostname in the Worker's `wrangler.toml` to check the proxy.

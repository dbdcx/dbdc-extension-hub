# Architecture

The hub has no server of its own. [HyperDB](https://www.npmjs.com/package/hyperdb-wasm) runs in the browser and reads
the Parquet files that the registry publishes to R2 over HTTP:

```sql
-- The list: a row of every channel of an extension with its latest build
SELECT * FROM external('https://<registry>/dbdcx-extensions.parquet', format => 'parquet')

-- An extension: a row of every build with its manifest and its files
SELECT * FROM external('https://<registry>/extensions/<name>/dbdcx-extension-versions.parquet', format => 'parquet')
```

The schemas are those of `registry.py` of the registry (its `docs/registry.md`). A line at the end of a page
opens the SQL that it ran.

An extension shows its logo left of its title: the image of its build for the color scheme of the page, which the
registry publishes next to the files, or the initial of its title without one. The landing page and the
list in the dark draw the monochrome image instead, if the logo has one, as a CSS mask over the color of the text. The
images come from the registry, so the Content-Security-Policy of `entrypoints/index.html` allows images of any `http:`
and `https:` origin, like the Parquet files, and they load in CORS mode, which the cross-origin isolation of the page
needs.

The landing page at `/` shows a cloud of blocks (`src/landing`): puffs with the outline of the logo of Salesforce, drawn
on a 2D canvas as columns whose fronts follow its round surface. Now and then a box flies into it.
Some of the blocks carry an extension: once the registry is read, a link with the logo lies on the front of each. The
search leads to the list at `/extensions`. Nothing moves if the system asks for reduced motion.
`/?hohoho=1` shows a Christmas tree of blocks in place of the cloud (`src/landing/tree_blocks.ts`).

## Layout

| Path | |
| --- | --- |
| `packages/dbdc-extension-hub` | The app: `src/registry` (HyperDB and the queries), `src/pages` (the landing page, the list and the page of an extension), `src/landing` (the cloud of the landing page), `src/app` (the chrome, the routes, the isolation of the page), `_headers` (the headers of Cloudflare Pages), `_redirects` (its rewrites of the routes), `static/config.json` (the URL of the registry) |
| `packages/dbdc-extension-hub/test` | The browser test, and `registry/`, a fixture of the registry for it and for the dev server |
| `packages/dbdc-extension-registry-proxy` | The Worker of `extensions.dbdc.studio`, which serves the registry of `get.dbdcx.dev` (see `deployment.md`) |
| `tools/registry_fixture` | Writes the fixture with the schemas of `registry.py`: `uv run tools/registry_fixture/generate.py` |
| `misc/logo` | The favicons of DBDC Studio and the banner of the README |
| `bazel` | The rules of ESLint, Playwright, the browser test and the version |

## The Dev Server

`pnpm dev` runs the dev server under `ibazel` in an output base of its own; `bazel run
//packages/dbdc-extension-hub:dev` runs it once. It reads the registry of `static/config.json`, like the site.
`http://localhost:9203/?registry=/registry/` reads the fixture instead, without the network.

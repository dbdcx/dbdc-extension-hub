// The config of Vite for the build and the dev server of the DBDC Extension Hub. The genrule :vite_config of BUILD.bazel
// fills in the version of the build and writes vite.config.generated.mts. Modelled on vite.config.tpl.ts of DBDC Studio
// (packages/dbdc-studio-app), for Cloudflare Pages: _headers of the package isolates the pages and serves the
// WebAssembly of HyperDB with Content-Encoding: br, like the deployment of DashQL.
import react from '@vitejs/plugin-react';
import { checker } from 'vite-plugin-checker';
import * as vite from 'vite';
import * as path from 'node:path';
import { createReadStream, readFileSync, statSync } from 'node:fs';

const HUB_VERSION = '@@HUB_VERSION@@';
const HUB_COMMIT = '@@HUB_COMMIT@@';
const HYPERDB_WASM_VERSION = '@@HYPERDB_WASM_VERSION@@';

/// The WebAssembly of HyperDB as Vite emits it. The rule /static/assets/hyperdb-wasm.wasm.*.br of _headers serves it
/// with Content-Encoding: br, the dev server and the browser test do the same.
const HYPERDB_WASM_ASSET = /^static\/assets\/hyperdb-wasm\.wasm\.[\w-]+\.br$/;

// Does a chunk or a chunk it imports, statically or dynamically, reference a Wasm asset? The HyperDB module ships
// precompressed, its asset is hyperdb-wasm.wasm.[hash].br.
function loadsWasm(entry: vite.Rollup.OutputChunk, bundle: vite.Rollup.OutputBundle): boolean {
    const pending = [entry.fileName];
    const visited = new Set<string>();
    for (let fileName = pending.pop(); fileName !== undefined; fileName = pending.pop()) {
        const chunk = bundle[fileName];
        if (visited.has(fileName) || chunk?.type !== 'chunk') continue;
        visited.add(fileName);
        for (const asset of chunk.viteMetadata?.importedAssets ?? []) {
            if (/\.wasm(\.|$)/.test(path.basename(asset))) return true;
        }
        pending.push(...chunk.imports, ...chunk.dynamicImports);
    }
    return false;
}

export default vite.defineConfig(({ mode }) => {
    const rootDir = process.cwd();
    // The html entry pages live in entrypoints/, the root of Vite. They reach the sources with ../src.
    const entrypointsDir = path.join(rootDir, 'entrypoints');
    const nodeModules = path.resolve(rootDir, '../../node_modules');

    // hyperdb-wasm ships its module compressed with Brotli, the raw file is above the 25 MiB limit of Cloudflare Pages.
    // The browser decompresses it only with Content-Encoding: br, which _headers sets for exactly this path.
    const checkWasm = {
        name: 'hub-check-wasm',
        enforce: 'post' as const,
        generateBundle(_options: unknown, bundle: vite.Rollup.OutputBundle): void {
            const wasm = Object.keys(bundle).filter(fileName => /\.wasm(\.|$)/.test(path.basename(fileName)));
            if (wasm.length !== 1 || !HYPERDB_WASM_ASSET.test(wasm[0])) {
                throw new Error(`hub-check-wasm expects only ${HYPERDB_WASM_ASSET}, found ${JSON.stringify(wasm)}`);
            }
        },
    };

    // The Content-Security-Policy of the html entry pages forbids inline scripts. A build fails on an inline script,
    // the browser would only block it at runtime. The dev server injects one, the React Refresh preamble.
    const inlineScripts = {
        name: 'hub-inline-scripts',
        transformIndexHtml: {
            order: 'pre' as const,
            handler(html: string, ctx: vite.IndexHtmlTransformContext): string {
                if (ctx.server != null) {
                    return html.replace(/\bscript-src /g, "script-src 'unsafe-inline' ");
                }
                if (/\bscript-src [^;"]*'unsafe-inline'/.test(html)) {
                    throw new Error(`${ctx.path}: script-src allows 'unsafe-inline'`);
                }
                for (const [, attributes, body] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) {
                    if (!/\bsrc\s*=/.test(attributes) && body.trim() !== '') {
                        throw new Error(`${ctx.path}: inline script, the Content-Security-Policy blocks it`);
                    }
                }
                return html;
            },
        },
    };

    // 'wasm-unsafe-eval' lets a page compile WebAssembly. Only script-src carries it, and only on pages whose bundle
    // loads a Wasm module.
    const wasmCompilation = {
        name: 'hub-wasm-compilation',
        transformIndexHtml: {
            order: 'post' as const,
            handler(html: string, ctx: vite.IndexHtmlTransformContext): string {
                if (/\bdefault-src [^;"]*'wasm-unsafe-eval'/.test(html)) {
                    throw new Error(`${ctx.path}: default-src allows 'wasm-unsafe-eval', only script-src needs it`);
                }
                if (ctx.bundle == null || ctx.chunk == null || !html.includes('Content-Security-Policy')) {
                    return html;
                }
                const allowed = /\bscript-src [^;"]*'wasm-unsafe-eval'/.test(html);
                const loaded = loadsWasm(ctx.chunk, ctx.bundle);
                if (allowed && !loaded) {
                    throw new Error(`${ctx.path}: script-src allows 'wasm-unsafe-eval', the page loads no Wasm module`);
                }
                if (!allowed && loaded) {
                    throw new Error(`${ctx.path}: the page loads a Wasm module, script-src lacks 'wasm-unsafe-eval'`);
                }
                return html;
            },
        },
    };

    // The app reads the config of the deployment at static/config.json (src/config/app_config.tsx), the bundle copies it
    // there. The dev server has no public folder: it serves it itself, with the registry of the deployment. The fixture
    // of test/registry is under /registry/, with the ranges of HTTP that HyperDB reads Parquet with, like R2: open the
    // page with ?registry=/registry/ to work without the network.
    const devFiles = {
        name: 'hub-dev-files',
        apply: 'serve' as const,
        configureServer(server: vite.ViteDevServer): void {
            server.middlewares.use('/static/config.json', (_request, response) => {
                response.setHeader('Content-Type', 'application/json');
                response.end(readFileSync(path.join(rootDir, 'static/config.json')));
            });
            // The WebAssembly of HyperDB with the encoding of its Brotli, as the browser fetches plain WebAssembly. Not
            // the module of the ?url import, which has a query.
            const wasmFile = path.join(nodeModules, 'hyperdb-wasm/dist/hyperdb-wasm.wasm.br');
            server.middlewares.use((request, response, next) => {
                const url = new URL(request.url ?? '/', 'http://localhost');
                if (!url.pathname.endsWith('/hyperdb-wasm.wasm.br') || url.search !== '') {
                    next();
                    return;
                }
                response.writeHead(200, {
                    'Content-Encoding': 'br',
                    'Content-Type': 'application/wasm',
                    'Content-Length': String(statSync(wasmFile).size),
                    'Cross-Origin-Resource-Policy': 'same-origin',
                });
                createReadStream(wasmFile).pipe(response);
            });
            const registryDir = path.join(rootDir, 'test/registry');
            server.middlewares.use('/registry', (request, response) => {
                const relative = path.normalize(decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname));
                const file = path.join(registryDir, relative);
                let size: number;
                try {
                    if (!file.startsWith(registryDir + path.sep)) throw new Error('outside of the registry');
                    size = statSync(file).size;
                } catch {
                    response.statusCode = 404;
                    response.end('Not found');
                    return;
                }
                response.setHeader('Accept-Ranges', 'bytes');
                response.setHeader('Content-Type', 'application/vnd.apache.parquet');
                const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.range ?? '');
                if (range == null) {
                    response.setHeader('Content-Length', String(size));
                    createReadStream(file).pipe(response);
                    return;
                }
                const start = Number(range[1]);
                const end = range[2] === '' ? size - 1 : Math.min(Number(range[2]), size - 1);
                response.statusCode = 206;
                response.setHeader('Content-Range', `bytes ${start}-${end}/${size}`);
                response.setHeader('Content-Length', String(end - start + 1));
                createReadStream(file, { start, end }).pipe(response);
            });
        },
    };

    // The dev server reads files outside of its root under /@fs, a build resolves ../src against the file of the page
    const entrypointFiles = {
        name: 'hub-entrypoint-files',
        apply: 'serve' as const,
        transformIndexHtml: {
            order: 'pre' as const,
            handler(html: string): string {
                return html.replace(/(\s(?:src|href|content)=")\.\.\/(src|static)\//g, `$1/@fs${rootDir}/$2/`);
            },
        },
    };

    return {
        plugins: [
            react(),
            devFiles,
            entrypointFiles,
            inlineScripts,
            wasmCompilation,
            ...(mode === 'pages' ? [checkWasm] : []),
            // In the Bazel sandbox, HTML entry files are symlinks to the execroot. Rolldown follows them during input
            // resolution and computes a ../../execroot/... output name, which it rejects. Keep the sandbox path.
            {
                name: 'bazel-preserve-html-entry-symlinks',
                enforce: 'pre' as const,
                resolveId(id: string): string | undefined {
                    if (id.endsWith('.html') && path.isAbsolute(id)) {
                        return id;
                    }
                },
            },
            checker({
                enableBuild: false,
                typescript: { root: rootDir, tsconfigPath: 'tsconfig.bazel.json' },
            }),
        ],
        root: entrypointsDir,
        publicDir: false,
        // Absolute, since _redirects serves the page under the paths of the routes too, e.g. /extensions/tpch
        base: '/',
        build: {
            emptyOutDir: true,
            target: 'es2022',
            cssTarget: ['chrome123', 'edge123', 'firefox120', 'safari17.5'],
            rolldownOptions: {
                input: {
                    app: path.join(entrypointsDir, 'index.html'),
                },
                output: {
                    entryFileNames: 'static/js/[name].[hash].js',
                    chunkFileNames: 'static/js/[name].[hash].js',
                    assetFileNames: (assetInfo) => {
                        const name = (assetInfo?.names.length > 0 ? assetInfo.names[0] : '');
                        const ext = (assetInfo as { extname?: string }).extname ?? '';
                        if (/\.(css)$/.test(name) || ext === '.css') return 'static/css/[name].[hash][extname]';
                        if (/\.(js|mjs)$/i.test(name) || ext === '.js' || ext === '.mjs') return 'static/js/[name].[hash][extname]';
                        return 'static/assets/[name].[hash][extname]';
                    },
                },
            },
            minify: mode !== 'development' ? 'oxc' : false,
            cssCodeSplit: true,
            modulePreload: { polyfill: false },
        },
        define: {
            __HUB_VERSION__: JSON.stringify(HUB_VERSION),
            __HUB_GIT_COMMIT__: JSON.stringify(HUB_COMMIT),
            __HYPERDB_WASM_VERSION__: JSON.stringify(HYPERDB_WASM_VERSION),
        },
        resolve: {
            alias: [
                // The symbol atlas of @akohn/dashql-react, with the icons and the wordmark of the brand
                {
                    find: /^@akohn\/dashql-svg-symbols$/,
                    replacement: path.join(nodeModules, '@akohn/dashql-react/dist/symbols.svg'),
                },
                {
                    find: /^@hub\/hyperdb-wasm-worker\?url$/,
                    replacement: path.join(nodeModules, 'hyperdb-wasm/dist/browser_worker.js') + '?url',
                }, {
                    find: /^@hub\/hyperdb-wasm-js\?url$/,
                    replacement: path.join(nodeModules, 'hyperdb-wasm/dist/hyperdb-wasm.js') + '?url',
                }, {
                    find: /^@hub\/hyperdb-wasm\?url$/,
                    replacement: path.join(nodeModules, 'hyperdb-wasm/dist/hyperdb-wasm.wasm.br') + '?url',
                },
            ],
        },
        css: {
            modules: {
                localsConvention: 'camelCase',
                generateScopedName: mode === 'development' ? '[local]_[hash:base64:5]' : '[hash:base64]',
            },
        },
        server: {
            // Not the ports of DashQL (9002, 9003) or DBDC Studio (9103), so that the dev servers run side by side
            port: 9203,
            strictPort: true,
            hmr: true,
            cors: true,
            // Cross-origin isolation for SharedArrayBuffer, like _headers on Cloudflare Pages
            headers: {
                'Cross-Origin-Opener-Policy': 'same-origin',
                'Cross-Origin-Embedder-Policy': 'require-corp',
            },
            fs: { allow: [rootDir, nodeModules] },
        },
        optimizeDeps: {
            include: ['react', 'react-dom', 'react-router-dom'],
            exclude: [
                '@akohn/dashql-react',
                'hyperdb-wasm',
                '@hub/hyperdb-wasm?url',
                '@hub/hyperdb-wasm-js?url',
                '@hub/hyperdb-wasm-worker?url',
            ],
        },
    };
});

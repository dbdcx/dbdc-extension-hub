// The browser test of the hub: serves the bundle like Cloudflare Pages and the registry fixture like R2, on two origins,
// opens the pages in Chromium and runs the tests of browser_page_tests.mjs.
//
//   bazel test //packages/dbdc-extension-hub:test_chromium
//   HUB_PAGE_TESTS=search,settings   only the tests whose names contain one of the words
import { realpathSync } from 'node:fs';
import { resolve } from 'node:path';

const playwright = await import('playwright-core');
const { runPageTests } = await import('./browser_page_tests.mjs');
const { serveLikeCloudflarePages, serveLikeR2 } = await import('./static_server.mjs');

const bundle = resolve(process.argv[2]);
const fixture = process.env.HUB_REGISTRY_FIXTURE;
if (!fixture) throw new Error('HUB_REGISTRY_FIXTURE is not set');
const executablePath = process.env.HUB_BROWSER_EXECUTABLE;
if (!executablePath) throw new Error('HUB_BROWSER_EXECUTABLE is not set');
const only = process.env.HUB_PAGE_TESTS?.split(',').filter(Boolean) ?? null;

const site = await serveLikeCloudflarePages(bundle);
const registry = await serveLikeR2(resolve(fixture));
const browser = await playwright.chromium.launch({ executablePath: realpathSync(executablePath), headless: true });

try {
    const startedAt = performance.now();
    const result = await runPageTests(() => browser.newContext(), site.url, registry.url, only);
    for (const [name, seconds] of Object.entries(result.durations)) {
        console.log(`${result.failed.has(name) ? 'FAILED' : 'ok    '} ${name} in ${seconds.toFixed(2)}s`);
    }
    // The WebAssembly of HyperDB came with Content-Encoding: br of _headers, else the browser could not compile it
    const wasm = site.responses.filter(({ pathname }) => /\/hyperdb-wasm\.wasm\.[\w-]+\.br$/.test(pathname));
    if (wasm.length === 0 || wasm.some(({ headers }) => headers['Content-Encoding'] !== 'br')) {
        result.failures.push(`The WebAssembly of HyperDB needs Content-Encoding: br: ${JSON.stringify(wasm)}`);
        result.total += 1;
    }
    console.log(`${result.total - result.failures.length}/${result.total} page tests passed in ${((performance.now() - startedAt) / 1000).toFixed(2)}s`);
    if (result.failures.length > 0) {
        console.error(`\n${result.failures.join('\n\n')}`);
        process.exitCode = 1;
    }
} finally {
    await browser.close();
    await site.close();
    await registry.close();
}

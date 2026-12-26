// The tests of the pages in a browser: the bundle as Cloudflare Pages serves it, the registry fixture as R2 serves it.
// Every test gets a fresh context.

const TIMEOUT = 120_000;

/// Wait until `read` returns the expected value: React Router renders a navigation in a transition, after the click
async function expectEqual(read, expected, what, timeout = 10_000) {
    const deadline = performance.now() + timeout;
    let actual;
    for (;;) {
        actual = typeof read === 'function' ? await read() : read;
        if (JSON.stringify(actual) === JSON.stringify(expected)) return;
        if (performance.now() > deadline) break;
        await new Promise(resolve => setTimeout(resolve, 50));
    }
    throw new Error(`${what}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

/// A reader of the texts of the elements of a selector
function texts(page, selector) {
    return () => page.locator(selector).evaluateAll(elements => elements.map(element => element.textContent.trim()));
}

/// A reader of the extensions of the cards
function cards(page) {
    return () => page.locator('[data-extension]').evaluateAll(elements => elements.map(element => element.dataset.extension));
}

/// The tests by name, each with a fresh page of the site with the registry of the fixture
const TESTS = {
    async 'isolates the page with the headers of the site'({ page, open }) {
        await open('/extensions');
        await page.waitForSelector('[data-extension]', { timeout: TIMEOUT });
        const isolated = await page.evaluate(() => globalThis.crossOriginIsolated);
        await expectEqual(isolated, true, 'the isolation of the page');
    },

    async 'lists the extensions of the registry'({ page, open }) {
        await open('/extensions');
        await page.waitForSelector('[data-extension]', { timeout: TIMEOUT });
        await expectEqual(cards(page),
            ['excel', 'snowflake', 'tpch'], 'the cards');
        await expectEqual(texts(page, '[data-extension="tpch"] > :not([data-logo])'), ['TPC-H', 'tpch'], 'the title and the name of tpch');
        await expectEqual(await page.locator('[data-stat]').count(), 0, 'no tiles of statistics');
    },

    async 'searches the extensions'({ page, open }) {
        await open('/extensions');
        await page.waitForSelector('[data-extension]', { timeout: TIMEOUT });
        await page.fill('[data-testid="extension-search"] input, input[data-testid="extension-search"]', 'snow');
        await expectEqual(cards(page),
            ['snowflake'], 'the cards of the search');
        await page.fill('[data-testid="extension-search"] input, input[data-testid="extension-search"]', '');
        await expectEqual(cards(page),
            ['excel', 'snowflake', 'tpch'], 'the cards without a search');
    },

    async 'shows an extension with its functions, examples and builds'({ page, open }) {
        await open('/extensions');
        await page.waitForSelector('[data-extension="tpch"]', { timeout: TIMEOUT });
        await page.click('[data-extension="tpch"]');
        await page.waitForSelector('[data-testid="about"]', { timeout: TIMEOUT });
        await expectEqual(texts(page, 'h1'), ['TPC-H'], 'the title');
        await expectEqual(async () => (await texts(page, '[data-testid="about"] p')())[0]?.startsWith('Generates the tables of TPC-H'),
            true, 'the description');
        await expectEqual(() => page.locator('[data-testid="about"] [data-testid="repository-link"]').getAttribute('href'),
            'https://github.com/dbdcx/tpch', 'the link to the repository');
        await expectEqual(texts(page, '[data-page-tab="functions"] span'), ['8'], 'the number of functions');

        await page.click('[data-page-tab="functions"]');
        await expectEqual(async () => (await texts(page, '[data-testid="functions"] tbody tr td:first-child')()).includes('tpch_lineitem'),
            true, 'the function tpch_lineitem');
        await expectEqual(async () => (await texts(page, '[data-testid="functions"] tbody tr')()).length, 8, 'the number of functions');

        await page.click('[data-page-tab="examples"]');
        await expectEqual(texts(page, '[data-testid="example"] pre'), ['CREATE TABLE lineitem AS SELECT * FROM tpch_lineitem(1);'], 'the statements of the example');

        await page.click('[data-page-tab="builds"]');
        await expectEqual(texts(page, '[data-testid="builds"] tbody [data-channel]'), ['v0.0.1', 'v0.0.0'], 'the builds of the release');
        const current = texts(page, '[data-testid="builds"] tr[aria-current] [data-channel]');
        await expectEqual(current, ['v0.0.1'], 'the build of the page');
        // A row chooses the build and keeps the tab
        await page.click('[data-testid="builds"] tbody tr:nth-child(2)');
        await expectEqual(current, ['v0.0.0'], 'the build of a row');
        await expectEqual(texts(page, 'header [data-channel]'), ['v0.0.0'], 'the build of a row in the header');

        // The switch keeps the tab too and shows the builds of its channel
        await page.locator('[data-testid="channel-control"] button', { hasText: 'Main' }).click();
        await expectEqual(texts(page, '[data-testid="builds"] tbody [data-channel]'), ['main 913e8df'], 'the builds of main');
        await expectEqual(texts(page, 'header [data-channel]'), ['main 913e8df'], 'the build of main');

        await page.click('[data-testid="back"]');
        await expectEqual(cards(page), ['excel', 'snowflake', 'tpch'], 'the cards after the way back');
    },

    async 'shows the signature and the parameters of a function'({ page, open }) {
        await open('/extensions/excel?tab=functions');
        await expectEqual(texts(page, '[data-testid="signature"]'), ['read_xlsx(source, [sheet], [range], [header])'], 'the signature');
        await expectEqual(texts(page, '[data-testid="parameters"] dt'), ['source', 'sheet', 'range', 'header'], 'the parameters');
        await expectEqual(async () => (await texts(page, '[data-testid="parameters"] dd')())[1],
            'varchar, optionalThe name of the sheet. Without it, the first sheet.', 'the type and the description of the sheet');
        // The manifest of tpch has no signatures, as those of contract 0.1.0
        await open('/extensions/tpch?tab=functions');
        await page.waitForSelector('[data-testid="functions"] tbody tr', { timeout: TIMEOUT });
        await expectEqual(texts(page, '[data-testid="signature"]'), [], 'no signature');
    },

    async 'keeps the title of an extension next to the switch of the channel on a phone'({ page, open }) {
        await page.setViewportSize({ width: 390, height: 800 });
        await open('/extensions/tpch?channel=main');
        await page.waitForSelector('[data-testid="channel-control"]', { timeout: TIMEOUT });
        const whole = () => page.locator('h1').evaluate(title => title.clientWidth > 0 && title.scrollWidth <= title.clientWidth);
        await expectEqual(whole, true, 'the whole title');
    },

    async 'shows the commands that install an extension'({ page, open }) {
        const code = install => [
            '// npm install hyperdb-wasm@experimental',
            "import { HyperDB } from 'hyperdb-wasm';",
            '',
            'const db = await HyperDB.create({ settings: { experimental_udf_creation: true } });',
            'const connection = await db.connect();',
            install,
        ].join('\n');
        // The commands with the URL of the WebAssembly relative to the registry
        const commands = async () => (await texts(page, '[data-testid="get-started"] pre')())
            .map(command => command.replace(/http:\/\/[^/]+\//, '<registry>/'));
        await open('/extensions/tpch');
        await page.waitForSelector('[data-testid="get-started"]', { timeout: TIMEOUT });
        await expectEqual(commands, [
            '\\extension install tpch',
            '\\extension install <registry>/extensions/tpch',
            '\\extension install <registry>/extensions/tpch/release/442cb6842c93740c90b590f5c5940547009007c9b6433fea14f17ef5bdc34704/tpch-wasm32-wasip1.wasm#sha256=4307ebc2f3a4dc5ccc72d60a91dbbac30c3d2a02b662e702982d0587724a5448',
            code("await connection.installExtension('tpch');"),
        ], 'the commands of the release');
        const disabled = texts(page, '[data-testid="get-started"] [aria-disabled="true"] pre');
        await expectEqual(disabled, [], 'the disabled commands of the newest release');
        await page.locator('[data-testid="channel-control"] button', { hasText: 'Main' }).click();
        await expectEqual(commands, [
            '\\extension install tpch main',
            '\\extension install <registry>/extensions/tpch main',
            '\\extension install <registry>/extensions/tpch/main/913e8df29b2dd3ea8e4e08e3e99f80dfe5fa63041df8177a34bd4099d635cbf1/tpch-wasm32-wasip1.wasm#sha256=4307ebc2f3a4dc5ccc72d60a91dbbac30c3d2a02b662e702982d0587724a5448',
            code("await connection.installExtension('tpch', { channel: 'main' });"),
        ], 'the commands of the build of main');
        await expectEqual(texts(page, 'header [data-channel]'), ['main 913e8df'], 'the header of the build of main');
        await expectEqual(disabled, [], 'the disabled commands of the newest build of main');

        // An older release: the commands that install the newest one are disabled, the code names the version
        await page.click('[data-page-tab="builds"]');
        await page.locator('[data-testid="channel-control"] button', { hasText: 'Release' }).click();
        await page.click('[data-testid="builds"] tbody tr:nth-child(2)');
        await page.click('[data-page-tab="overview"]');
        await expectEqual(async () => (await disabled()).map(command => command.replace(/http:\/\/[^/]+\//, '<registry>/')), [
            '\\extension install tpch',
            '\\extension install <registry>/extensions/tpch',
        ], 'the disabled commands of an older release');
        await expectEqual(async () => (await commands()).at(-1), code("await connection.installExtension('tpch', { version: '0.0.0' });"),
            'the code of an older release');
        await expectEqual(async () => (await page.locator('[data-testid="get-started"] button').count()), 2, 'the buttons to copy of an older release');
    },

    async 'shows the logos of the extensions for the color scheme'({ page, open }) {
        // The logo of a card: the path of its image, whether it loaded, for a monochrome one also whether it is a mask
        // in the color of the text, or the initial of a card without one
        const logo = name => () => page.locator(`[data-extension="${name}"] [data-logo]`).evaluate(element => {
            const loaded = image => image.complete && image.naturalWidth > 0;
            const file = element.dataset.logo.split('/').pop();
            if (element.tagName === 'IMG') return [file, loaded(element)];
            if (file === '') return ['initial', element.textContent];
            const style = getComputedStyle(element);
            const text = getComputedStyle(element.parentElement).color;
            return [file, loaded(element.querySelector('img')), style.maskImage.includes(file) && style.backgroundColor === text];
        });
        await open('/extensions');
        await page.waitForSelector('[data-extension]', { timeout: TIMEOUT });
        await expectEqual(logo('tpch'), ['logo-light-theme.svg', true], 'the colored logo of tpch');
        await expectEqual(logo('excel'), ['logo-light-theme.svg', true], 'the logo of excel');
        await expectEqual(logo('snowflake'), ['initial', 'S'], 'snowflake without a logo');

        await page.click('[data-testid="color-scheme-toggle"]');
        await expectEqual(logo('tpch'), ['logo-monochrome.svg', true, true], 'the monochrome logo of tpch in the dark');
        await expectEqual(logo('excel'), ['logo-light-theme.svg', true], 'excel without one for the dark');

        // The page of an extension shows the logo of its build: the release has none, the build of main has one
        await page.click('[data-extension="tpch"]');
        await page.waitForSelector('[data-testid="about"]', { timeout: TIMEOUT });
        const header = () => page.locator('header [data-logo]').evaluate(element => element.dataset.logo.split('/').pop() || element.textContent);
        await expectEqual(header, 'T', 'the logo of the release');
        await page.locator('[data-testid="channel-control"] button', { hasText: 'Main' }).click();
        await expectEqual(header, 'logo-dark-theme.svg', 'the logo of the build of main');
    },

    async 'shows the latest release that is no pre-release, and the settings'({ page, open }) {
        await open('/extensions/snowflake');
        await page.waitForSelector('[data-testid="about"]', { timeout: TIMEOUT });
        await expectEqual(texts(page, 'header [data-channel]'), ['v0.0.1'], 'the latest release');
        await page.click('[data-page-tab="settings"]');
        await expectEqual(texts(page, '[data-testid="settings"] tbody tr td:first-child'), ['account_url', 'user', 'token', 'warehouse', 'database', 'schema', 'role'], 'the settings');
    },

    async 'shows the query of HyperDB'({ page, open }) {
        await open('/extensions');
        await page.waitForSelector('[data-extension]', { timeout: TIMEOUT });
        const sql = page.locator('[data-testid="query-info"] pre');
        await expectEqual(() => sql.isVisible(), false, 'the query is closed');
        await page.click('[data-testid="query-info"] summary');
        await expectEqual(() => sql.isVisible(), true, 'the query is open');
        await expectEqual(async () => (await texts(page, '[data-testid="query-info"] pre')())[0]?.includes('dbdcx-extensions.parquet'),
            true, 'the query of the extensions');
    },

    async 'keeps the path and the registry of a page over a reload and the way back'({ page, open }) {
        const location = () => page.evaluate(() => [window.location.pathname, new URLSearchParams(window.location.search).has('registry'), window.location.hash]);
        await open('/extensions');
        await page.waitForSelector('[data-extension="tpch"]', { timeout: TIMEOUT });
        await page.click('[data-extension="tpch"]');
        await page.waitForSelector('[data-testid="about"]', { timeout: TIMEOUT });
        await expectEqual(location, ['/extensions/tpch', true, ''], 'the URL of the extension');
        await page.reload();
        await page.waitForSelector('[data-testid="about"]', { timeout: TIMEOUT });
        await expectEqual(await page.evaluate(() => globalThis.crossOriginIsolated), true, 'the isolation of the route');
        await page.click('[data-testid="back"]');
        await expectEqual(location, ['/extensions', true, ''], 'the URL of the extensions');
        await open('/unknown/path');
        await expectEqual(location, ['/extensions', true, ''], 'the URL of an unknown path');
    },

    async 'counts the extensions on the landing page and links their blocks'({ page, open }) {
        await open('/');
        const blocks = () => page.locator('[data-cloud-extension]').evaluateAll(elements => elements.map(element => element.dataset.cloudExtension));
        await page.waitForSelector('[data-cloud-extension]', { state: 'attached', timeout: TIMEOUT });
        await expectEqual(await page.evaluate(() => globalThis.crossOriginIsolated), true, 'the isolation of the landing page');
        await expectEqual(texts(page, '[data-testid="extension-count"]'), ['3 extensions available'], 'the number of extensions');
        await expectEqual(blocks, ['excel', 'snowflake', 'tpch'], 'the blocks');
        // The renderer shows the links once it places them
        await page.waitForSelector('[data-cloud-extension="tpch"]', { timeout: TIMEOUT });
        await page.locator('[data-cloud-extension="tpch"]').focus();
        await page.keyboard.press('Enter');
        await page.waitForSelector('[data-testid="about"]', { timeout: TIMEOUT });
        await expectEqual(texts(page, 'h1'), ['TPC-H'], 'the extension of the block');
        await page.click('[data-testid="brand-home"]');
        await page.waitForSelector('[data-page="landing"]');
    },

    async 'shows the finished cloud without motion'({ page, open }) {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await open('/');
        await page.waitForSelector('[data-cloud-extension="tpch"]', { timeout: TIMEOUT });
        const transform = () => page.locator('[data-cloud-extension="tpch"]').evaluate(element => element.style.transform);
        const before = await transform();
        await page.waitForTimeout(500);
        await expectEqual(transform, before, 'the place of the block');
        // The logo lights up below the pointer
        const color = () => page.locator('[data-cloud-extension="tpch"] [data-logo]').evaluate(element => getComputedStyle(element).backgroundColor);
        await expectEqual(color, 'rgb(8, 41, 40)', 'the color of the logo');
        await page.hover('[data-cloud-extension="tpch"]');
        await expectEqual(color, 'rgb(63, 214, 192)', 'the color of the logo below the pointer');
        await page.click('[data-cloud-extension="tpch"]');
        await page.waitForSelector('[data-testid="about"]', { timeout: TIMEOUT });
    },

    async 'shows a Christmas tree for hohoho'({ page, open }) {
        const shape = () => page.locator('[data-testid="block-cloud"]').getAttribute('data-shape');
        await open('/');
        await expectEqual(shape, 'cloud', 'the shape without the parameter');
        await open('/?hohoho=1');
        await expectEqual(shape, 'tree', 'the shape with the parameter');
        await page.waitForSelector('[data-cloud-extension="tpch"]', { timeout: TIMEOUT });
        await page.locator('[data-cloud-extension="tpch"]').focus();
        await page.keyboard.press('Enter');
        await page.waitForSelector('[data-testid="about"]', { timeout: TIMEOUT });
    },

    async 'searches from the landing page'({ page, open }) {
        const location = () => page.evaluate(() => [window.location.pathname, new URLSearchParams(window.location.search).get('q'), new URLSearchParams(window.location.search).has('registry')]);
        await open('/');
        await page.fill('[data-testid="landing-search"]', 'snow');
        await page.press('[data-testid="landing-search"]', 'Enter');
        await expectEqual(location, ['/extensions', 'snow', true], 'the URL of the search');
        await page.waitForSelector('[data-extension]', { timeout: TIMEOUT });
        await expectEqual(cards(page), ['snowflake'], 'the cards of the search');
        await open('/');
        await page.click('[data-testid="browse"]');
        await expectEqual(location, ['/extensions', null, true], 'the URL of the list');
        // The list was at / before
        await open('/?q=snow');
        await expectEqual(location, ['/extensions', 'snow', true], 'the URL of an old link to a search');
    },

    async 'says that an extension is unknown'({ page, open }) {
        await open('/extensions/nothing');
        await page.waitForSelector('[data-testid="unknown-extension"]', { timeout: TIMEOUT });
    },

    async 'says that the page has no registry'({ page, openWithoutRegistry }) {
        await openWithoutRegistry('/extensions');
        await page.waitForSelector('[data-testid="setup-unconfigured"]', { timeout: TIMEOUT });
    },
};

/// Run the tests, `newContext` makes a context of the browser. Resolves to the failures and the durations.
export async function runPageTests(newContext, site, registry, only) {
    const failures = [];
    const durations = {};
    const failed = new Set();
    const names = Object.keys(TESTS).filter(name => only == null || only.some(part => name.includes(part)));
    for (const name of names) {
        const context = await newContext();
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        const goto = async (path, registryUrl) => {
            const url = new URL(path, site);
            url.searchParams.set('registry', registryUrl);
            await page.goto(url.href);
        };
        const open = path => goto(path, `${registry}/`);
        // An empty parameter overrides the registry of static/config.json
        const openWithoutRegistry = path => goto(path, '');
        const started = performance.now();
        try {
            await TESTS[name]({ page, open, openWithoutRegistry });
            if (errors.length > 0) throw new Error(`errors of the page: ${errors.join('\n')}`);
        } catch (error) {
            failed.add(name);
            const setup = await page.locator('[data-testid^="setup-"]').allTextContents().catch(() => []);
            failures.push(`${name}: ${error.stack ?? error}${setup.length > 0 ? `\nthe setup: ${setup.join('\n')}` : ''}`);
        } finally {
            durations[name] = (performance.now() - started) / 1000;
            await context.close();
        }
    }
    return { failures, durations, failed, total: names.length };
}

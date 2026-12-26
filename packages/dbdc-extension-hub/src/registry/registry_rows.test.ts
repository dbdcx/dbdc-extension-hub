import { describe, expect, it } from 'vitest';

import {
    buildsQuery,
    compareVersions,
    type ExtensionBuild,
    extensionsQuery,
    formatBytes,
    formatSignature,
    isPreRelease,
    logoImage,
    matchesSearch,
    readExamples,
    readExtensionBuild,
    readExtensions,
    readFunctions,
    registryUrl,
    sortBuilds,
    sqlString,
} from './registry_rows.js';

const ROOT = new URL('https://registry.example.com/');

function extensionRow(name: string, overrides: Record<string, unknown> = {}) {
    return {
        name,
        repository: `dbdcx/${name}`,
        title: name.toUpperCase(),
        description: `The ${name}`,
        versions_file: `extensions/${name}/dbdcx-extension-versions.parquet`,
        published: 1764320000000,
        ...overrides,
    };
}

function buildRow(overrides: Record<string, unknown> = {}) {
    return {
        name: 'tpch',
        channel: 'release',
        version: '0.0.1',
        repository: 'dbdcx/dbdcx-tpch',
        commit: '442cb6842c93740c90b590f5c5940547009007c9b6433fea14f17ef5bdc34704',
        contract: '0.1.0',
        title: 'TPC-H',
        description: 'Generates the tables of TPC-H',
        published: 1764320031000,
        settings: '[]',
        functions: JSON.stringify([{ name: 'tpch_nation', kind: 'table', description: 'The nations' }]),
        examples: JSON.stringify([{ title: 'Nations', description: '', function: 'tpch_nation', statements: ['SELECT 1'] }]),
        wasm32_wasip1_file: 'extensions/tpch/release/442cb68/tpch-wasm32-wasip1.wasm',
        wasm32_wasip1_sha256: '4307ebc2f3a4dc5ccc72d60a91dbbac30c3d2a02b662e702982d0587724a5448',
        wasm32_wasip1_size: 1840220n,
        wasm32_wasip1_source: 'https://github.com/dbdcx/dbdcx-tpch/releases/download/v0.0.1/tpch-wasm32-wasip1.wasm',
        wasm64_wasip1_file: null,
        wasm64_wasip1_sha256: null,
        wasm64_wasip1_size: null,
        wasm64_wasip1_source: null,
        ...overrides,
    };
}

describe('the extensions', () => {
    it('reads the rows of dbdcx-extensions.parquet, by name', () => {
        const logo = { logo_light_theme: 'extensions/tpch/main/913e8df/logo-light-theme.svg', logo_dark_theme: null };
        const extensions = readExtensions([extensionRow('tpch', logo), extensionRow('excel')]);
        expect(extensions.map(extension => extension.name)).toEqual(['excel', 'tpch']);
        expect(extensions[1].versionsFile).toBe('extensions/tpch/dbdcx-extension-versions.parquet');
        expect(extensions[1].published.toISOString()).toBe('2025-11-28T08:53:20.000Z');
        expect(extensions[1].logo).toEqual({ lightTheme: logo.logo_light_theme, darkTheme: null, monochrome: null });
        // A row of a registry from before the logo has no columns of it
        expect(extensions[0].logo).toBeNull();
    });

    it('merges the rows of the channels of an older registry, the release first', () => {
        const extensions = readExtensions([
            extensionRow('tpch', { channel: 'main', title: 'TPC-H main', logo_light_theme: 'main.svg', published: 1764320009000 }),
            extensionRow('excel', { channel: 'main' }),
            extensionRow('tpch', { channel: 'release', title: 'TPC-H', logo_light_theme: null }),
        ]);
        expect(extensions.map(extension => extension.title)).toEqual(['EXCEL', 'TPC-H']);
        expect(extensions[1].logo?.lightTheme).toBe('main.svg');
        expect(extensions[1].published.getTime()).toBe(1764320009000);
    });

    it('matches every word of a search', () => {
        const [extension] = readExtensions([extensionRow('snowflake', { title: 'Snowflake' })]);
        expect(matchesSearch(extension, 'snow')).toBe(true);
        expect(matchesSearch(extension, 'THE snowflake')).toBe(true);
        expect(matchesSearch(extension, 'snowflake excel')).toBe(false);
        expect(matchesSearch(extension, '  ')).toBe(true);
    });
});

describe('the builds', () => {
    it('reads a row of dbdcx-extension-versions.parquet with its manifest and files', () => {
        const build = readExtensionBuild(buildRow());
        expect(build.functions).toEqual([{ name: 'tpch_nation', kind: 'table', description: 'The nations', parameters: null, returns: null }]);
        expect(build.examples[0].statements).toEqual(['SELECT 1']);
        expect(build.examples[0].kind).toBeNull();
        expect(build.files).toHaveLength(1);
        expect(build.files[0]).toMatchObject({ target: 'wasm32-wasip1', size: 1840220 });
    });

    it('reads the signatures of the functions', () => {
        const [table, scalar, none, old] = readFunctions(JSON.stringify([
            {
                name: 'read_xlsx', kind: 'table', description: '', parameters: [
                    { name: 'source', kind: 'external_source' },
                    { name: 'sheet', kind: 'scalar', type: { name: 'varchar', length: 31 }, optional: true, description: 'The name of the sheet.' },
                ],
            },
            {
                name: 'cells', kind: 'scalar', description: '', parameters: [{ name: 'range', kind: 'scalar', type: { name: 'varchar' } }],
                returns: { name: 'array', element: { name: 'numeric', precision: 18, scale: 2 } },
            },
            { name: 'now', kind: 'scalar', description: '', parameters: [], returns: 'timestamptz' },
            { name: 'old', kind: 'table', description: '' },
        ]));
        expect(table.parameters).toEqual([
            { name: 'source', type: 'external source', optional: false, description: null },
            { name: 'sheet', type: 'varchar(31)', optional: true, description: 'The name of the sheet.' },
        ]);
        expect(formatSignature(table)).toBe('read_xlsx(source, [sheet])');
        expect(formatSignature(scalar)).toBe('cells(range) → numeric(18, 2)[]');
        expect(formatSignature(none)).toBe('now() → timestamptz');
        expect(formatSignature(old)).toBeNull();
    });

    it('reads the logo of a build, the image for a light theme also for a dark one if it has none', () => {
        const build = readExtensionBuild(buildRow({ logo_light_theme: 'light.svg', logo_dark_theme: 'dark.png' }));
        expect(build.logo).toEqual({ lightTheme: 'light.svg', darkTheme: 'dark.png', monochrome: null });
        expect(logoImage(build.logo!, 'light')).toBe('light.svg');
        expect(logoImage(build.logo!, 'dark')).toBe('dark.png');
        expect(logoImage({ lightTheme: 'light.svg', darkTheme: null, monochrome: null }, 'dark')).toBe('light.svg');
        const monochrome = readExtensionBuild(buildRow({ logo_light_theme: 'light.svg', logo_monochrome: 'mono.svg' }));
        expect(monochrome.logo).toEqual({ lightTheme: 'light.svg', darkTheme: null, monochrome: 'mono.svg' });
        expect(readExtensionBuild(buildRow()).logo).toBeNull();
    });

    it('keeps the well-formed items of the JSON of a manifest', () => {
        const examples = readExamples(JSON.stringify([
            { title: 'A', statements: ['SELECT 1', 2], kind: 'scalar' },
            'not an example',
            null,
        ]));
        expect(examples).toEqual([{ title: 'A', description: '', function: '', kind: 'scalar', statements: ['SELECT 1'] }]);
        expect(readExamples('')).toEqual([]);
    });

    it('sorts the releases by version, the builds of main by when they were published', () => {
        const build = (channel: string, version: string, published: number): ExtensionBuild =>
            readExtensionBuild(buildRow({ channel, version, published }));
        const sorted = sortBuilds([
            build('main', '0.0.1', 1),
            build('release', '0.0.1', 5),
            build('main', '0.0.1', 3),
            build('release', '0.0.2-rc.1', 4),
            build('release', '0.0.10', 2),
        ]);
        expect(sorted.map(b => `${b.channel} ${b.version} ${b.published.getTime()}`)).toEqual([
            'release 0.0.10 2',
            'release 0.0.2-rc.1 4',
            'release 0.0.1 5',
            'main 0.0.1 3',
            'main 0.0.1 1',
        ]);
    });
});

describe('the versions', () => {
    it('orders as SemVer', () => {
        const versions = ['1.0.0', '1.0.0-alpha', '1.0.0-alpha.1', '1.0.0-alpha.beta', '1.0.0-beta', '1.0.0-beta.2',
            '1.0.0-beta.11', '1.0.0-rc.1', '0.10.0', '0.9.9'];
        expect([...versions].sort(compareVersions)).toEqual(['0.9.9', '0.10.0', '1.0.0-alpha', '1.0.0-alpha.1',
            '1.0.0-alpha.beta', '1.0.0-beta', '1.0.0-beta.2', '1.0.0-beta.11', '1.0.0-rc.1', '1.0.0']);
    });

    it('knows a pre-release', () => {
        expect(isPreRelease('0.0.2-rc.1')).toBe(true);
        expect(isPreRelease('0.0.2')).toBe(false);
    });
});

describe('the queries', () => {
    it('quotes a string of SQL', () => {
        expect(sqlString("it's")).toBe("'it''s'");
    });

    it('resolves the files of the registry against its root', () => {
        expect(registryUrl(new URL('https://r2.example.com/hub'), 'dbdcx-extensions.parquet').href)
            .toBe('https://r2.example.com/hub/dbdcx-extensions.parquet');
        expect(() => registryUrl(ROOT, '../secret')).toThrow();
        expect(() => registryUrl(ROOT, 'https://elsewhere.example.com/x.parquet')).toThrow();
        expect(() => registryUrl(ROOT, '/x.parquet')).toThrow();
    });

    it('reads the Parquet files of the registry', () => {
        expect(extensionsQuery(ROOT)).toContain("FROM external('https://registry.example.com/dbdcx-extensions.parquet', format => 'parquet')");
        expect(buildsQuery(ROOT, "extensions/o'brien/dbdcx-extension-versions.parquet"))
            .toContain("external('https://registry.example.com/extensions/o''brien/dbdcx-extension-versions.parquet'");
    });
});

describe('the formats', () => {
    it('formats sizes', () => {
        expect(formatBytes(512)).toBe('512 B');
        expect(formatBytes(1840220)).toBe('1.8 MB');
        expect(formatBytes(45_120_000)).toBe('45 MB');
    });
});

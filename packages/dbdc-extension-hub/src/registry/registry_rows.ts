// The rows of the Parquet files of the registry (../dbdc-extension-registry, docs/registry.md there) as the hub shows
// them:
//
// - dbdcx-extensions.parquet has a row of every channel of an extension with builds in it, with its latest build.
// - extensions/<name>/dbdcx-extension-versions.parquet has a row of every build of an extension, with its manifest:
//   the settings, the functions and the examples as JSON, and the file of every target in R2.
//
// The functions here read the rows that HyperDB returns, as plain objects, and need no browser.

/// The channels of the registry, in the order that the hub shows them
export const CHANNELS = ['release', 'main'] as const;
export type Channel = (typeof CHANNELS)[number];

/// The targets of the files of a build, the columns <target>_file, ..._sha256, ..._size and ..._source
export const TARGETS = ['wasm32-wasip1', 'wasm64-wasip1'] as const;
export type Target = (typeof TARGETS)[number];

/// A row of dbdcx-extensions.parquet: a channel of an extension with its latest build
export interface ExtensionChannel {
    name: string;
    channel: Channel;
    repository: string;
    version: string;
    commit: string;
    title: string;
    description: string;
    /// The Parquet file of the builds of the extension, relative to the root of the registry
    versionsFile: string;
    /// The number of builds in the channel
    versions: number;
    published: Date;
    /// Of the latest build
    logo: ExtensionLogo | null;
}

/// An extension with its channels, the latest release first
export interface Extension {
    name: string;
    repository: string;
    /// Of the channel that the hub shows first: release, or main without a release
    title: string;
    description: string;
    versionsFile: string;
    /// Of the first channel whose latest build has one
    logo: ExtensionLogo | null;
    channels: ExtensionChannel[];
}

export interface ExtensionSetting {
    name: string;
    description: string;
}

export interface ExtensionFunction {
    name: string;
    /// table or scalar
    kind: string;
    description: string;
    /// In SQL order. Null in manifests of contract 0.1.0, which declare none.
    parameters: ExtensionParameter[] | null;
    /// The type of the result of a scalar function
    returns: string | null;
}

export interface ExtensionParameter {
    name: string;
    /// The SQL type, or what a parameter takes that is no value, e.g. external source
    type: string;
    /// May a call leave it out?
    optional: boolean;
    /// What it means, null for one that the extension does not describe
    description: string | null;
}

export interface ExtensionExample {
    title: string;
    description: string;
    function: string;
    /// Only if a scalar and a table function have the name of the function
    kind: string | null;
    statements: string[];
}

/// The logo of a build: the paths of its images in the registry, SVG or PNG
export interface ExtensionLogo {
    lightTheme: string;
    /// Absent: the image for a light theme is shown in a dark one too
    darkTheme: string | null;
    /// An SVG of which only the alpha channel counts, to draw the logo in a color of the page. Absent: the others are shown
    monochrome: string | null;
}

/// The file of a target of a build
export interface ExtensionFile {
    target: Target;
    /// The path of the file in the registry
    file: string;
    sha256: string | null;
    size: number | null;
    /// The URL that publishing downloaded the file from
    source: string | null;
}

/// A row of dbdcx-extension-versions.parquet: a build of an extension with its manifest
export interface ExtensionBuild {
    name: string;
    channel: Channel;
    version: string;
    repository: string;
    commit: string;
    /// The version of the contract of the files
    contract: string;
    title: string;
    description: string;
    published: Date;
    settings: ExtensionSetting[];
    functions: ExtensionFunction[];
    examples: ExtensionExample[];
    files: ExtensionFile[];
    logo: ExtensionLogo | null;
}

type Row = Record<string, unknown>;

function text(row: Row, column: string): string {
    const value = row[column];
    if (typeof value !== 'string') throw new Error(`the column ${column} is not a string`);
    return value;
}

function optionalText(row: Row, column: string): string | null {
    const value = row[column];
    return typeof value === 'string' ? value : null;
}

function optionalNumber(row: Row, column: string): number | null {
    const value = row[column];
    if (typeof value === 'bigint') return Number(value);
    return typeof value === 'number' ? value : null;
}

/// A timestamp of Arrow: milliseconds since the epoch, or a Date
function timestamp(row: Row, column: string): Date {
    const value = row[column];
    if (value instanceof Date) return value;
    if (typeof value === 'number' || typeof value === 'bigint') return new Date(Number(value));
    throw new Error(`the column ${column} is not a timestamp`);
}

function channel(row: Row): Channel {
    const value = text(row, 'channel');
    if (!(CHANNELS as readonly string[]).includes(value)) throw new Error(`unknown channel ${value}`);
    return value as Channel;
}

/// A row of dbdcx-extensions.parquet
export function readExtensionChannel(row: Row): ExtensionChannel {
    return {
        name: text(row, 'name'),
        channel: channel(row),
        repository: text(row, 'repository'),
        version: text(row, 'version'),
        commit: text(row, 'commit'),
        title: text(row, 'title'),
        description: text(row, 'description'),
        versionsFile: text(row, 'versions_file'),
        versions: optionalNumber(row, 'versions') ?? 0,
        published: timestamp(row, 'published'),
        logo: readLogo(row),
    };
}

/// The channels of the extensions grouped by extension, by name, the channels of an extension in the order of CHANNELS
export function groupExtensions(rows: ExtensionChannel[]): Extension[] {
    const byName = new Map<string, ExtensionChannel[]>();
    for (const row of rows) {
        byName.set(row.name, [...(byName.get(row.name) ?? []), row]);
    }
    return [...byName.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([name, channels]) => {
            channels.sort((a, b) => CHANNELS.indexOf(a.channel) - CHANNELS.indexOf(b.channel));
            const first = channels[0];
            return {
                name,
                repository: first.repository,
                title: first.title,
                description: first.description,
                versionsFile: first.versionsFile,
                logo: channels.find(channel => channel.logo != null)?.logo ?? null,
                channels,
            };
        });
}

/// Does an extension match the words of a search, in its name, title or description?
export function matchesSearch(extension: Extension, search: string): boolean {
    const haystack = `${extension.name} ${extension.title} ${extension.description}`.toLowerCase();
    return search.toLowerCase().split(/\s+/).filter(Boolean).every(word => haystack.includes(word));
}

/// The items of a JSON array of the manifest, the ones that are objects
function jsonObjects(json: unknown): Row[] {
    if (typeof json !== 'string' || json === '') return [];
    const value: unknown = JSON.parse(json);
    return Array.isArray(value) ? objects(value) : [];
}

function objects(items: unknown[]): Row[] {
    return items.filter((item): item is Row => item != null && typeof item === 'object' && !Array.isArray(item));
}

function field(item: Row, name: string): string {
    const value = item[name];
    return typeof value === 'string' ? value : '';
}

export function readSettings(json: unknown): ExtensionSetting[] {
    return jsonObjects(json).map(item => ({ name: field(item, 'name'), description: field(item, 'description') }));
}

/// A type of the manifest as SQL writes it: a name, or a map with the name and the attributes of the type, e.g.
/// {"name": "numeric", "precision": 18, "scale": 2}
export function formatType(type: unknown): string {
    if (typeof type === 'string') return type;
    if (type == null || typeof type !== 'object') return '';
    const { name, length, precision, scale, element } = type as Row;
    if (name === 'array') return `${formatType(element)}[]`;
    const attributes = [length, precision, scale].filter(attribute => typeof attribute === 'number');
    return `${typeof name === 'string' ? name : ''}${attributes.length > 0 ? `(${attributes.join(', ')})` : ''}`;
}

function readParameter(item: Row): ExtensionParameter {
    return {
        name: field(item, 'name'),
        // Only a scalar parameter has a type, the kind of another one says what it takes
        type: item.type != null ? formatType(item.type) : field(item, 'kind').replaceAll('_', ' '),
        optional: item.optional === true,
        description: field(item, 'description') || null,
    };
}

export function readFunctions(json: unknown): ExtensionFunction[] {
    return jsonObjects(json).map(item => ({
        name: field(item, 'name'),
        kind: field(item, 'kind'),
        description: field(item, 'description'),
        parameters: Array.isArray(item.parameters) ? objects(item.parameters).map(readParameter) : null,
        returns: item.returns != null ? formatType(item.returns) : null,
    }));
}

/// How a call of a function looks, with the optional parameters in brackets, e.g. read_xlsx(source, [sheet]). Null if
/// the manifest declares no parameters.
export function formatSignature(fn: ExtensionFunction): string | null {
    if (fn.parameters == null) return null;
    const parameters = fn.parameters.map(parameter => (parameter.optional ? `[${parameter.name}]` : parameter.name));
    return `${fn.name}(${parameters.join(', ')})${fn.returns != null ? ` → ${fn.returns}` : ''}`;
}

export function readExamples(json: unknown): ExtensionExample[] {
    return jsonObjects(json).map(item => ({
        title: field(item, 'title'),
        description: field(item, 'description'),
        function: field(item, 'function'),
        kind: typeof item.kind === 'string' ? item.kind : null,
        statements: Array.isArray(item.statements)
            ? item.statements.filter((statement): statement is string => typeof statement === 'string')
            : [],
    }));
}

/// The files of the targets of a build, the targets without a file left out
export function readFiles(row: Row): ExtensionFile[] {
    return TARGETS.flatMap(target => {
        const prefix = target.replaceAll('-', '_');
        const file = optionalText(row, `${prefix}_file`);
        return file == null ? [] : [{
            target,
            file,
            sha256: optionalText(row, `${prefix}_sha256`),
            size: optionalNumber(row, `${prefix}_size`),
            source: optionalText(row, `${prefix}_source`),
        }];
    });
}

/// The logo of a row, the columns logo_light_theme, logo_dark_theme and logo_monochrome, null without one
export function readLogo(row: Row): ExtensionLogo | null {
    const lightTheme = optionalText(row, 'logo_light_theme');
    if (lightTheme == null) return null;
    return { lightTheme, darkTheme: optionalText(row, 'logo_dark_theme'), monochrome: optionalText(row, 'logo_monochrome') };
}

/// The image of a logo for a color scheme
export function logoImage(logo: ExtensionLogo, scheme: 'light' | 'dark'): string {
    return scheme === 'dark' ? logo.darkTheme ?? logo.lightTheme : logo.lightTheme;
}

/// A row of dbdcx-extension-versions.parquet
export function readExtensionBuild(row: Row): ExtensionBuild {
    return {
        name: text(row, 'name'),
        channel: channel(row),
        version: text(row, 'version'),
        repository: text(row, 'repository'),
        commit: text(row, 'commit'),
        contract: text(row, 'contract'),
        title: text(row, 'title'),
        description: text(row, 'description'),
        published: timestamp(row, 'published'),
        settings: readSettings(row.settings),
        functions: readFunctions(row.functions),
        examples: readExamples(row.examples),
        files: readFiles(row),
        logo: readLogo(row),
    };
}

const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/;

/// Is the version a pre-release, e.g. 0.0.2-rc.1?
export function isPreRelease(version: string): boolean {
    return SEMVER.exec(version)?.[4] != null;
}

/// The order of SemVer, as precedence() of registry.py: a pre-release before its release, numeric identifiers before
/// others. Versions that are no SemVer come first, by their text.
export function compareVersions(a: string, b: string): number {
    const left = SEMVER.exec(a);
    const right = SEMVER.exec(b);
    if (left == null || right == null) {
        return left != null ? 1 : right != null ? -1 : a.localeCompare(b);
    }
    for (let i = 1; i <= 3; ++i) {
        const difference = Number(left[i]) - Number(right[i]);
        if (difference !== 0) return difference;
    }
    const [preLeft, preRight] = [left[4], right[4]];
    if (preLeft == null || preRight == null) {
        return preLeft == null ? (preRight == null ? 0 : 1) : -1;
    }
    const partsLeft = preLeft.split('.');
    const partsRight = preRight.split('.');
    for (let i = 0; i < Math.min(partsLeft.length, partsRight.length); ++i) {
        const [x, y] = [partsLeft[i], partsRight[i]];
        const [numericX, numericY] = [/^\d+$/.test(x), /^\d+$/.test(y)];
        if (numericX && numericY) {
            const difference = Number(x) - Number(y);
            if (difference !== 0) return difference;
        } else if (numericX !== numericY) {
            return numericX ? -1 : 1;
        } else if (x !== y) {
            return x < y ? -1 : 1;
        }
    }
    return partsLeft.length - partsRight.length;
}

/// The builds by channel in the order of CHANNELS, the newest first: releases by version, other builds by when they
/// were published, as the registry writes them
export function sortBuilds(builds: ExtensionBuild[]): ExtensionBuild[] {
    return [...builds].sort((a, b) => {
        if (a.channel !== b.channel) return CHANNELS.indexOf(a.channel) - CHANNELS.indexOf(b.channel);
        if (a.channel === 'release') return compareVersions(b.version, a.version);
        return b.published.getTime() - a.published.getTime();
    });
}

/// A string literal of SQL
export function sqlString(value: string): string {
    return `'${value.replaceAll("'", "''")}'`;
}

/// The URL of a file of the registry, of a path relative to its root. A path that leaves the root is refused.
export function registryUrl(root: URL, file: string): URL {
    if (file.startsWith('/') || /^[a-z][a-z0-9+.-]*:/i.test(file) || file.split('/').some(part => part === '..')) {
        throw new Error(`not a path of the registry: ${file}`);
    }
    const base = root.href.endsWith('/') ? root : new URL(`${root.href}/`);
    return new URL(file, base);
}

/// The query of the extensions: dbdcx-extensions.parquet of the registry. It names no columns, so it also reads a file
/// that lacks a newer one, e.g. logo_monochrome.
export function extensionsQuery(root: URL): string {
    const url = registryUrl(root, 'dbdcx-extensions.parquet');
    return [
        'SELECT *',
        `FROM external(${sqlString(url.href)}, format => 'parquet')`,
        "ORDER BY name, CASE channel WHEN 'release' THEN 0 ELSE 1 END",
    ].join('\n');
}

/// The query of the builds of an extension: its dbdcx-extension-versions.parquet
export function buildsQuery(root: URL, versionsFile: string): string {
    const url = registryUrl(root, versionsFile);
    return [
        'SELECT *',
        `FROM external(${sqlString(url.href)}, format => 'parquet')`,
        "ORDER BY CASE channel WHEN 'release' THEN 0 ELSE 1 END, published DESC",
    ].join('\n');
}

/// The size of a file, e.g. 1.8 MB
export function formatBytes(bytes: number): string {
    if (bytes < 1000) return `${bytes} B`;
    const units = ['kB', 'MB', 'GB'];
    let value = bytes;
    let unit = -1;
    while (value >= 1000 && unit < units.length - 1) {
        value /= 1000;
        unit += 1;
    }
    return `${value.toFixed(value < 10 ? 1 : 0)} ${units[unit]}`;
}

/// The short form of a commit, as GitHub shows it
export function shortCommit(commit: string): string {
    return commit.slice(0, 7);
}

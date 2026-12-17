// The queries of the registry: HyperDB reads its Parquet files with external(), see registry_rows.ts
import type { HyperDB, HyperDBConnection } from 'hyperdb-wasm';

import {
    buildsQuery,
    extensionsQuery,
    groupExtensions,
    readExtensionBuild,
    readExtensionChannel,
    registryUrl,
    sortBuilds,
    type Extension,
    type ExtensionBuild,
} from './registry_rows.js';

/// The result of a query of the registry with its SQL, which the pages show
export interface QueryResult<T> {
    value: T;
    sql: string;
    rows: number;
    elapsedMs: number;
}

/// The message of an error of HyperDB, with its detail and hint
export function describeError(error: unknown): string {
    if (!(error instanceof Error)) return String(error);
    const { detail, hint } = error as Error & { detail?: string; hint?: string };
    return [error.message, detail, hint].filter(part => part != null && part !== '').join('\n');
}

export class RegistryClient {
    /// The queries run one after the other on the one connection
    private queue: Promise<unknown> = Promise.resolve();

    private constructor(
        private readonly database: HyperDB,
        private readonly connection: HyperDBConnection,
        /// The root of the registry, which the paths of its Parquet files are relative to
        readonly root: URL,
    ) { }

    static async open(database: HyperDB, root: URL): Promise<RegistryClient> {
        return new RegistryClient(database, await database.connect(), root);
    }

    /// The URL of a file of the registry, e.g. the file of a build
    fileUrl(path: string): URL {
        return registryUrl(this.root, path);
    }

    private run<T>(sql: string, read: (rows: Record<string, unknown>[]) => T): Promise<QueryResult<T>> {
        const result = this.queue.catch(() => undefined).then(async () => {
            const started = performance.now();
            const table = await this.connection.query(sql);
            const rows = table.toArray().map(row => row.toJSON() as Record<string, unknown>);
            return { value: read(rows), sql, rows: rows.length, elapsedMs: performance.now() - started };
        });
        this.queue = result;
        return result;
    }

    /// The extensions of dashql-extensions.parquet with their channels
    listExtensions(): Promise<QueryResult<Extension[]>> {
        return this.run(extensionsQuery(this.root), rows => groupExtensions(rows.map(readExtensionChannel)));
    }

    /// The builds of an extension of its dashql-extension-versions.parquet, the newest of a channel first
    listBuilds(extension: Extension): Promise<QueryResult<ExtensionBuild[]>> {
        return this.run(buildsQuery(this.root, extension.versionsFile), rows => sortBuilds(rows.map(readExtensionBuild)));
    }

    async close(): Promise<void> {
        await this.connection.close().catch(() => undefined);
        await this.database.terminate();
    }
}

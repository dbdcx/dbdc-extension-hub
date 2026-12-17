// The HyperDB of the hub: hyperdb-wasm in a worker with the files that the app serves, which reads the Parquet files of
// the registry over HTTP. The aliases @hub/hyperdb-wasm* are defined in vite.config.tpl.ts. The database is in memory:
// the hub writes nothing, every query reads the registry.
import { HyperDB, type SetupProgress } from 'hyperdb-wasm';

import engineUrl from '@hub/hyperdb-wasm-js?url';
import workerUrl from '@hub/hyperdb-wasm-worker?url';
import wasmUrl from '@hub/hyperdb-wasm?url';

export type { SetupProgress };

/// The settings of the engine: external() may read files over HTTP, from any host, the registry is a setting of the
/// deployment (static/config.json)
export const HYPERDB_SETTINGS = {
    experimental_external_http_location: true,
    http_location_allowlist: ['*'],
};

/// Start HyperDB, the progress reports the download of its WebAssembly
export async function startHyperDB(onProgress?: (progress: SetupProgress) => void): Promise<HyperDB> {
    return await HyperDB.create({
        worker: 'url',
        storage: 'memory',
        workerUrl: new URL(workerUrl, import.meta.url),
        engineUrl: new URL(engineUrl, import.meta.url),
        wasmUrl: new URL(wasmUrl, import.meta.url),
        settings: HYPERDB_SETTINGS,
        onSetupProgress: onProgress,
    });
}

// The registry of the pages: the setup of HyperDB for it, and the results of its queries, which stay while the pages
// change. The pages read them with useExtensions() and useExtensionBuilds().
import * as React from 'react';

import { loadAppConfig, registryRoot, type AppConfig } from '../config/app_config.js';
import { pageIsolation } from '../app/isolation.js';
import { startHyperDB, type SetupProgress } from './hyperdb.js';
import { describeError, RegistryClient, type QueryResult } from './registry_client.js';
import type { Extension, ExtensionBuild } from './registry_rows.js';

/// The steps of the setup, in their order
export type SetupStep = 'config' | 'isolation' | 'hyperdb' | 'registry';

export type RegistrySetup =
    | { status: 'running'; step: SetupStep; progress: SetupProgress | null }
    | { status: 'unconfigured'; config: AppConfig }
    | { status: 'ready'; config: AppConfig; client: RegistryClient }
    | { status: 'failed'; step: SetupStep; error: string };

/// A result that loads
export type Loadable<T> =
    | { status: 'loading' }
    | { status: 'ready'; result: QueryResult<T> }
    | { status: 'failed'; error: string };

interface RegistryContextValue {
    setup: RegistrySetup;
    extensions: Loadable<Extension[]> | null;
    builds: ReadonlyMap<string, Loadable<ExtensionBuild[]>>;
    loadExtensions: (force?: boolean) => void;
    loadBuilds: (extension: Extension, force?: boolean) => void;
}

const RegistryContext = React.createContext<RegistryContextValue | null>(null);

function useRegistryContext(): RegistryContextValue {
    const context = React.useContext(RegistryContext);
    if (context == null) throw new Error('outside of a RegistryProvider');
    return context;
}

/// The setup of the page, one for its lifetime: HyperDB stays up while the pages change
const SETUP = (() => {
    let current: RegistrySetup = { status: 'running', step: 'config', progress: null };
    let started = false;
    const listeners = new Set<() => void>();
    const update = (next: RegistrySetup) => {
        current = next;
        for (const listener of listeners) listener();
    };
    const run = async () => {
        let step: SetupStep = 'config';
        try {
            const config = await loadAppConfig();
            const root = registryRoot(config);
            if (root == null) {
                update({ status: 'unconfigured', config });
                return;
            }
            step = 'isolation';
            update({ status: 'running', step, progress: null });
            const isolation = pageIsolation();
            if (!isolation.isolated) throw new Error(isolation.reason);
            step = 'hyperdb';
            update({ status: 'running', step, progress: null });
            const database = await startHyperDB(progress => update({ status: 'running', step: 'hyperdb', progress }));
            step = 'registry';
            update({ status: 'running', step, progress: null });
            update({ status: 'ready', config, client: await RegistryClient.open(database, root) });
        } catch (error) {
            update({ status: 'failed', step, error: describeError(error) });
        }
    };
    return {
        subscribe(listener: () => void): () => void {
            listeners.add(listener);
            if (!started) {
                started = true;
                void run();
            }
            return () => listeners.delete(listener);
        },
        get: () => current,
    };
})();

/// Set up HyperDB and the registry, once for the page
function useSetup(): RegistrySetup {
    return React.useSyncExternalStore(SETUP.subscribe, SETUP.get);
}

export function RegistryProvider(props: { children: React.ReactNode }): React.ReactElement {
    const setup = useSetup();
    const client = setup.status === 'ready' ? setup.client : null;
    const [extensions, setExtensions] = React.useState<Loadable<Extension[]> | null>(null);
    const [builds, setBuilds] = React.useState<ReadonlyMap<string, Loadable<ExtensionBuild[]>>>(new Map());
    // What loads or loaded, so that a page that mounts again does not query again
    const requested = React.useRef(new Set<string>());

    const loadExtensions = React.useCallback((force = false) => {
        if (client == null || (!force && requested.current.has(''))) return;
        requested.current.add('');
        setExtensions({ status: 'loading' });
        client.listExtensions().then(
            result => setExtensions({ status: 'ready', result }),
            error => setExtensions({ status: 'failed', error: describeError(error) }),
        );
    }, [client]);

    const loadBuilds = React.useCallback((extension: Extension, force = false) => {
        const key = `builds:${extension.name}`;
        if (client == null || (!force && requested.current.has(key))) return;
        requested.current.add(key);
        const set = (value: Loadable<ExtensionBuild[]>) => setBuilds(current => new Map(current).set(extension.name, value));
        set({ status: 'loading' });
        client.listBuilds(extension).then(
            result => set({ status: 'ready', result }),
            error => set({ status: 'failed', error: describeError(error) }),
        );
    }, [client]);

    const value = React.useMemo(
        () => ({ setup, extensions, builds, loadExtensions, loadBuilds }),
        [setup, extensions, builds, loadExtensions, loadBuilds],
    );
    return <RegistryContext.Provider value={value}>{props.children}</RegistryContext.Provider>;
}

/// The setup of the registry
export function useRegistrySetup(): RegistrySetup {
    return useRegistryContext().setup;
}

/// The client of the registry once it is set up
export function useRegistryClient(): RegistryClient | null {
    const { setup } = useRegistryContext();
    return setup.status === 'ready' ? setup.client : null;
}

/// The extensions of the registry, loaded on the first use, and a reload
export function useExtensions(): [Loadable<Extension[]> | null, () => void] {
    const { extensions, loadExtensions } = useRegistryContext();
    React.useEffect(() => loadExtensions(), [loadExtensions]);
    const reload = React.useCallback(() => loadExtensions(true), [loadExtensions]);
    return [extensions, reload];
}

/// The builds of an extension, loaded on the first use, and a reload
export function useExtensionBuilds(extension: Extension | null): [Loadable<ExtensionBuild[]> | null, () => void] {
    const { builds, loadBuilds } = useRegistryContext();
    React.useEffect(() => {
        if (extension != null) loadBuilds(extension);
    }, [extension, loadBuilds]);
    const reload = React.useCallback(() => {
        if (extension != null) loadBuilds(extension, true);
    }, [extension, loadBuilds]);
    return [extension == null ? null : builds.get(extension.name) ?? null, reload];
}

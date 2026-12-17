// The config of the deployment, static/config.json next to the page, with the URL of the registry. The dev server
// serves the same file.

export interface AppConfig {
    registry: {
        /// The root of the registry, where dashql-extensions.parquet is. Empty if the deployment has none.
        url: string;
        /// The repository of the lists of the registry on GitHub, e.g. dbdcx/dbdc-extension-registry
        repository: string;
    };
}

/// The query parameter of the page that overrides the registry of the config, e.g. one that `registry.py publish
/// --local` wrote and a local server serves: https://<hub>/?registry=http://localhost:8080/
export const REGISTRY_PARAMETER = 'registry';

export async function loadAppConfig(): Promise<AppConfig> {
    const response = await fetch(new URL('static/config.json', document.baseURI), { cache: 'no-cache' });
    if (!response.ok) throw new Error(`static/config.json: ${response.status} ${response.statusText}`);
    const json = (await response.json()) as Partial<AppConfig>;
    return {
        registry: {
            url: json.registry?.url ?? '',
            repository: json.registry?.repository ?? 'dbdcx/dbdc-extension-registry',
        },
    };
}

/// The root of the registry: the query parameter of the page, else the config. Null without either.
export function registryRoot(config: AppConfig, location: Location = window.location): URL | null {
    const override = new URLSearchParams(location.search).get(REGISTRY_PARAMETER);
    const url = override ?? config.registry.url;
    if (url.trim() === '') return null;
    const root = new URL(url, document.baseURI);
    return root.href.endsWith('/') ? root : new URL(`${root.href}/`);
}

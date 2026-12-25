// The URLs of the pages. The router shares the query of the URL with the parameter `registry`, so a link to another page
// keeps it: a reload or a copied link reads the same registry.
import { useLocation, type Path } from 'react-router-dom';

import { REGISTRY_PARAMETER } from '../config/app_config.js';

/// The path of the landing page
export const LANDING_PATH = '/';

/// The path of the list of the extensions, _redirects rewrites it to the entrypoint
export const EXTENSIONS_PATH = '/extensions';

/// The path of the page of an extension, _redirects rewrites it to the entrypoint
export function extensionPath(name: string): string {
    return `/extensions/${encodeURIComponent(name)}`;
}

/// The location of another page: its path with the registry of the current query, without the other parameters
export function pageLocation(pathname: string, search: string): Partial<Path> {
    const registry = new URLSearchParams(search).get(REGISTRY_PARAMETER);
    return { pathname, search: registry == null ? '' : `?${new URLSearchParams({ [REGISTRY_PARAMETER]: registry })}` };
}

/// pageLocation() with the query of the current page
export function usePageLocation(): (pathname: string) => Partial<Path> {
    const { search } = useLocation();
    return pathname => pageLocation(pathname, search);
}

// Cross-origin isolation of the page, which HyperDB needs for the SharedArrayBuffer of its threads. The response of the
// page isolates it: _headers on Cloudflare Pages, the dev server with the same headers.

/// How the page is isolated: by the headers of its response, or not, with the reason
export type Isolation = { isolated: true } | { isolated: false; reason: string };

/// Is the page isolated, or why not
export function pageIsolation(): Isolation {
    if (globalThis.crossOriginIsolated) return { isolated: true };
    return {
        isolated: false,
        reason:
            'The page is not cross-origin isolated: its response needs the headers Cross-Origin-Opener-Policy: same-origin and Cross-Origin-Embedder-Policy: require-corp.',
    };
}

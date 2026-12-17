// A Cloudflare Worker that serves the registry of extensions.dbdcx.dev under another domain, for networks that block
// dbdcx.dev. It passes every request on unchanged but for the host, so Origin and Range reach R2, and its CORS and
// caching headers come back. The paths of the Parquet files are relative to the root, so they hold under any domain.

/// The domain of the registry, that of its R2 bucket
export const REGISTRY = 'extensions.dbdcx.dev';

export default {
    async fetch(request) {
        if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method)) {
            return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD, OPTIONS' } });
        }
        const url = new URL(request.url);
        url.protocol = 'https:';
        url.hostname = REGISTRY;
        url.port = '';
        return fetch(new Request(url, request));
    },
};

// A Cloudflare Worker that serves the registry of extensions.dbdcx.dev under another domain, for networks that block
// dbdcx.dev. It passes every request on unchanged but for the host, so Range reaches R2 and its caching headers come
// back. The paths of the Parquet files are relative to the root, so they hold under any domain.
//
// CORS is that of the bucket, which allows its own list of origins, except for the origins of HUBS: the hub on Cloudflare
// Pages, which the bucket does not list. For them the Worker answers with the rules of the bucket itself.

/// The domain of the registry, that of its R2 bucket
export const REGISTRY = 'extensions.dbdcx.dev';

/// The origins that the Worker allows, besides those of the bucket
export const HUBS = ['https://dbdc-extension-hub.pages.dev'];

/// The CORS rules of the bucket, for HUBS
const CORS = {
    'Access-Control-Allow-Methods': 'GET, HEAD',
    'Access-Control-Allow-Headers': 'Range',
    'Access-Control-Expose-Headers': 'Content-Range, Content-Length, Accept-Ranges, ETag',
    'Access-Control-Max-Age': '3600',
};

export default {
    async fetch(request) {
        if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method)) {
            return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD, OPTIONS' } });
        }
        const url = new URL(request.url);
        url.protocol = 'https:';
        url.hostname = REGISTRY;
        url.port = '';
        const origin = request.headers.get('Origin');
        if (!HUBS.includes(origin)) {
            return fetch(new Request(url, request));
        }
        const cors = { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' };
        if (request.method === 'OPTIONS') {
            return new Response(null, { status: 204, headers: { ...cors, ...CORS } });
        }
        const upstream = new Request(url, request);
        upstream.headers.delete('Origin');
        const response = await fetch(upstream);
        const answer = new Response(response.body, response);
        for (const [name, value] of Object.entries({ ...cors, ...CORS })) {
            answer.headers.set(name, value);
        }
        return answer;
    },
};

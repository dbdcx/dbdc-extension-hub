// The servers of the browser test: the bundle as Cloudflare Pages serves it, and the registry as R2 serves it
import { createReadStream, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';

const mimeTypes = {
    '.css': 'text/css; charset=utf-8',
    '.html': 'text/html; charset=utf-8',
    '.ico': 'image/x-icon',
    '.js': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.parquet': 'application/vnd.apache.parquet',
    '.png': 'image/png',
    '.svg': 'image/svg+xml',
    '.ttf': 'font/ttf',
    '.wasm': 'application/wasm',
};

async function listen(server) {
    await new Promise((resolveListening, reject) => {
        server.once('error', reject);
        server.listen(0, '127.0.0.1', resolveListening);
    });
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('The server did not bind a TCP port');
    const close = async () => {
        server.closeIdleConnections();
        server.closeAllConnections();
        await new Promise(resolveClosed => server.close(resolveClosed));
    };
    return { url: `http://127.0.0.1:${address.port}`, close };
}

/// The file of a path below the root, null outside of it
function fileOf(root, pathname) {
    const file = resolve(join(root, normalize(pathname)));
    return file === root || file.startsWith(`${root}${sep}`) ? file : null;
}

/// The regular expression of a URL pattern where `*` matches any characters
function urlPattern(pattern) {
    return new RegExp(`^${pattern.split('*').map(part => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*')}$`);
}

// The rules of the _headers file of the bundle, adapted from test/static_server.mjs of DashQL. A line without
// indentation is a URL pattern where `*` matches any characters, the indented `Name: value` lines below it are its
// headers. The headers of every matching rule apply, a header of several rules joins their values with a comma, as on
// Pages.
function readHeaderRules(file) {
    const rules = [];
    for (const line of readFileSync(file, 'utf8').split('\n')) {
        if (line.trim() === '' || line.trimStart().startsWith('#')) continue;
        if (!/^\s/.test(line)) {
            rules.push({ pattern: urlPattern(line.trim()), headers: [] });
            continue;
        }
        const separator = line.indexOf(':');
        if (separator < 0 || rules.length === 0) throw new Error(`_headers: cannot read the line "${line}"`);
        rules.at(-1).headers.push([line.slice(0, separator).trim(), line.slice(separator + 1).trim()]);
    }
    return rules;
}

// The rewrites of the _redirects file of the bundle, lines of `<pattern> <path> 200` with at most one `*`
function readRewrites(file) {
    return readFileSync(file, 'utf8').split('\n').map(line => line.trim()).filter(line => line !== '' && !line.startsWith('#')).map(line => {
        const [source, target, status] = line.split(/\s+/);
        if (status !== '200' || target.includes(':')) throw new Error(`_redirects: cannot read the line "${line}"`);
        return { pattern: urlPattern(source), target };
    });
}

/// Serve a bundle like Cloudflare Pages: the rewrites of its _redirects file, which come before the files, the headers
/// of its _headers file for the path of the request, and index.html for any other path without an extension, since the
/// bundle has no 404.html. `responses` collects the path and the headers of every response.
export async function serveLikeCloudflarePages(bundle) {
    const root = resolve(bundle);
    const headerRules = readHeaderRules(join(root, '_headers'));
    const rewrites = readRewrites(join(root, '_redirects'));
    const responses = [];
    const server = createServer((request, response) => {
        const pathname = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname);
        const path = rewrites.find(({ pattern }) => pattern.test(pathname))?.target ?? pathname;
        const file = fileOf(root, path === '/' || extname(path) === '' ? 'index.html' : path);
        let size;
        try {
            if (file == null || !statSync(file).isFile()) throw new Error('Not a file');
            size = statSync(file).size;
        } catch {
            response.writeHead(404).end('Not found');
            return;
        }
        const headers = { 'Content-Length': String(size), 'Content-Type': mimeTypes[extname(file)] ?? 'application/octet-stream' };
        const matched = {};
        for (const rule of headerRules) {
            if (!rule.pattern.test(pathname)) continue;
            for (const [name, value] of rule.headers) {
                matched[name] = matched[name] == null ? value : `${matched[name]}, ${value}`;
            }
        }
        Object.assign(headers, matched);
        responses.push({ pathname, headers });
        response.writeHead(200, headers);
        createReadStream(file).pipe(response);
    });
    return { ...(await listen(server)), responses };
}

/// Serve a registry like the public bucket of R2: CORS for any origin with the header Range, and ranges
export async function serveLikeR2(directory) {
    const root = resolve(directory);
    const cors = {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, HEAD',
        'Access-Control-Allow-Headers': 'Range',
        'Access-Control-Expose-Headers': 'Content-Length, Content-Range, Accept-Ranges, ETag',
    };
    const server = createServer((request, response) => {
        if (request.method === 'OPTIONS') {
            response.writeHead(204, { ...cors, 'Access-Control-Max-Age': '600' }).end();
            return;
        }
        const pathname = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname);
        const file = fileOf(root, pathname);
        let size;
        try {
            if (file == null || !statSync(file).isFile()) throw new Error('Not a file');
            size = statSync(file).size;
        } catch {
            response.writeHead(404, cors).end('Not found');
            return;
        }
        const headers = { ...cors, 'Accept-Ranges': 'bytes', 'Content-Type': mimeTypes[extname(file)] ?? 'application/octet-stream' };
        const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.range ?? '');
        if (range == null) {
            response.writeHead(200, { ...headers, 'Content-Length': String(size) });
            if (request.method === 'HEAD') response.end();
            else createReadStream(file).pipe(response);
            return;
        }
        const start = Number(range[1]);
        const end = range[2] === '' ? size - 1 : Math.min(Number(range[2]), size - 1);
        response.writeHead(206, { ...headers, 'Content-Length': String(end - start + 1), 'Content-Range': `bytes ${start}-${end}/${size}` });
        if (request.method === 'HEAD') response.end();
        else createReadStream(file, { start, end }).pipe(response);
    });
    return listen(server);
}

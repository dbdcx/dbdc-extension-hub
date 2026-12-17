// The Worker with a fetch that records what it is asked for, instead of R2
import assert from 'node:assert/strict';
import { test } from 'node:test';

import worker, { HUBS, REGISTRY } from './worker.mjs';

/// The requests that the Worker passed on, and its response
async function serve(input, init) {
    const requests = [];
    const fetch = globalThis.fetch;
    globalThis.fetch = async (request) => {
        requests.push(request);
        const cors = request.headers.has('Origin') ? { 'Access-Control-Allow-Origin': request.headers.get('Origin') } : {};
        return new Response('parquet', { status: 206, headers: { 'Content-Range': 'bytes 0-3/7', ...cors } });
    };
    try {
        return { response: await worker.fetch(new Request(input, init)), requests };
    } finally {
        globalThis.fetch = fetch;
    }
}

test('passes a request on to the registry, with its path, query and headers', async () => {
    const { response, requests } = await serve('https://extensions.dbdc.studio/extensions/dbdcx-tpch/x.parquet?v=1', {
        headers: { Origin: 'https://hub.pages.dev', Range: 'bytes=0-3' },
    });
    assert.equal(requests.length, 1);
    assert.equal(requests[0].url, `https://${REGISTRY}/extensions/dbdcx-tpch/x.parquet?v=1`);
    assert.equal(requests[0].method, 'GET');
    assert.equal(requests[0].headers.get('Origin'), 'https://hub.pages.dev');
    assert.equal(requests[0].headers.get('Range'), 'bytes=0-3');
    assert.equal(response.status, 206);
    assert.equal(response.headers.get('Access-Control-Allow-Origin'), 'https://hub.pages.dev');
    assert.equal(await response.text(), 'parquet');
});

test('passes on HEAD and the preflight of CORS', async () => {
    for (const method of ['HEAD', 'OPTIONS']) {
        const { requests } = await serve('http://localhost:8787/dashql-extensions.parquet', { method });
        assert.equal(requests[0].method, method);
        assert.equal(requests[0].url, `https://${REGISTRY}/dashql-extensions.parquet`);
    }
});

test('refuses to write', async () => {
    for (const method of ['PUT', 'POST', 'DELETE']) {
        const { response, requests } = await serve('https://extensions.dbdc.studio/x', { method, body: 'x' });
        assert.equal(response.status, 405);
        assert.equal(requests.length, 0);
    }
});

test('answers CORS itself for the hubs that the bucket does not list', async () => {
    const [hub] = HUBS;
    const preflight = await serve('https://extensions.dbdc.studio/dashql-extensions.parquet', {
        method: 'OPTIONS',
        headers: { Origin: hub, 'Access-Control-Request-Method': 'GET', 'Access-Control-Request-Headers': 'range' },
    });
    assert.equal(preflight.requests.length, 0);
    assert.equal(preflight.response.status, 204);
    assert.equal(preflight.response.headers.get('Access-Control-Allow-Origin'), hub);
    assert.equal(preflight.response.headers.get('Access-Control-Allow-Headers'), 'Range');

    const { response, requests } = await serve('https://extensions.dbdc.studio/dashql-extensions.parquet', {
        headers: { Origin: hub, Range: 'bytes=0-3' },
    });
    assert.equal(requests[0].headers.get('Origin'), null);
    assert.equal(requests[0].headers.get('Range'), 'bytes=0-3');
    assert.equal(response.status, 206);
    assert.equal(response.headers.get('Access-Control-Allow-Origin'), hub);
    assert.equal(response.headers.get('Vary'), 'Origin');
    assert.match(response.headers.get('Access-Control-Expose-Headers'), /Content-Range/);
    assert.equal(response.headers.get('Content-Range'), 'bytes 0-3/7');
});

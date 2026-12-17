// The Worker with a fetch that records what it is asked for, instead of R2
import assert from 'node:assert/strict';
import { test } from 'node:test';

import worker, { REGISTRY } from './worker.mjs';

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
        const { requests } = await serve('http://localhost:8787/dashql-extensions.parquet', {
            method,
            headers: { Origin: 'https://hub.pages.dev', 'Access-Control-Request-Method': 'GET' },
        });
        assert.equal(requests[0].headers.get('Access-Control-Request-Method'), 'GET');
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


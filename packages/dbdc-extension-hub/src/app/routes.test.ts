import { describe, expect, it } from 'vitest';

import { extensionPath, pageLocation } from './routes.js';

describe('pageLocation', () => {
    it('keeps the registry and drops the parameters of the page', () => {
        expect(pageLocation(extensionPath('tpch'), '?q=tp&registry=http%3A%2F%2Flocalhost%3A8080%2F'))
            .toEqual({ pathname: '/extensions/tpch', search: '?registry=http%3A%2F%2Flocalhost%3A8080%2F' });
        expect(pageLocation('/', '?tab=builds')).toEqual({ pathname: '/', search: '' });
    });

    it('keeps an empty registry, which overrides the config', () => {
        expect(pageLocation('/', '?registry=').search).toBe('?registry=');
    });
});

// The unit tests of the modules that need no browser, e.g. the rows of the registry
export default {
    test: {
        environment: 'node',
        include: ['src/**/*.test.ts'],
    },
};

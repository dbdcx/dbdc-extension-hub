import { describe, expect, it } from 'vitest';

import { BLOCK_SIZE, cloudColumns, extensionColumns } from './cloud_blocks.js';

describe('cloudColumns', () => {
    it('keeps every block inside of its cell', () => {
        for (const { cell, x, y, width, height } of cloudColumns()) {
            expect(Math.abs(x - cell[0] * BLOCK_SIZE) + width / 2).toBeLessThanOrEqual(BLOCK_SIZE / 2 + 1e-9);
            expect(Math.abs(y - cell[1] * BLOCK_SIZE) + height / 2).toBeLessThanOrEqual(BLOCK_SIZE / 2 + 1e-9);
        }
    });
});

describe('extensionColumns', () => {
    const slots = extensionColumns(cloudColumns());

    it('finds whole blocks for the extensions, apart from each other', () => {
        expect(slots.length).toBeGreaterThan(22);
        for (const [i, a] of slots.entries()) {
            expect(a.width).toBeCloseTo(BLOCK_SIZE);
            expect(a.height).toBeCloseTo(BLOCK_SIZE);
            for (const b of slots.slice(i + 1)) expect(Math.hypot(a.cell[0] - b.cell[0], a.cell[1] - b.cell[1])).toBeGreaterThanOrEqual(2);
        }
    });

    it('reaches the sides, the top and the bottom of the cloud with the first extensions', () => {
        const range = (columns: typeof slots, axis: 0 | 1) => {
            const cells = columns.map(({ cell }) => cell[axis]);
            return Math.max(...cells) - Math.min(...cells);
        };
        const first = slots.slice(0, 6);
        expect(range(first, 0)).toBeGreaterThan(range(cloudColumns(), 0) * 0.75);
        expect(range(first, 1)).toBeGreaterThan(range(cloudColumns(), 1) * 0.6);
    });

    it('spreads the first extensions', () => {
        const first = slots.slice(0, 6);
        for (const [i, a] of first.entries()) {
            for (const b of first.slice(i + 1)) expect(Math.hypot(a.cell[0] - b.cell[0], a.cell[1] - b.cell[1])).toBeGreaterThan(4);
        }
    });
});

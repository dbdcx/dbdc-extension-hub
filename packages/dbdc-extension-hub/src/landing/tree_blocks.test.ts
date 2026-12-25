import { describe, expect, it } from 'vitest';

import { BLOCK_SIZE } from './cloud_blocks.js';
import { treeShape } from './tree_blocks.js';

describe('treeShape', () => {
    const { columns, slots } = treeShape();

    it('is symmetric and widens to the bottom', () => {
        const cells = new Set(columns.map(({ cell }) => cell.join()));
        for (const { cell: [x, y] } of columns) expect(cells.has([-x, y].join())).toBe(true);
        const width = (row: number) => columns.filter(({ cell }) => cell[1] === row).length;
        expect(width(-8)).toBeGreaterThan(width(-2));
        expect(width(-2)).toBeGreaterThan(width(4));
    });

    it('has room for the extensions', () => {
        expect(slots.length).toBeGreaterThan(22);
        for (const slot of slots) {
            expect(columns).toContain(slot);
            const above = columns.find(({ cell }) => cell[0] === slot.cell[0] && cell[1] === slot.cell[1] + 1);
            expect(above!.depth - slot.depth).toBeLessThan(BLOCK_SIZE / 2);
        }
    });
});

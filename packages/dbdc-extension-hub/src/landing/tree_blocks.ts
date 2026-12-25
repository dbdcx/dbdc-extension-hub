// The easter egg of the landing page, ?hohoho=1: a Christmas tree in place of the cloud, of the same blocks
import { BLOCK_SIZE, createColumns, extensionColumns, type BlockShape, type Column, type Palette } from './cloud_blocks.js';

/// The tiers of the tree from the top to the bottom, cones that widen downwards
const TIERS = [
    { top: 1.52, bottom: 0.48, radiusTop: 0.08, radiusBottom: 0.86 },
    { top: 0.48, bottom: -0.56, radiusTop: 0.5, radiusBottom: 1.3 },
    { top: -0.56, bottom: -1.62, radiusTop: 0.86, radiusBottom: 1.76 },
];
/// How far a tier reaches to the viewer, as a part of its radius
const ROUNDNESS = 0.75;

const TRUNK = { bottom: -2.18, radius: 0.29 };

/// A diamond with its middle on a row of the grid, few blocks do not show more points
const STAR = { y: 9 * BLOCK_SIZE, radius: 0.42, depth: 0.3 };

/// The needles have the colors of the cloud, the rest are lighter and darker shades of them
const BARK: Palette = { shadow: [10, 30, 35], light: [20, 58, 60] };
const STAR_SHADE: Palette = { shadow: [30, 98, 94], light: [72, 196, 176] };
const ORNAMENT: Palette = { shadow: [22, 74, 76], light: [52, 148, 138] };

/// One of so many blocks is an ornament
const ORNAMENT_CYCLE = 9;

/// The distance of the front of the tree from its middle, 0 outside
function surface(x: number, y: number): number {
    if (Math.abs(x) + Math.abs(y - STAR.y) < STAR.radius) return STAR.depth;
    const tier = TIERS.find(({ top, bottom }) => y <= top && y > bottom);
    if (tier != null) {
        const radius = tier.radiusTop + (tier.radiusBottom - tier.radiusTop) * ((tier.top - y) / (tier.top - tier.bottom));
        return ROUNDNESS * Math.sqrt(Math.max(0, radius ** 2 - x ** 2));
    }
    return y <= TIERS[TIERS.length - 1].bottom && y > TRUNK.bottom ? Math.sqrt(Math.max(0, TRUNK.radius ** 2 - x ** 2)) : 0;
}

function palette(column: Column, slots: ReadonlySet<Column>): Palette | undefined {
    const { cell: [x, y], width, height } = column;
    if (column.y > TIERS[0].top - BLOCK_SIZE / 2) return STAR_SHADE;
    if (column.y < TIERS[TIERS.length - 1].bottom) return BARK;
    // The logos have calm blocks, and the ornaments are whole
    if (slots.has(column) || Math.min(width, height) < BLOCK_SIZE * 0.99) return undefined;
    return (x * 5 + y * 3) % ORNAMENT_CYCLE === 0 ? ORNAMENT : undefined;
}

/// Is the front of a block whole and visible? The view is from above, so a block above it must not be further out.
function isVisible(column: Column, columns: Column[]): boolean {
    const { cell: [x, y], depth } = column;
    const beside = (dx: number, dy: number) => columns.find(({ cell }) => cell[0] === x + dx && cell[1] === y + dy);
    const [left, right, above] = [beside(-1, 0), beside(1, 0), beside(0, 1)];
    return Math.min(column.width, column.height) > BLOCK_SIZE * 0.99
        && left != null && right != null && above != null
        && Math.max(left.depth, right.depth) - depth < BLOCK_SIZE
        && above.depth <= depth;
}

export function treeShape(): BlockShape {
    const columns = createColumns(surface, [10, 12]);
    const needles = columns.filter(({ y }) => y < TIERS[0].top && y > TIERS[TIERS.length - 1].bottom);
    const slots = extensionColumns(needles, isVisible);
    const taken = new Set(slots);
    for (const column of columns) column.palette = palette(column, taken);
    return { width: 4, height: 4.7, columns, slots };
}

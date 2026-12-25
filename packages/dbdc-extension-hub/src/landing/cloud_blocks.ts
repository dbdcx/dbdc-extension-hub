// The cloud of the landing page as blocks: columns on a grid whose fronts follow the round surface of the cloud, and the
// ones that show an extension. block_cloud_renderer.ts draws them.

export type Vector = readonly [x: number, y: number, z: number];
export type Color = readonly [r: number, g: number, b: number];

/// The colors of a block, away from the light and facing it
export interface Palette {
    shadow: Color;
    light: Color;
}

/// The edge of a cell of the grid, in the units of the puffs
export const BLOCK_SIZE = 0.19;

/// The units of the logo of Salesforce in a unit of the puffs, and its middle
const LOGO_SCALE = 58;
const LOGO_MIDDLE = [136, 96] as const;

/// A puff on a circle of the logo, `z` is its radius to the viewer in units of the puffs
function puff(x: number, y: number, radiusX: number, radiusY: number, z: number): { center: readonly [x: number, y: number]; radius: Vector } {
    return {
        center: [(x - LOGO_MIDDLE[0]) / LOGO_SCALE, (LOGO_MIDDLE[1] - y) / LOGO_SCALE],
        radius: [radiusX / LOGO_SCALE, radiusY / LOGO_SCALE, z],
    };
}

/// The puffs of the cloud, ellipsoids: x to the right, y up, z to the viewer. The outer ones have the arcs of the outline
/// of the logo of Salesforce, the one at the left is a little bigger. The one in the middle bulges to the viewer and stays inside of that outline.
const PUFFS = [
    puff(71, 53.3, 52.9, 52.9, 0.8),
    puff(147.5, 54.5, 48, 48, 0.82),
    puff(213.2, 85.5, 59, 59, 0.85),
    puff(164.2, 122.9, 42.7, 42.7, 0.78),
    puff(100.4, 142, 49, 49, 0.8),
    puff(42, 109, 50, 48, 0.95),
    puff(140, 98, 66, 56, 1.05),
    // Fills the dip between the ones at the left and the middle
    puff(82, 98, 46, 42, 0.86),
];

/// The cells of the grid that hold the puffs, to each side
const EXTENT = [14, 10] as const;

/// The points of a cell in each direction that tell how much of it the cloud covers
const SAMPLES = 6;

/// The direction to the light, from the upper left
const SUN: Vector = [-0.3, 0.77, 0.56];

/// A block: a column from the inside of the cloud to its front
export interface Column {
    cell: readonly [x: number, y: number];
    /// The middle and the size of its front. At the outline the block shrinks to the part of the cell that the cloud
    /// covers, which rounds the outline off.
    x: number;
    y: number;
    width: number;
    height: number;
    /// The distance of the front from the middle of the cloud
    depth: number;
    /// How much its place on the surface faces the light, from 0 to 1
    light: number;
    /// Without one the block has the colors of the cloud
    palette?: Palette;
}

/// What the blocks build
export interface BlockShape {
    /// The size in the units of the puffs, with some room around it
    width: number;
    height: number;
    columns: Column[];
    /// The columns that show an extension, in the order in which the extensions take them
    slots: Column[];
}

/// The distance of the front of a shape from its middle, 0 outside
type Surface = (x: number, y: number) => number;

/// The distance of the surface from the middle of the cloud, 0 outside. The puffs blend a little at their seams.
function cloudSurface(x: number, y: number): number {
    let sum = 0;
    for (const { center, radius } of PUFFS) {
        const rest = 1 - ((x - center[0]) / radius[0]) ** 2 - ((y - center[1]) / radius[1]) ** 2;
        if (rest > 0) sum += (radius[2] * Math.sqrt(rest)) ** 5;
    }
    return sum ** (1 / 5);
}

function lightAt(surface: Surface, x: number, y: number): number {
    const step = BLOCK_SIZE / 2;
    const dx = (surface(x - step, y) - surface(x + step, y)) / (2 * step);
    const dy = (surface(x, y - step) - surface(x, y + step)) / (2 * step);
    return Math.max(0, (dx * SUN[0] + dy * SUN[1] + SUN[2]) / Math.hypot(dx, dy, 1));
}

function createColumn(surface: Surface, cellX: number, cellY: number): Column | null {
    const covered: Vector[] = [];
    for (let i = 0; i < SAMPLES; i++) {
        for (let j = 0; j < SAMPLES; j++) {
            const sampleX = (cellX + (i + 0.5) / SAMPLES - 0.5) * BLOCK_SIZE;
            const sampleY = (cellY + (j + 0.5) / SAMPLES - 0.5) * BLOCK_SIZE;
            const depth = surface(sampleX, sampleY);
            if (depth > 0) covered.push([sampleX, sampleY, depth]);
        }
    }
    if (covered.length < SAMPLES ** 2 * 0.15) return null;
    const mean = (axis: 0 | 1 | 2) => covered.reduce((sum, sample) => sum + sample[axis], 0) / covered.length;
    // The rectangle with the middle and the spread of the covered points, inside of the cell so that blocks never overlap
    const span = (axis: 0 | 1, cell: number): [middle: number, size: number] => {
        const middle = mean(axis);
        const variance = covered.reduce((sum, sample) => sum + (sample[axis] - middle) ** 2, 0) / covered.length;
        const size = Math.min(BLOCK_SIZE, Math.sqrt(12 * variance + (BLOCK_SIZE / SAMPLES) ** 2));
        const room = (BLOCK_SIZE - size) / 2;
        return [Math.min(cell * BLOCK_SIZE + room, Math.max(cell * BLOCK_SIZE - room, middle)), size];
    };
    const [x, width] = span(0, cellX);
    const [y, height] = span(1, cellY);
    return { cell: [cellX, cellY], x, y, width, height, depth: mean(2), light: lightAt(surface, x, y) };
}

/// The blocks of a shape in the cells of the grid up to `extent` to each side
export function createColumns(surface: Surface, extent: readonly [x: number, y: number]): Column[] {
    const columns: Column[] = [];
    for (let x = -extent[0]; x <= extent[0]; x++) {
        for (let y = -extent[1]; y <= extent[1]; y++) {
            const column = createColumn(surface, x, y);
            if (column != null) columns.push(column);
        }
    }
    return columns;
}

/// The blocks of the cloud
export function cloudColumns(): Column[] {
    return createColumns(cloudSurface, EXTENT);
}

export function cloudShape(): BlockShape {
    const columns = cloudColumns();
    return { width: 5.6, height: 4.1, columns, slots: extensionColumns(columns) };
}

/// The distance of two blocks in cells
function distance(a: Column, b: Column): number {
    return Math.hypot(a.cell[0] - b.cell[0], a.cell[1] - b.cell[1]);
}

/// Is the front of a block whole and visible? The blocks next to it must not cover it: the view is from above, so the one
/// above it must not be much further out. A block next to the outline fits, so that the extensions reach all of a shape.
function isVisible(column: Column, columns: Column[]): boolean {
    const { cell: [x, y], width, height, depth } = column;
    const beside = (dx: number, dy: number) => columns.find(({ cell }) => cell[0] === x + dx && cell[1] === y + dy);
    const [left, right, above] = [beside(-1, 0), beside(1, 0), beside(0, 1)];
    return Math.min(width, height) > BLOCK_SIZE * 0.99
        && left != null && right != null && above != null
        && Math.max(left.depth, right.depth) - depth < BLOCK_SIZE
        && above.depth - depth < BLOCK_SIZE / 2;
}

/// The blocks that show an extension, in the order in which the extensions take them. Each one is as far as possible from the ones before it, so
/// that a few extensions spread over the cloud.
export function extensionColumns(columns: Column[]): Column[] {
    let free = columns.filter(column => isVisible(column, columns));
    const chosen: Column[] = [];
    while (free.length > 0) {
        // The first one is at the outline at the upper left
        const score = (column: Column) => chosen.length === 0
            ? -Math.hypot(column.cell[0] + 9, column.cell[1] - 7)
            : Math.min(...chosen.map(other => distance(column, other)));
        const best = free.reduce((a, b) => (score(b) > score(a) ? b : a));
        chosen.push(best);
        // At least a block between two extensions
        free = free.filter(column => distance(column, best) >= 2);
    }
    return chosen;
}

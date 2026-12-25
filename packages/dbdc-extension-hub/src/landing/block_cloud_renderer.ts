// Draws the cloud of the landing page on a canvas. The cloud sways as a whole and follows the pointer a little.
// Some of its blocks carry the logo of an extension, and into others a box flies from a side or from above.
// The projection is orthographic, so the front of a block is an affine image of a square: a link of the page lies on it
// with a CSS matrix.
import { BLOCK_SIZE, type BlockShape, type Color, type Column, type Palette, type Vector } from './cloud_blocks.js';

/// The edge of the element that lies on the front of the block of an extension, in CSS pixels
export const FACE_SIZE = 64;

/// The view, from the front and a little from above, in radians. The cloud sways around it.
const YAW = 0;
const PITCH = 0.2;

/// How far the block below the pointer comes out
const LIFT = 0.22;

/// The seconds of a flight, and between the starts of two boxes
const FLIGHT = 1.69;
const FLIGHT_INTERVAL = 0.5;
/// The cells between the blocks of two boxes that fly at the same time
const FLIGHT_SPACING = 5;
/// How far a box is in front of the cloud before it slides in, and how far to a side or above it starts
const FLIGHT_OUT = 0.32;
const FLIGHT_DRIFT = 2;
/// The light of a box on the cloud below it: how far it reaches, and how strong it is right below the box
const GLOW_REACH = BLOCK_SIZE * 2.6;
const GLOW = 0.5;

/// The back of a block as a part of the distance of its front from the middle of the cloud
const BACK = 0.1;

/// The part of its cell that a block fills, and the radius of its corners as a part of its edge
const FILL = 0.95;
const CORNER = 0.05;

/// Close to the background of the page (#0a1f24), the edges keep the outline visible
const CLOUD_PALETTE: Palette = { shadow: [13, 42, 48], light: [30, 92, 92] };
const EDGE = 'rgba(63, 214, 192, 0.16)';
/// A box in front of the cloud, so that it stands out from the blocks behind it
const BOX: Color = [56, 190, 171];
const HOVER_EDGE = '#3fd6c0';

interface Block extends Column {
    /// How far the block is out below the pointer, from 0 to 1
    lift: number;
}

/// A box that flies into the front of a block
interface Flight {
    block: Block;
    /// Where it comes from, relative to the block
    drift: readonly [x: number, y: number];
    /// The time at which it appears
    start: number;
}

/// Where a box is: its place on the cloud, how far it is in front of the surface and how visible it is
interface Place {
    x: number;
    y: number;
    out: number;
    alpha: number;
}

/// The axes of the cloud in the view: x to the right, y up, z to the viewer
type Axes = readonly [x: Vector, y: Vector, z: Vector];

function viewAxes(yaw: number, pitch: number): Axes {
    const [cy, sy, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
    return [[cy, sy * sp, -sy * cp], [0, cp, sp], [sy, -cy * sp, cy * cp]];
}

/// The vector with the coordinates x, y and z on the axes
function combine(axes: Axes, x: number, y: number, z: number): Vector {
    const at = (i: 0 | 1 | 2) => axes[0][i] * x + axes[1][i] * y + axes[2][i] * z;
    return [at(0), at(1), at(2)];
}

/// From 0 to 1 with a soft start and end
function ease(value: number): number {
    const x = Math.min(1, Math.max(0, value));
    return x * x * (3 - 2 * x);
}

function mix(from: Color, to: Color, part: number): Color {
    const x = Math.min(1, Math.max(0, part));
    const at = (i: 0 | 1 | 2) => from[i] + (to[i] - from[i]) * x;
    return [at(0), at(1), at(2)];
}

/// Does the box of a block cover another block on its way?
function passes(block: Block, [x, y]: readonly [x: number, y: number], other: Block): boolean {
    const room = BLOCK_SIZE * 1.4;
    const between = (value: number, from: number, to: number) => value > Math.min(from, to) - room && value < Math.max(from, to) + room;
    return between(other.x, block.x, block.x + x) && between(other.y, block.y, block.y + y);
}

export class BlockCloudRenderer {
    private readonly context: CanvasRenderingContext2D | null;
    private readonly blocks: Block[];
    private readonly slots: Block[];
    /// The middle of the cloud, it turns around it
    private readonly middle: Vector;
    private readonly observer: ResizeObserver;
    private readonly abort = new AbortController();

    private extensions: string[] = [];
    private flights: Flight[] = [];
    private nextFlight = 1;
    private frame = 0;
    private elapsed = 0;
    private previous: number | null = null;
    private matches: ReadonlySet<string> | null = null;
    private hovered: Block | null = null;
    private pointer = { x: 0, y: 0 };
    private sway = { x: 0, y: 0 };
    private center = { x: 0, y: 0 };
    private scale = 1;
    private ratio = 1;

    /// `shape` is the cloud or what replaces it. `canvas` covers the page, the cloud is in the middle of `stage`. `face`
    /// returns the element on the front of the block of an extension. `still` shows the cloud without any motion.
    constructor(
        private readonly shape: BlockShape,
        private readonly canvas: HTMLCanvasElement,
        private readonly stage: HTMLElement,
        private readonly face: (extension: string) => HTMLElement | null,
        private readonly still: boolean,
    ) {
        this.context = canvas.getContext('2d');
        const blocks = new Map(shape.columns.map(column => [column, { ...column, lift: 0 }]));
        this.blocks = [...blocks.values()];
        this.slots = shape.slots.map(slot => blocks.get(slot)!);
        const middle = (values: number[]) => (Math.min(...values) + Math.max(...values)) / 2;
        this.middle = [middle(this.blocks.map(block => block.x)), middle(this.blocks.map(block => block.y)), middle(this.blocks.map(block => block.depth))];
        this.observer = new ResizeObserver(() => this.resize());
        this.observer.observe(canvas);
        this.observer.observe(stage);
        if (!still) {
            window.addEventListener('pointermove', event => {
                if (event.pointerType !== 'mouse') return;
                this.pointer = { x: (event.clientX / window.innerWidth) * 2 - 1, y: (event.clientY / window.innerHeight) * 2 - 1 };
            }, { signal: this.abort.signal, passive: true });
            this.frame = requestAnimationFrame(this.animate);
        }
    }

    dispose(): void {
        cancelAnimationFrame(this.frame);
        this.observer.disconnect();
        this.abort.abort();
    }

    /// The extensions of the registry
    setExtensions(names: string[]): void {
        this.extensions = names.slice(0, this.slots.length);
        this.drawStill();
    }

    /// The extensions that a search matches, the logos of the others are dimmed. Null without a search.
    setMatches(matches: ReadonlySet<string> | null): void {
        this.matches = matches;
        this.drawStill();
    }

    /// The extension below the pointer or with the focus
    setHovered(extension: string | null): void {
        this.hovered = extension == null ? null : this.slots[this.extensions.indexOf(extension)] ?? null;
        this.drawStill();
    }

    private resize(): void {
        this.ratio = Math.min(window.devicePixelRatio, 2);
        const canvas = this.canvas.getBoundingClientRect();
        const stage = this.stage.getBoundingClientRect();
        this.canvas.width = Math.round(canvas.width * this.ratio);
        this.canvas.height = Math.round(canvas.height * this.ratio);
        this.center = { x: stage.left - canvas.left + stage.width / 2, y: stage.top - canvas.top + stage.height / 2 };
        this.scale = Math.min(stage.width / this.shape.width, stage.height / this.shape.height);
        // Setting the size cleared the canvas
        this.draw();
    }

    private readonly animate = (now: number) => {
        // A tab in the background gets no frames, the cloud goes on where it was
        const delta = this.previous == null ? 0 : Math.min((now - this.previous) / 1000, 0.05);
        this.previous = now;
        this.elapsed += delta;
        const follow = 1 - Math.exp(-delta * 4);
        this.sway.x += (this.pointer.x - this.sway.x) * follow;
        this.sway.y += (this.pointer.y - this.sway.y) * follow;
        for (const block of this.slots) block.lift += ((block === this.hovered ? 1 : 0) - block.lift) * (1 - Math.exp(-delta * 14));
        this.updateFlights();
        this.draw();
        this.frame = requestAnimationFrame(this.animate);
    };

    /// Let a box fly in now and then, apart from the others in flight. None flies into the block of an extension or at
    /// the outline, or passes a logo.
    private updateFlights(): void {
        this.flights = this.flights.filter(({ start }) => this.elapsed < start + FLIGHT);
        if (this.elapsed < this.nextFlight) return;
        this.nextFlight = this.elapsed + FLIGHT_INTERVAL;
        const extensions = this.slots.slice(0, this.extensions.length);
        // From the left or the right, whichever is closer to the outline, or from above. Not from the text of the page below.
        const up = Math.random() < 0.3;
        const drift = (block: Block): [x: number, y: number] => up ? [0, FLIGHT_DRIFT] : [block.x < this.middle[0] ? -FLIGHT_DRIFT : FLIGHT_DRIFT, 0];
        const free = this.blocks.filter(block =>
            Math.min(block.width, block.height) > BLOCK_SIZE * 0.99
            && this.flights.every(({ block: { cell: [x, y] } }) => Math.hypot(x - block.cell[0], y - block.cell[1]) >= FLIGHT_SPACING)
            && !extensions.some(extension => passes(block, drift(block), extension)));
        const block = free[Math.floor(Math.random() * free.length)];
        if (block != null) this.flights.push({ block, drift: drift(block), start: this.elapsed });
    }

    private drawStill(): void {
        if (this.still) this.draw();
    }

    /// The front of a block, further out below the pointer
    private front(block: Block): number {
        return block.depth + block.lift * LIFT;
    }

    private draw(): void {
        const { context } = this;
        if (context == null) return;
        const axes = viewAxes(
            YAW + Math.sin(this.elapsed * 0.32) * 0.045 + this.sway.x * 0.07,
            PITCH + Math.sin(this.elapsed * 0.25) * 0.015 + this.sway.y * 0.03,
        );
        // From the back to the front: a block hides the ones on the side of it that the viewer does not see
        const side = axes[0][2] >= 0 ? 1 : -1;
        this.blocks.sort((a, b) => (a.cell[0] - b.cell[0]) * side || a.cell[1] - b.cell[1]);

        context.setTransform(1, 0, 0, 1, 0, 0);
        context.clearRect(0, 0, this.canvas.width, this.canvas.height);
        const boxes = this.flights.map(flight => ({ flight, place: this.place(flight) }));
        for (const block of this.blocks) this.drawBlock(context, block, axes, boxes.map(({ place }) => place));
        for (const { flight, place } of boxes) this.drawFlight(context, flight, place, axes);
        for (const [i, name] of this.extensions.entries()) this.placeFace(name, this.slots[i], axes);
    }

    /// A point of the cloud in the view
    private view(axes: Axes, x: number, y: number, z: number): Vector {
        return combine(axes, x - this.middle[0], y - this.middle[1], z - this.middle[2]);
    }

    private drawBlock(context: CanvasRenderingContext2D, block: Block, axes: Axes, boxes: Place[]): void {
        const gap = BLOCK_SIZE * (1 - FILL);
        const width = Math.max(block.width - gap, gap);
        const height = Math.max(block.height - gap, gap);
        const front = this.front(block);
        const glow = Math.max(0, ...boxes.map(({ x, y, out, alpha }) =>
            GLOW * alpha * (out / FLIGHT_OUT) * ease(1 - Math.hypot(x - block.x, y - block.y) / GLOW_REACH)));
        this.drawBox(context, this.view(axes, block.x, block.y, front), axes, [width, height, front - block.depth * BACK], block, { color: BOX, part: glow });
    }

    /// How far a box is from its block, from 1 at the start of its flight to 0 in the block
    private away({ start }: Flight): number {
        return Math.max(0, 1 - (this.elapsed - start) / FLIGHT);
    }

    /// The place of a box: it fades in and moves in front of its block, then it slides into it
    private place(flight: Flight): Place {
        const { block, drift: [x, y] } = flight;
        const away = this.away(flight);
        const part = ease((away - 0.15) / 0.85);
        return { x: block.x + x * part, y: block.y + y * part, out: FLIGHT_OUT * ease(away / 0.3), alpha: 1 - ease((away - 0.55) / 0.45) };
    }

    private drawFlight(context: CanvasRenderingContext2D, flight: Flight, { x, y, out, alpha }: Place, axes: Axes): void {
        const { block } = flight;
        const away = this.away(flight);
        if (away <= 0 || away >= 1) return;
        const size = BLOCK_SIZE * FILL;
        // The surface of the cloud stays closed, only the part of the box in front of it is visible
        const length = Math.min(size, out);
        context.globalAlpha = alpha;
        this.drawBox(context, this.view(axes, x, y, this.front(block) + out), axes, [size, size, length], block, { color: BOX, part: ease(away / 0.25) });
        context.globalAlpha = 1;
    }

    /// Draw the sides of a box that the viewer sees. `front` is the middle of its front in the view, `axes` are its axes.
    /// `tint` moves its color away from the one of the cloud.
    private drawBox(context: CanvasRenderingContext2D, front: Vector, axes: Axes, [width, height, length]: Vector, block: Block, tint: { color: Color; part: number }): void {
        const { ratio, scale } = this;
        const light = 0.1 + block.light * 0.7;
        const palette = block.palette ?? CLOUD_PALETTE;
        const shade = (factor: number, offset = 0) => {
            const own = mix(palette.shadow, palette.light, light * factor + offset);
            const color = mix(own, mix([0, 0, 0], tint.color, factor * 0.84), tint.part);
            return `rgb(${color.map(Math.round).join(', ')})`;
        };
        const screen = (x: number, y: number, z: number): [x: number, y: number] => {
            const offset = combine(axes, x, y, z);
            return [this.center.x + (front[0] + offset[0]) * scale, this.center.y - (front[1] + offset[1]) * scale];
        };
        const fill = (color: string, corners: Vector[]) => {
            context.beginPath();
            for (const corner of corners) context.lineTo(...screen(...corner));
            context.fillStyle = color;
            context.fill();
        };
        context.setTransform(ratio, 0, 0, ratio, 0, 0);
        const x = (width / 2) * (axes[0][2] >= 0 ? 1 : -1);
        const y = (height / 2) * (axes[1][2] >= 0 ? 1 : -1);
        fill(shade(0.6), [[x, -height / 2, -length], [x, height / 2, -length], [x, height / 2, 0], [x, -height / 2, 0]]);
        fill(shade(1.2, 0.06), [[-width / 2, y, -length], [width / 2, y, -length], [width / 2, y, 0], [-width / 2, y, 0]]);

        // The front, or the back of a box that turns around, with round corners in the coordinates of its plane
        const [left, top] = screen(0, 0, axes[2][2] >= 0 ? 0 : -length);
        context.transform(axes[0][0] * scale, -axes[0][1] * scale, axes[1][0] * scale, -axes[1][1] * scale, left, top);
        context.beginPath();
        context.rect(-width / 2, -height / 2, width, height);
        context.fillStyle = shade(0.85);
        context.fill();
        context.beginPath();
        context.roundRect(-width / 2, -height / 2, width, height, Math.min(width, height) * CORNER);
        context.fillStyle = shade(1);
        context.fill();
        context.strokeStyle = block === this.hovered ? HOVER_EDGE : EDGE;
        context.lineWidth = (block === this.hovered ? 1.5 : 1) / scale;
        context.stroke();
    }

    /// Put the element of an extension on the front of its block
    private placeFace(name: string, block: Block, axes: Axes): void {
        const element = this.face(name);
        if (element == null) return;
        const half = BLOCK_SIZE / 2;
        const factor = (BLOCK_SIZE * this.scale) / FACE_SIZE;
        const [x, y] = this.view(axes, block.x - half, block.y + half, this.front(block));
        const left = this.center.x + x * this.scale;
        const top = this.center.y - y * this.scale;
        element.style.visibility = 'visible';
        element.style.opacity = this.matches == null || this.matches.has(name) ? '1' : '0.25';
        element.style.transform = `matrix(${axes[0][0] * factor}, ${-axes[0][1] * factor}, ${-axes[1][0] * factor}, ${axes[1][1] * factor}, ${left}, ${top})`;
    }
}

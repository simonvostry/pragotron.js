import { afterEach, describe, expect, it, vi } from "vitest";

import { createEngine, sequenceFor } from "../src/engine";
import {
	createRenderer,
	edgeColor,
	paintLeaf,
	leafPose,
	type Tile,
} from "../src/renderer";

function tile(value: string, row = 0): Tile {
	return { value, row, x: 0, y: 0, w: 433, h: 96, style: "label" };
}

afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

describe("Pragotron", () => {
	it("only shows a red edge over a red preceding position of the same drum", () => {
		const deck = [
			{ value: "A" },
			{ value: "A", red: true },
			{ value: "B", red: true },
		];
		expect(edgeColor({ ...tile("A"), red: false, deck })).toBe("#79252a");
		expect(edgeColor({ ...tile("A"), red: true, deck })).toBe("#0a0c10");
		expect(edgeColor({ ...tile("B"), red: true, deck })).toBe("#79252a");
		expect(edgeColor({ ...tile("unknown"), deck })).toBe("#0a0c10");
		expect(edgeColor(tile("0"))).toBe("#0a0c10");
	});

	it("reserves the lower half for an optional suffix without copying it to other labels", () => {
		const fillText = vi.fn();
		const context = {
			createLinearGradient: () => ({ addColorStop() {} }),
			save() {},
			restore() {},
			translate() {},
			scale() {},
			fillRect() {},
			fillText,
			measureText: () => ({ width: 1000 }),
		} as unknown as CanvasRenderingContext2D;
		const target: Tile = {
			...tile("Alex jr."),
			style: "left",
			suffix: { text: "JR.", width: 77 },
			deck: [{ value: "Sam" }],
		};
		paintLeaf(context, target);
		expect(fillText.mock.calls[0][0]).toBe("ALEX");
		expect(fillText).toHaveBeenLastCalledWith(
			"JR.",
			target.w - 15 - 77,
			80,
			77,
		);
		expect(sequenceFor(tile("Lee"), target)[1].suffix).toBeUndefined();
	});

	it.each([
		[169, 96],
		[192, 96],
		[213, 96],
		[318, 112],
	])("moves the pivot and bounces once at %i ms", (period, h) => {
		const fall = period - 16;
		const pose = (ms: number) => leafPose(ms, period, h);
		expect(pose(0).edge).toBe(0);
		expect(pose(fall / 4).axis).toBeLessThan(h / 2);
		expect(pose(fall * 0.75).axis).toBeGreaterThan(h / 2);
		expect(pose(fall / 2).travel).toBe(h / 8);
		expect(pose(fall).angle).toBe(Math.PI);
		expect(pose(fall + 8).edge).toBeLessThan(h);
		expect(pose(period).edge).toBe(h);
	});

	it("blends seven samples during the fall and one at impact and rebound", () => {
		const weights: number[] = [];
		const ctx = {
			globalAlpha: 1,
			drawImage() {
				weights.push(ctx.globalAlpha);
			},
		};
		const work = {
			canvas: {},
			createLinearGradient: () => ({ addColorStop() {} }),
			fillRect() {},
			drawImage() {},
		};
		vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
			work as unknown as CanvasRenderingContext2D,
		);
		const renderer = createRenderer(ctx as unknown as CanvasRenderingContext2D);
		function draw(ms: number) {
			weights.length = 0;
			renderer.flipLeaf(
				tile("50"),
				document.createElement("canvas"),
				0,
				ms,
				169,
			);
			expect(ctx.globalAlpha).toBe(1);
			return weights;
		}
		expect(draw(90)).toEqual([1, 1 / 2, 1 / 3, 1 / 4, 1 / 5, 1 / 6, 1 / 7]);
		for (const ms of [0, 153, 161]) expect(draw(ms)).toEqual([1]);
	});

	it("rotates forward through the deck", () => {
		expect(
			sequenceFor(tile("2"), {
				...tile("1"),
				deck: ["0", "1", "2", "3"].map((value) => ({ value })),
				independent: true,
				cycle: 1,
			}).map((t) => t.value),
		).toEqual(["2", "3", "0", "1"]);
	});

	it.each([1000 / 60, 120])(
		"keeps clicks on the rendered frame through one hour at %f ms per frame",
		(interval) => {
			let now = 0;
			let frame: FrameRequestCallback | undefined;
			vi.spyOn(performance, "now").mockImplementation(() => now);
			vi.stubGlobal("requestAnimationFrame", (fn: FrameRequestCallback) => {
				frame = fn;
				return 1;
			});
			vi.stubGlobal("cancelAnimationFrame", () => {
				frame = undefined;
			});
			let landed = false;
			let clicked = 0;
			let wrongFrame = 0;
			let lastStep = 0;
			let maxStep = 0;
			const strip = document.createElement("canvas");
			const engine = createEngine(
				{
					paint() {
						landed = true;
					},
					flapStrip: () => strip,
					flipLeaf(_tile, _strip, _step, elapsed, period) {
						maxStep = Math.max(maxStep, elapsed - lastStep);
						lastStep = elapsed;
						landed = elapsed >= period - 16;
					},
				},
				{
					hit(count) {
						if (!landed || count !== 2) wrongFrame++;
						clicked++;
					},
					begin() {},
					idle() {},
					stop() {},
				},
			);
			for (let second = 0; second < 3600; second++) {
				lastStep = 0;
				const target = tile(String(second % 10), -1);
				engine.update([target, { ...target, x: 500 }], true);
				let frames = 0;
				while (frame && frames < 40) {
					landed = false;
					now += frames === 2 && second % 17 === 0 ? 500 : interval;
					frames++;
					const cb: FrameRequestCallback = frame;
					frame = undefined;
					cb(now);
				}
				now = Math.max(now, (second + 1) * 1000);
			}
			expect(clicked).toBe(3600);
			expect(wrongFrame).toBe(0);
			expect(maxStep).toBeLessThanOrEqual(48.0001);
		},
	);
	it("finishes the current row, skips stale targets and snaps when motion is disabled", () => {
		let next: FrameRequestCallback = () => {};
		vi.spyOn(performance, "now").mockReturnValue(0);
		vi.stubGlobal("requestAnimationFrame", (fn: FrameRequestCallback) => {
			next = fn;
			return 1;
		});
		vi.stubGlobal("cancelAnimationFrame", vi.fn());
		const paint = vi.fn();
		const hit = vi.fn();
		const engine = createEngine(
			{
				paint,
				flapStrip: () => document.createElement("canvas"),
				flipLeaf: vi.fn(),
			},
			{ hit, begin: vi.fn(), stop: vi.fn(), idle: vi.fn() },
		);
		engine.update([tile("A"), tile("B", 1)], true);
		next(40);
		engine.update([tile("A"), tile("C", 1)], true);
		for (let ms = 80; ms <= 800; ms += 40) next(ms);
		expect(paint.mock.calls.map(([t]) => t.value)).toEqual(["", "", "A", "C"]);
		expect(hit).toHaveBeenCalledTimes(2);
		engine.update([tile("D"), tile("C", 1)], false);
		expect(hit).toHaveBeenCalledTimes(2);
		expect(paint.mock.calls.at(-2)?.[0]).toEqual(tile("D"));
	});
});

it("tracks queued rows and starts an ordered blank with a full turn", () => {
	let tick: FrameRequestCallback = () => {};
	vi.spyOn(performance, "now").mockReturnValue(0);
	vi.stubGlobal("requestAnimationFrame", (fn: FrameRequestCallback) => {
		tick = fn;
		return 1;
	});
	const flapStrip = vi.fn((_tiles: Tile[]) => document.createElement("canvas"));
	const engine = createEngine(
		{ paint: vi.fn(), flipLeaf: vi.fn(), flapStrip },
		{ hit: vi.fn(), begin: vi.fn(), idle: vi.fn(), stop: vi.fn() },
	);
	engine.update(
		[
			{
				...tile(""),
				ordered: true,
				cycle: "first",
				deck: [{ value: "" }, { value: "A" }],
			},
			tile("C", 1),
		],
		true,
	);
	expect(flapStrip.mock.calls[0][0].map((t) => t.value)).toEqual(["", "A", ""]);
	expect(engine.rowSettled(0)).toBe(false);
	expect(engine.rowSettled(1)).toBe(false);
	for (let ms = 16; ms <= 400; ms += 16) tick(ms);
	expect(engine.rowSettled(0)).toBe(true);
	expect(engine.rowSettled(1)).toBe(false);
	for (let ms = 416; ms <= 960; ms += 16) tick(ms);
	expect(engine.rowSettled(1)).toBe(true);
});

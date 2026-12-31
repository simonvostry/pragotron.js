import { it, expect, vi, afterEach } from "vitest";
import { lettering, sequenceFor, createBoard, type Tile } from "../src/index";
afterEach(() => {
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
});
it("centers graphemes, preserves blanks and lays out multiple rows", () => {
	const tiles = lettering([{ text: "A👩‍💻" }, { text: "Č", red: true }], 4);
	expect(tiles.map((t) => t.value)).toEqual([
		"",
		"A",
		"👩‍💻",
		"",
		"",
		"Č",
		"",
		"",
	]);
	expect(tiles[5]).toMatchObject({ red: true, x: 108, y: 156 });
});
it("wraps an ordered drum and can make a full turn to the same blank", () => {
	const base: Tile = {
		...lettering([{ text: "A" }], 1)[0],
		ordered: true,
		deck: ["", "A", "B", "C"].map((value) => ({ value })),
	};
	const blank = { ...base, value: "" };
	expect(sequenceFor(base, blank).map((t) => t.value)).toEqual([
		"A",
		"B",
		"C",
		"",
	]);
	expect(
		sequenceFor(blank, { ...blank, cycle: 2 }).map((t) => t.value),
	).toEqual(["", "A", "B", "C", ""]);
});
it("snaps on reduced motion and disposes listeners", () => {
	const mq = {
		matches: true,
		addEventListener: vi.fn(),
		removeEventListener: vi.fn(),
	};
	vi.stubGlobal("matchMedia", () => mq);
	const raf = vi.fn();
	vi.stubGlobal("requestAnimationFrame", raf);
	const ctx = new Proxy(
		{ createLinearGradient: () => ({ addColorStop() {} }) },
		{ get: (target, key) => Reflect.get(target, key) ?? vi.fn() },
	);
	const board = createBoard({
		getContext: () => ctx,
	} as unknown as HTMLCanvasElement);
	expect(() => board.setSpeed(0)).toThrow();
	board.update(lettering([{ text: "HELLO" }]));
	expect(raf).not.toHaveBeenCalled();
	board.destroy();
	expect(mq.removeEventListener).toHaveBeenCalledOnce();
	expect(() => board.update([])).toThrow();
});

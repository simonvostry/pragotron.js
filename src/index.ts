import { createEngine } from "./engine.js";
import { createRenderer, type Tile } from "./renderer.js";
import { createSound } from "./sound.js";

export {
	createEngine,
	sequenceFor,
	periodFor,
	tileChanged,
	blankTile,
} from "./engine.js";
export {
	createSound,
	createClickPlayer,
	flapPeaks,
	clickWav,
} from "./sound.js";
export {
	createRenderer,
	paintLeaf,
	leafPose,
	edgeColor,
	landingLeadMs,
	type Tile,
	type Leaf,
} from "./renderer.js";

export interface BoardOptions {
	speed?: number;
	paintCase?: (context: CanvasRenderingContext2D, tiles: Tile[]) => void;
}

export function createBoard(
	canvas: HTMLCanvasElement,
	{ speed = 1, paintCase }: BoardOptions = {},
) {
	const context = canvas.getContext("2d", { alpha: false });
	if (!context) throw new Error("Canvas 2D is unavailable");
	const sound = createSound();
	const engine = createEngine(createRenderer(context), sound);
	engine.setSpeed(speed);
	const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
	let latest: Tile[] = [];
	let disposed = false;
	const refresh = () => engine.update(latest, false);
	document.addEventListener("visibilitychange", refresh);
	reduced.addEventListener("change", refresh);
	function update(tiles: Tile[], animate = true) {
		if (disposed) throw new Error("Board is destroyed");
		for (const t of tiles) {
			if (
				![t.w, t.h, t.x, t.y, t.row].every(Number.isFinite) ||
				t.w <= 0 ||
				t.h <= 0 ||
				!Number.isInteger(t.row)
			)
				throw new RangeError("Invalid tile geometry");
			if (
				t.period !== undefined &&
				(!Number.isFinite(t.period) || t.period < 120)
			)
				throw new RangeError("Minimum period is 120 ms");
		}
		const relayout =
			!latest.length ||
			tiles.length !== latest.length ||
			tiles.some(({ x, y, w, h, row, style }, i) => {
				const prev = latest[i];
				return (
					x !== prev.x ||
					y !== prev.y ||
					w !== prev.w ||
					h !== prev.h ||
					row !== prev.row ||
					style !== prev.style
				);
			});
		if (relayout) {
			engine.update([], false);
			context!.clearRect(0, 0, canvas.width, canvas.height);
			context!.save();
			paintCase?.(context!, tiles);
			context!.restore();
		}
		latest = tiles;
		engine.update(tiles, animate && !reduced.matches && !document.hidden);
	}
	function destroy() {
		disposed = true;
		document.removeEventListener("visibilitychange", refresh);
		reduced.removeEventListener("change", refresh);
		engine.stop();
		sound.mute(true);
		latest = [];
	}
	return {
		update,
		destroy,
		setSpeed: engine.setSpeed,
		rowSettled: engine.rowSettled,
		mute: (value: boolean) => {
			if (!disposed) sound.mute(value);
		},
		unlock: () => {
			if (!disposed) sound.unlock();
		},
	};
}

export type Board = ReturnType<typeof createBoard>;

export type Message = { text: string; ink?: string; red?: boolean };
/** Build one centered drum per character. Dimensions are in canvas pixels. */
export function lettering(rows: Message[], columns = 12, cycle = 0): Tile[] {
	if (!Number.isInteger(columns) || columns < 1)
		throw new RangeError("Expected a positive number of columns");
	const alphabet = Array.from("ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789");
	const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
	return rows.flatMap(({ text, ink, red }, row) => {
		const letters = Array.from(
			segmenter.segment(text.toUpperCase()),
			(part) => part.segment,
		).slice(0, columns);
		const left = Math.floor((columns - letters.length) / 2);
		return Array.from({ length: columns }, (_, i) => {
			const value = letters[i - left] ?? "";
			const deck = value
				? Array.from({ length: 3 + (i % 3) }, (_, j) => ({
						value: alphabet[(i * 7 + j + row * 11) % alphabet.length],
						ink,
						red,
					}))
				: undefined;
			return {
				x: i * 108,
				y: row * 156,
				w: 100,
				h: 146,
				row,
				style: "digit" as const,
				value,
				deck,
				ink,
				red,
				cycle: value ? cycle : undefined,
			};
		});
	});
}

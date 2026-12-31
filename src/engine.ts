import { type createRenderer, landingLeadMs, type Tile } from "./renderer.js";
import { type createSound } from "./sound.js";

type Motion = {
	index: number;
	sequence: Tile[];
	strip: HTMLCanvasElement;
	period: number;
	start: number;
};

export function sequenceFor(before: Tile, tile: Tile) {
	const { deck, value } = tile;
	const sequence = [before];
	const cycleChanged = before.cycle !== tile.cycle;
	if (tile.ordered && deck?.length && tile.row >= 0) {
		const position = (t: Tile) =>
			deck.findIndex(
				(leaf) => leaf.value === t.value && !!leaf.red === !!t.red,
			);
		const from = position(before),
			to = position(tile);
		if (to >= 0 && (from !== to || cycleChanged)) {
			for (
				let i = (from + 1) % deck.length;
				i !== to;
				i = (i + 1) % deck.length
			) {
				sequence.push({
					...tile,
					red: false,
					ink: undefined,
					suffix: undefined,
					...deck[i],
				});
			}
		}
		return [...sequence, tile];
	}
	if (deck?.length && tile.row >= 0 && (!tile.independent || cycleChanged)) {
		// Bound the working strip even when a drum has thousands of labels.
		const from = deck.findIndex((leaf) => leaf.value === before.value);
		const spin = typeof tile.cycle === "number" ? tile.cycle : 0;
		const start = tile.independent
			? Math.max(0, from + 1)
			: Math.abs(Math.trunc(tile.row + spin)) * 5;
		const limit = Math.min(
			deck.length,
			tile.independent ? 3 + (tile.x % 3) : 5,
		);
		for (let i = 0; i < limit; i++) {
			const leaf = deck[(start + i) % deck.length];
			if (leaf.value !== value && leaf.value !== before.value)
				sequence.push({
					...tile,
					red: false,
					ink: undefined,
					suffix: undefined,
					...leaf,
				});
		}
	}
	sequence.push(tile);
	return sequence;
}

export function tileChanged(before: Tile, tile: Tile) {
	return (
		before.rowKey !== tile.rowKey ||
		before.value !== tile.value ||
		before.red !== tile.red ||
		before.ink !== tile.ink ||
		before.suffix?.text !== tile.suffix?.text ||
		before.suffix?.width !== tile.suffix?.width ||
		before.cycle !== tile.cycle
	);
}

export function periodFor(tile: Tile, index: number) {
	const basePeriod =
		tile.row === -1 ? 270 : Math.round(144 + ((index * 17) % 29) * (4 / 3));
	return tile.period ?? Math.round(basePeriod / 0.85);
}

export function blankTile(tile: Tile): Tile {
	return {
		...tile,
		value: "",
		rowKey: undefined,
		red: false,
		suffix: undefined,
		cycle: tile.ordered || tile.value ? undefined : tile.cycle,
	};
}

export function createEngine(
	renderer: ReturnType<typeof createRenderer>,
	sound: Pick<
		ReturnType<typeof createSound>,
		"hit" | "begin" | "idle" | "stop"
	>,
) {
	let frame: number | undefined;
	let previous: Tile[] = [];
	let targets: Tile[] = [];
	let elapsed = 0;
	let speed = 1;
	let lastFrame = 0;
	let lastHit = -Infinity;
	let rowReady = 0;
	let lastRow = -1;
	const motions = new Map<number, Motion>();

	function changed(tile: Tile, index: number) {
		return tileChanged(previous[index], tile);
	}
	function rowSettled(row: number) {
		return !targets.some(
			(t, i) => t.row === row && (motions.has(i) || changed(t, i)),
		);
	}
	function independent(tile: Tile, index: number) {
		return (
			tile.row < 0 ||
			(tile.independent &&
				previous[index].rowKey === tile.rowKey &&
				previous[index].cycle === tile.cycle)
		);
	}

	function start(tile: Tile, index: number, rowStart = elapsed) {
		const sequence = sequenceFor(previous[index], tile);
		const period = periodFor(tile, index);
		const startTime = independent(tile, index) ? elapsed : rowStart;
		motions.set(index, {
			index,
			sequence,
			strip: renderer.flapStrip(sequence),
			period,
			start: startTime,
		});
		if (!independent(tile, index))
			rowReady = Math.max(
				rowReady,
				startTime + (sequence.length - 1) * period + 300,
			);
	}

	// Clocks run independently between resets. Only plan one data row at a
	// time so a burst of live updates replaces pending values without a backlog.
	function schedule(before = elapsed) {
		// A new occupant replaces the whole row. Finish an in-flight second
		// before moving the name, so a lower row never jumps ahead of it.
		let moved = -1;
		let next = -1;
		let first = -1;
		targets.forEach((tile, index) => {
			if (tile.rowKey !== previous[index].rowKey && moved < 0) moved = tile.row;
			if (motions.has(index) || !changed(tile, index)) return;
			if (independent(tile, index)) start(tile, index);
			else {
				if (first < 0) first = tile.row;
				if (next < 0 && tile.row > lastRow) next = tile.row;
			}
		});
		if (moved >= 0) {
			if (targets.some((t, i) => t.row === moved && motions.has(i)))
				return true;
			next = moved;
		} else if (next < 0) next = first;
		if (next >= 0 && elapsed >= rowReady) {
			// Preserve the fraction of a frame past the pause on consecutive rows.
			const rowStart = rowReady > before ? rowReady : elapsed;
			targets.forEach((tile, index) => {
				if (tile.row === next && !motions.has(index) && changed(tile, index))
					start(tile, index, rowStart);
			});
			lastRow = next;
		}
		return next >= 0 || motions.size > 0;
	}

	function turn(now: number) {
		const before = elapsed;
		elapsed += Math.max(0, Math.min(48, now - lastFrame)) * speed;
		lastFrame = now;
		let impacts = 0;
		// Shared scratch canvases retain fractional edge pixels between digits.
		// Composite from the rightmost drum back to the first in every frame.
		for (const { index, sequence, strip, period, start } of Array.from(
			motions.values(),
		).reverse()) {
			const progress = elapsed - start;
			const steps = sequence.length - 1;
			const landing = Math.min(
				steps,
				Math.floor((progress + landingLeadMs) / period),
			);
			if (landing > 0 && before + landingLeadMs < start + landing * period)
				impacts++;
			const tile = sequence[steps];
			if (progress < steps * period) {
				const step = Math.floor(progress / period);
				renderer.flipLeaf(tile, strip, step, progress - step * period, period);
			} else {
				previous[index] = tile;
				renderer.paint(tile);
				motions.delete(index);
			}
		}
		if (impacts && elapsed - lastHit >= 22) {
			sound.hit(impacts);
			lastHit = elapsed;
		}
		if (schedule(before)) frame = requestAnimationFrame(turn);
		else {
			frame = undefined;
			lastRow = -1;
			sound.idle();
		}
	}

	function stop() {
		if (frame !== undefined) cancelAnimationFrame(frame);
		frame = undefined;
		motions.clear();
		lastRow = -1;
		lastHit = -Infinity;
		rowReady = 0;
		sound.stop();
	}

	function update(tiles: Tile[], animate: boolean) {
		targets = tiles;
		if (!animate) {
			stop();
			previous = tiles.slice();
			previous.forEach(renderer.paint);
			return;
		}
		if (!previous.length) {
			previous = tiles.map(blankTile);
			previous.forEach(renderer.paint);
		}
		if (frame !== undefined) {
			// An independent clock can change while another drum is in flight.
			schedule();
		} else {
			const now = performance.now();
			elapsed += Math.max(0, now - lastFrame) * speed;
			lastFrame = now;
			if (!schedule()) return;
			sound.begin();
			frame = requestAnimationFrame(turn);
		}
	}
	function setSpeed(rate: number) {
		if (!Number.isFinite(rate) || rate < 0.25 || rate > 2)
			throw new RangeError("Speed must be between 0.25 and 2");
		speed = rate;
	}
	return { update, stop, setSpeed, rowSettled };
}

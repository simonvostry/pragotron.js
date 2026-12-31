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
		const before = previous[index];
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

	function independent(tile: Tile, index: number) {
		return (
			tile.row < 0 ||
			(tile.independent &&
				previous[index].rowKey === tile.rowKey &&
				previous[index].cycle === tile.cycle)
		);
	}

	function start(tile: Tile, index: number) {
		const sequence = sequenceFor(previous[index], tile);
		const basePeriod =
			tile.row === -1 ? 270 : Math.round(144 + ((index * 17) % 29) * (4 / 3));
		const period = tile.period ?? Math.round(basePeriod / 0.85);
		motions.set(index, {
			index,
			sequence,
			strip: renderer.flapStrip(sequence),
			period,
			start: elapsed,
		});
		if (!independent(tile, index))
			rowReady = Math.max(
				rowReady,
				elapsed + (sequence.length - 1) * period + 300,
			);
	}

	// Clocks run independently between resets. Only plan one data row at a
	// time so a burst of live updates replaces pending values without a backlog.
	function schedule() {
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
			targets.forEach((tile, index) => {
				if (tile.row === next && !motions.has(index) && changed(tile, index))
					start(tile, index);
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
		for (const { index, sequence, strip, period, start } of motions.values()) {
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
		if (schedule()) frame = requestAnimationFrame(turn);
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
			previous = tiles.map((tile) => ({
				...tile,
				value: "",
				rowKey: undefined,
				red: false,
				cycle: tile.value ? undefined : tile.cycle,
			}));
			previous.forEach(renderer.paint);
		}
		if (frame === undefined) {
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
	return { update, stop, setSpeed };
}

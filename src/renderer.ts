type Context = CanvasRenderingContext2D;
export type Leaf = {
	value: string;
	red?: boolean;
	ink?: string;
	/** Optional final part of value printed separately below the pivot. */
	suffix?: { text: string; width: number };
};
export type Tile = Leaf & {
	row: number;
	x: number;
	y: number;
	w: number;
	h: number;
	style: "left" | "label" | "digit";
	deck?: readonly Leaf[];
	cycle?: number | string;
	rowKey?: string;
	independent?: boolean;
	/** Follow the physical order of a small cyclic drum. Default uses a bounded preview. */
	ordered?: boolean;
	/** Override the step duration in milliseconds at normal speed. */
	period?: number;
};

function flapGradient(c: Context, y: number, h: number, colors: string[]) {
	const gradient = c.createLinearGradient(0, y, 0, y + h);
	colors.forEach((color, i) =>
		gradient.addColorStop(i / (colors.length - 1), color),
	);
	return gradient;
}

// The edge exposes the preceding position on this drum, including wraparound.
export function edgeColor({ deck, value, red }: Tile) {
	const index =
		deck?.findIndex(
			(leaf) => leaf.value === value && Boolean(leaf.red) === Boolean(red),
		) ?? -1;
	return deck && index >= 0 && deck.at(index - 1)?.red ? "#79252a" : "#0a0c10";
}

export function paintLeaf(c: Context, t: Tile, withPins = true) {
	const { w, h, style, value, red } = t;
	const mid = h / 2;
	const colors = red
		? ["#a61c25", "#d62d31", "#c8292e", "#b21c22"]
		: ["#101216", "#202328", "#191c21", "#16191e"];
	c.fillStyle = flapGradient(c, 0, h, colors);
	c.fillRect(0, 0, w, h);
	const left = style === "left";
	const suffix =
		left &&
		!value.includes("\n") &&
		t.suffix &&
		value.toUpperCase().endsWith(t.suffix.text.toUpperCase()) &&
		w > t.suffix.width + 44
			? t.suffix
			: undefined;
	const text = suffix
		? value.slice(0, -suffix.text.length).trimEnd().toUpperCase()
		: left || (style === "label" && !/\d/.test(value))
			? value.toUpperCase()
			: value;
	const number = style === "digit";
	const size = h * (number ? 0.97 : left ? 0.84 : 0.76);
	c.font = (number || left ? "" : "bold ") + size + "px Arial, sans-serif";
	const stretch = number ? 1 : left ? 0.76 : 0.82;
	c.textAlign = left ? "left" : "center";
	c.textBaseline = "alphabetic";
	c.fillStyle = t.ink ?? "#fffbed";
	const inset = left ? 15 : 10;
	const maxWidth = w - inset * 2 - (suffix ? suffix.width + 14 : 0);
	c.save();
	c.translate(left ? inset : w / 2, mid);
	const lines = text.split("\n", 2);
	if (lines.length === 2) {
		c.font = "bold " + h * 0.43 + "px Arial, sans-serif";
		c.fillText(lines[0], 0, -h * 0.075, maxWidth);
		c.fillText(lines[1], 0, h * 0.402, maxWidth);
	} else {
		c.translate(0, size * 0.36);
		c.scale(stretch, 1);
		c.fillText(text, 0, 0, maxWidth / stretch);
	}
	c.restore();
	if (suffix) {
		const end = inset + Math.min(maxWidth, c.measureText(text).width * stretch);
		c.font = "bold 31px Arial, sans-serif";
		c.fillText(suffix.text, end + 14, mid + 32, suffix.width);
	}
	// Cast shadow, lower edge and hinge pins.
	c.fillStyle = "#00000020";
	c.fillRect(0, mid, w, mid);
	c.fillStyle = "#00000075";
	c.fillRect(0, mid - 1, w, 2);
	c.fillStyle = "#ffffff22";
	c.fillRect(0, mid + 1, w, 1);
	c.fillStyle = edgeColor(t);
	c.fillRect(0, h - 2, w, 2);
	if (withPins) flapPins(c, w, mid);
}

function flapPins(c: Context, w: number, mid: number) {
	if (w > 180) {
		for (const pos of [0.12, 0.88]) {
			for (const x of [w * pos - 5, w * pos + 5]) {
				c.fillStyle = "#00000069";
				c.fillRect(x, mid - 9, 3.5, 18);
				c.fillStyle = "#ffffff40";
				c.fillRect(x, mid - 8, 1, 16);
			}
		}
	}
}

// The renderer and audio engine share the same impact boundary.
export const landingLeadMs = 16;

// The rebound never triggers another hit.
export function leafPose(elapsed: number, period: number, h: number) {
	const fall = period - landingLeadMs;
	const u = Math.min(1, elapsed / fall);
	const angle =
		u < 1
			? Math.PI * (0.38 * u + 0.62 * u * u)
			: Math.PI -
				0.235 * Math.sin(Math.PI * ((elapsed - fall) / landingLeadMs));
	const depth = Math.sin(angle),
		face = Math.cos(angle);
	// Adjacent pins separate as the drum rotates. The pivot stays between them.
	const travel = 2 * Math.round((h / 16) * Math.sin(Math.PI * u));
	const upper = h / 2 - Math.round(travel * (1 - u * u * (3 - 2 * u)));
	const axis = upper + travel / 2;
	const offset =
		(((h - travel) / 2) * (face + 0.055 * depth)) / (1 - 0.034 * depth);
	const edge = Math.max(0, Math.min(h, Math.round(axis - offset)));
	return { angle, depth, travel, upper, axis, edge };
}

// Project a rigid flap in horizontal strips. The free edge moves toward the viewer.

function drawFlapSheet(
	c: Context,
	strip: HTMLCanvasElement,
	src: number,
	w: number,
	mid: number,
	axis: number,
	edge: number,
	depth: number,
) {
	const top = Math.min(axis, edge),
		height = Math.abs(edge - axis);
	if (!height) return;
	const old = edge <= axis;
	if (!old) src += 3 * mid;
	const d = 0.034 * depth,
		slice = height < 12 ? 1 : 3;
	function project(y: number) {
		const distance = old ? 1 - y / height : y / height;
		const ratio = distance / (1 - d * (1 - distance));
		return old ? 1 - ratio : ratio;
	}
	for (let i = 0; i < height; i += slice) {
		const j = Math.min(height, i + slice);
		const a = project(i),
			b = project(j);
		const crop = w * d * (old ? 1 - (a + b) / 2 : (a + b) / 2) * 0.5;
		c.drawImage(
			strip,
			crop,
			src + mid * a,
			w - 2 * crop,
			mid * (b - a),
			0,
			top + i,
			w,
			j - i,
		);
	}
	c.globalAlpha = depth;
	c.fillStyle = flapGradient(
		c,
		top,
		height,
		old ? ["#06070a80", "#030507dc"] : ["#07070991", "#ffeed90c", "#fff0d21a"],
	);
	c.fillRect(0, top, w, height);
	c.globalAlpha = 1;
}

function drawFlapPose(
	c: Context,
	strip: HTMLCanvasElement,
	src: number,
	w: number,
	h: number,
	pose: ReturnType<typeof leafPose>,
) {
	const { angle, depth, travel, upper, axis, edge } = pose;
	const mid = h / 2;
	if (angle < 0.001 || angle > Math.PI - 0.001) {
		c.drawImage(strip, 0, src + (angle > 1 ? h : 0), w, h, 0, 0, w, h);
		flapPins(c, w, mid);
		return;
	}
	// The new top and the old bottom remain visible behind the falling flap.
	const lower = upper + travel;
	c.drawImage(strip, 0, src + h + mid - upper, w, upper, 0, 0, w, upper);
	c.drawImage(strip, 0, src + mid, w, h - lower, 0, lower, w, h - lower);
	if (travel) {
		c.fillStyle = flapGradient(c, upper, travel, [
			"#050708",
			"#353536",
			"#0c0d0e",
			"#020305",
		]);
		c.fillRect(0, upper, w, travel);
		c.fillStyle = "#827865";
		for (const p of [0.12, 0.88])
			c.fillRect(w * p - 2, upper + 2, 4, Math.max(0, travel - 4));
	}
	const shade = Math.min(h - edge, depth * h * (39 / 96));
	if (shade > 0.1) {
		c.fillStyle = flapGradient(c, edge, shade, [
			"#010206c7",
			"#02030660",
			"#00000000",
		]);
		c.globalAlpha = Math.sqrt(depth);
		c.fillRect(0, edge, w, shade);
		c.globalAlpha = 1;
	}
	drawFlapSheet(c, strip, src, w, mid, axis, edge, depth);
	c.globalAlpha = depth;
	c.fillStyle = "#08090b";
	c.fillRect(0, edge - 1, w, 2);
	c.globalAlpha = 1;
	flapPins(c, w, axis);
}

export function createRenderer(c: Context, { shareColumns = false } = {}) {
	const flapSurfaces = new Map<string, Context>();
	const flapStrips = new Map<string, HTMLCanvasElement>();

	function flapStrip(sequence: Tile[]) {
		const { x, w, h, row } = sequence[0];
		const key = [
			shareColumns && !sequence[0].independent ? Math.min(row, 0) : row,
			x,
			w,
			h,
		].join("/");
		let strip = flapStrips.get(key);
		if (!strip) {
			strip = document.createElement("canvas");
			strip.width = Math.ceil(w);
			strip.height = 0;
			flapStrips.set(key, strip);
		}
		if (strip.height < h * sequence.length) strip.height = h * sequence.length;
		const context = strip.getContext("2d")!;
		context.save();
		context.clearRect(0, 0, strip.width, sequence.length * h);
		for (const tile of sequence) {
			paintLeaf(context, tile, false);
			context.translate(0, h);
		}
		context.restore();
		return strip;
	}

	function paint(tile: Tile) {
		c.save();
		c.translate(tile.x, tile.y);
		paintLeaf(c, tile);
		c.restore();
	}

	function flipLeaf(
		tile: Tile,
		strip: HTMLCanvasElement,
		step: number,
		elapsed: number,
		period: number,
	) {
		const { x, y, w, h } = tile;
		const key = w + "x" + h;
		let work = flapSurfaces.get(key);
		if (!work) {
			const canvas = document.createElement("canvas");
			canvas.width = Math.ceil(w);
			canvas.height = h;
			work = canvas.getContext("2d", { alpha: false })!;
			flapSurfaces.set(key, work);
		}
		// Average seven poses spanning 14.1 ms. The exposure tapers to zero at impact.

		const remaining = period - landingLeadMs - elapsed;
		const samples = elapsed > 15 && remaining > 0 ? 7 : 1;
		const spacing = 2.35 * Math.min(1, Math.max(0, remaining / 18));
		for (let i = 0; i < samples; i++) {
			const pose = leafPose(elapsed - i * spacing, period, h);
			drawFlapPose(work, strip, step * h, w, h, pose);
			c.globalAlpha = 1 / (1 + i);
			c.drawImage(work.canvas, 0, 0, w, h, x, y, w, h);
		}
		c.globalAlpha = 1;
	}

	return { paint, flapStrip, flipLeaf };
}

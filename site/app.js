import { createBoard, lettering } from "./pragotron.js";

const $ = (id) => document.getElementById(id);
const canvas = $("board");
const board = createBoard(canvas);
const defaults = {
	letters: "PRAGOTRON.JS",
	station: "08:12 | Praha hl. n. | 3\n08:26 | Brno | 5\n09:04 | Ostrava | 1",
	clock: "",
};
const messages = { ...defaults };
const input = $("message");
const motion = matchMedia("(prefers-reduced-motion: reduce)");
let mode = "letters",
	speed = 1,
	ink = "#fffbed",
	audible = false,
	cycle = 0,
	timer;
function dimensions() {
	if (mode === "clock") return { width: 1288, height: 188 };
	const lines = input.value.split("\n").slice(0, 5);
	if (mode === "station")
		return { width: 1288, height: 116 * lines.length - 12 };
	const seg = new Intl.Segmenter(undefined, { granularity: "grapheme" });
	const columns = Math.max(
		6,
		Math.min(
			24,
			...lines.map((s) => Array.from(seg.segment(s.toUpperCase())).length),
		),
	);
	return { width: columns * 108 - 8, height: lines.length * 156 - 10, columns };
}
// Each of these render functions can also run inside the exported HTML.
function textTiles({ lines, ink, columns }, cycle) {
	return lettering(
		lines.map((text) => ({ text, ink })),
		columns,
		cycle,
	);
}
function departures({ lines, ink }, cycle) {
	const rows = lines.map((line) => line.split("|").map((s) => s.trim()));
	const deck = rows.map(([, value]) => ({ value: value || "", ink }));
	return rows.flatMap(([time = "", city = "", track = ""], row) => {
		const y = row * 116;
		const base = { row, y, h: 104, ink, cycle, style: "label" };
		return [
			{ ...base, x: 0, w: 272, value: time, style: "digit" },
			{ ...base, x: 284, w: 830, value: city, style: "left", deck },
			{ ...base, x: 1126, w: 162, value: track, red: true },
		];
	});
}
function clock({ ink }) {
	const now = new Date();
	const time = [now.getHours(), now.getMinutes(), now.getSeconds()]
		.map((n) => String(n).padStart(2, "0"))
		.join(":");
	return Array.from(time, (value, i) => ({
		x: [0, 190, 380, 454, 644, 834, 908, 1098][i],
		w: value === ":" ? 64 : 180,
		h: 188,
		y: 0,
		row: -1,
		style: "digit",
		value,
		ink,
	}));
}
const renderers = { letters: textTiles, station: departures, clock };
function render(restart = false) {
	clearTimeout(timer);
	const { width, height, columns } = dimensions();
	const lines = input.value.split("\n").slice(0, 5);
	const tiles = renderers[mode]({ lines, ink, columns }, cycle);
	if (canvas.width !== width || canvas.height !== height || restart) {
		canvas.width = width;
		canvas.height = height;
		board.update([], false);
	}
	canvas.setAttribute(
		"aria-label",
		mode === "clock" ? tiles.map((t) => t.value).join("") : lines.join(", "),
	);
	board.update(tiles);
	if (mode === "clock")
		timer = setTimeout(() => render(), 1000 - (Date.now() % 1000) + 5);
}
function setMode(next) {
	mode = next;
	for (const btn of $("modes").children)
		btn.setAttribute("aria-pressed", btn.dataset.mode === mode);
	input.value = messages[mode];
	input.hidden = mode === "clock";
	input.style.display = input.hidden ? "none" : "block";
	input.rows = Math.min(5, input.value.split("\n").length);
	$("caption").textContent =
		mode === "letters"
			? "Message"
			: mode === "clock"
				? "Local time"
				: "Timetable";
	$("hint").textContent =
		mode === "letters"
			? "Enter adds a row · 5 rows, 24 letters each"
			: mode === "clock"
				? "Uses your device’s 24-hour clock."
				: "Time | Destination | Track · Up to 5 rows";
	render(true);
}
function setSpeed(n) {
	speed = n;
	board.setSpeed(n);
	for (const btn of $("speed").children)
		btn.setAttribute("aria-pressed", Number(btn.dataset.speed) === speed);
}
function setColor(value) {
	ink = value;
	let custom = true;
	for (const btn of document.querySelectorAll("[data-color]")) {
		if (btn.dataset.color === ink) custom = false;
		btn.setAttribute("aria-pressed", btn.dataset.color === ink);
	}
	$("custom").parentElement.classList.toggle("selected", custom);
	if (custom) $("custom").parentElement.style.background = value;
	else $("custom").parentElement.style.background = "";
	render();
}
function sound(value) {
	audible = value && !motion.matches;
	board.mute(!audible);
	$("audio").setAttribute("aria-pressed", audible);
	$("audio").querySelector("span").textContent = audible
		? "Sound on"
		: "Sound off";
	$("audio")
		.querySelector("use")
		.setAttribute("href", audible ? "#sound" : "#silent");
}
function replay() {
	cycle++;
	render(true);
}
function respectMotion() {
	$("motion").hidden = !motion.matches;
	$("audio").disabled = $("replay").disabled = motion.matches;
	for (const button of $("speed").children) button.disabled = motion.matches;
	if (motion.matches) sound(false);
}
motion.addEventListener("change", respectMotion);
respectMotion();
for (const btn of $("modes").children)
	btn.onclick = () => setMode(btn.dataset.mode);
for (const btn of $("speed").children)
	btn.onclick = () => {
		setSpeed(Number(btn.dataset.speed));
		replay();
	};
for (const btn of document.querySelectorAll("[data-color]")) {
	btn.style.background = btn.dataset.color;
	btn.onclick = () => setColor(btn.dataset.color);
}
$("custom").oninput = (e) => setColor(e.target.value);
$("audio").onclick = () => {
	sound(!audible);
	if (audible) replay();
};
$("replay").onclick = replay;
$("size").onchange = () => {
	document.querySelector(".machine").style.width =
		Number($("size").value) * 100 + "%";
};
input.oninput = () => {
	messages[mode] = input.value;
	input.rows = Math.min(5, input.value.split("\n").length);
	render();
};
$("reset").onclick = () => {
	Object.assign(messages, defaults);
	$("size").value = "1";
	$("size").onchange();
	sound(false);
	setSpeed(1);
	setMode(mode);
	setColor("#fffbed");
};
setMode(mode);

function snippet() {
	const { width, height, columns } = dimensions();
	const options = { ink, columns };
	if (mode !== "clock") options.lines = input.value.split("\n").slice(0, 5);
	const renderer = renderers[mode];
	const data = JSON.stringify(options).replaceAll("<", "\\u003c");
	const label =
		mode === "clock"
			? 'tiles.map(t=>t.value).join("")'
			: 'config.lines.join(", ")';
	return `<!doctype html>
<meta charset="utf-8">
<title>My split-flap board</title>
<canvas width="${width}" height="${height}" role="img"
 style="width:${Number($("size").value) * 100}%;height:auto"></canvas>
<button type="button">Enable sound</button>
<script type="module">
import { createBoard, lettering } from "https://simonvostry.github.io/pragotron.js/pragotron.js";

const config = ${data};
const canvas = document.querySelector("canvas");
const board = createBoard(canvas, { speed: ${speed} });

${renderer.toString()}

function refresh() {
 const tiles = ${renderer.name}(config, 0);
 canvas.setAttribute("aria-label", ${label});
 board.update(tiles);
 ${mode === "clock" ? "setTimeout(refresh, 1000 - Date.now() % 1000 + 5);" : ""}
}
const toggle = document.querySelector("button");
let muted = true;
toggle.onclick = () => {
 muted = !muted;
 board.mute(muted);
 toggle.textContent = muted ? "Enable sound" : "Mute";
 if (!muted) {
  board.update([], false);
  ${mode === "clock" ? "board.update(clock(config));" : "refresh();"}
 }
};
refresh();
</script>`;
}
$("codeButton").onclick = () => {
	$("source").textContent = snippet();
	$("copyButton").querySelector("span").textContent = "Copy HTML";
	$("snippet").showModal();
};
$("close").onclick = () => $("snippet").close();
$("copyButton").onclick = async () => {
	const label = $("copyButton").querySelector("span");
	try {
		await navigator.clipboard.writeText($("source").textContent);
		label.textContent = "Copied!";
	} catch {
		window.getSelection().selectAllChildren($("source"));
		label.textContent = "Selected · use Ctrl/Cmd+C";
	}
};

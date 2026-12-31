# Pragotron.js

A mechanical split-flap display for the browser. TypeScript, Canvas 2D and Web Audio, with an optional React component. No runtime dependencies in the core.

**[Try the interactive playground](https://simonvostry.github.io/pragotron.js/)** · [Usage](#usage) · [Watch the original boards](#watch-the-original-boards) · [Sound credits](AUDIO.md)

## From a model railway to the browser

Pragotron.js began as the information panel for a model train layout. The panel showed arrivals and departures across the entire layout on one wide screen. The visual reference was [this arrivals board at Praha-Holešovice](https://commons.wikimedia.org/wiki/File:Praha-Hole%C5%A1ovice,_tabule_p%C5%99%C3%ADjezd%C5%AF_(01).jpg).

Watch a destination change on a real board and you may see half a dozen unrelated stations go by. A single drum carries whole printed names. To reach the next station it has to turn past the intervening leaves. A clock has a separate drum for each digit. These two observations shaped the library's API.

[Pragotron](https://cs.wikipedia.org/wiki/Pragotron) was a Czechoslovak manufacturer. Its boards [also appeared in Poland, Hungary, East Germany and the Soviet Union](https://pragotron.sk/?=sk&ukaz=content%2Fis_popis). In Poland the name [entered everyday railway vocabulary](https://www.rynek-kolejowy.pl/wiadomosci/coraz-mniej-pragotronow-tablice-paletowe-zniknely-z-lublina--127055.html). The wider [split-flap display](https://en.wikipedia.org/wiki/Split-flap_display) family includes [Solari di Udine's flight information board in MoMA's collection](https://www.moma.org/collection/works/91954).

This is an independent software project inspired by that hardware. It has no affiliation with the original manufacturer.

## Watch the original boards

These are the three videos used during development. The links jump to specific observations.

| Footage | What to watch for |
| --- | --- |
| [Praha-Holešovice, 17 March 2013](https://www.youtube.com/watch?v=KQlcbSptY1M&t=2s) | The delay drum passes through large numbers on its way to a blank. [At 0:14](https://www.youtube.com/watch?v=KQlcbSptY1M&t=14s), compare black local destinations with red express destinations. |
| [Liberec, original controls](https://www.youtube.com/watch?v=8b769S0X8ZI&t=58s) | Drums come to rest at different times. Here the express train has a red class marker and a black destination. [At 1:00](https://www.youtube.com/watch?v=8b769S0X8ZI&t=60s), look for a thin red edge under some black leaves. |
| [Two modules up close](https://www.youtube.com/watch?v=ufXMoQlRUaY&t=7s) | One destination appears on both black and red leaves. The [45 to 50 minute transition at 0:19](https://www.youtube.com/watch?v=ufXMoQlRUaY&t=19s) was the motion reference. [At 0:32](https://www.youtube.com/watch?v=ufXMoQlRUaY&t=32s) the drum reaches the exceptional delay messages. |

The library models the exposed lower edge using the preceding leaf in the supplied deck. The videos do not establish the hidden order of every drum. Timing was tuned for the model layout.

## Usage

Choose **Get code** in the [playground](https://simonvostry.github.io/pragotron.js/) for a complete HTML example. The example loads the current browser module from GitHub Pages. For a pinned build, download the [versioned package](https://github.com/simonvostry/pragotron.js/releases/tag/v0.1.0) and run `npm install ./pragotron.js-0.1.0.tgz`.

```html
<canvas id="board" width="1288" height="146" role="img" aria-label="Pragotron.js"></canvas>
<button id="play">Play with sound</button>
<script type="module">
  import { createBoard, lettering } from "https://simonvostry.github.io/pragotron.js/pragotron.js";

  const board = createBoard(document.querySelector("#board"));
  let cycle = 0;
  const show = () => board.update(lettering([{ text: "PRAGOTRON.JS" }], 12, cycle++));
  document.querySelector("#play").onclick = () => {
    board.mute(false);
    show();
  };
  show();
</script>
```

`lettering(rows, columns, cycle)` centers one character per drum. Each row has a `text`, optional CSS `ink` color and optional `red` background. The canvas width is `108 * columns - 8` and its height is `156 * rows.length - 10`. Longer lines are clipped. CSS can scale the canvas.

### Whole labels and ordered drums

Pass one tile per position in row order, including empty positions. This example uses a 620 × 96 canvas.

```js
import { createBoard } from "pragotron.js";

const board = createBoard(document.querySelector("canvas"), { speed: 1 });
const deck = [{ value: "" }, { value: "LIBEREC" }, { value: "PRAHA", red: true }];
const destination = { x: 0, y: 0, w: 620, h: 96, row: 0, style: "left", deck, ordered: true };
board.update([{ ...destination, ...deck[2] }]);
```

- A tile has `x`, `y`, `w`, `h`, integer `row`, `value` and a `style` of `"left"`, `"label"` or `"digit"`. A newline prints two lines on one leaf. A left-aligned value can end with a separate lower inscription, for example `{ value: "Praha hl. n.", suffix: { text: "HL. N.", width: 77 } }`.
- `ordered: true` follows a small drum forward, including wraparound. Provide the destination in the deck, including its red flag. The default preview uses up to five intermediate labels to keep large lists inexpensive.
- Change `cycle` to spin again at the same value. Change `rowKey` on all cells in a row to replace the entire row. Use `row: -1` for independent clocks. Set `independent: true` for counters that synchronize again when their row changes.
- `board.update(tiles, false)` paints immediately. Layout changes rebuild the surface. Keep inputs immutable between calls. A stable `paintCase(context, tiles)` option can draw the background.
- `board.setSpeed(0.25)` gives quarter-speed playback. The range is 0.25–2. A tile can override its normal `period` in milliseconds, minimum 120.
- Sound starts muted. Call `board.mute(false)` in a click or key handler, `board.unlock()` to retry a suspended output and `board.mute(true)` to silence it. Call `board.destroy()` on teardown.
- Hidden tabs and reduced motion skip animation and sound. Provide a meaningful accessible label or an adjacent text table for live data.

### React

```tsx
import { useRef } from "react";
import { lettering } from "pragotron.js";
import { SplitFlap, type SplitFlapControls } from "pragotron.js/react";

export function Sign({ text }: { text: string }) {
  const sign = useRef<SplitFlapControls>(null);
  return <>
    <SplitFlap ref={sign} width={1288} height={146} label={text}
      tiles={lettering([{ text }])} />
    <button onClick={() => sign.current?.mute(false)}>Enable sound</button>
    <button onClick={() => sign.current?.mute(true)}>Mute</button>
  </>;
}
```

React 18 or newer is optional. The core works without React. The package embeds the WAV, so a locally bundled display can run offline.

## Motion and timing

The renderer comes from the original **Tabule** model railway project, variant D, commit `3c765212f1b082c6a4ff0266bf4205aea1747f63`. Leaf printing follows `fda7ee2766bb7a88c404d8059948b1df2148f436`. This library contains no layout data, control system or announcement recordings.

The pivot travels between two exposed pins. A rigid leaf accelerates through a perspective projection, casts a moving shadow and bounces once. Seven samples spaced 2.35 ms apart span 14.1 ms. The exposure shortens during the final 18 ms of the fall. The print is sharp at impact, with 16 ms left for the rebound.

Ordinary flips take 169–213 ms and clock digits take 318 ms. Rows pause for 300 ms. The engine caps elapsed wall time at 48 ms per frame before applying the speed multiplier. A stalled frame slows the motion. Impacts share the paint callback, simultaneous hits merge, and a 22 ms simulation-time guard suppresses near duplicates. [How the four clicks were made](AUDIO.md).

## Development

Use Node.js 24 and npm. Run `npm ci`, `npm test`, `npm run build` and `npm start`. The build writes the ESM library and TypeScript declarations to `dist/` and the static playground to `public-site/`. Run `npm pack` to produce an installable tarball. The Pages workflow builds and tests changes before deployment.

Tests cover pivot geometry, exposure, rebound, ordered drums, changing targets, reduced motion and synthetic one-hour playback at two frame rates. During extraction, 93 normal-speed and 289 quarter-speed Chromium frames matched the original reference pixel for pixel.

[MIT](LICENSE) © 2026 Simon Vostry

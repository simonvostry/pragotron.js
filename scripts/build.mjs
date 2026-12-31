import { build } from "esbuild";
import { cp, rm } from "node:fs/promises";

const core = {
	entryPoints: ["src/index.ts"],
	bundle: true,

	target: "es2022",
	loader: { ".wav": "dataurl" },
};
await build({ ...core, format: "esm", outfile: "dist/index.js" });
await build({
	...core,
	format: "iife",
	globalName: "Pragotron",
	outfile: "dist/pragotron.global.js",
});
await build({
	entryPoints: ["src/react.tsx"],
	bundle: true,
	format: "esm",
	target: "es2022",
	external: ["react", "./index.js"],
	outfile: "dist/react.js",
});
await rm("public-site", { recursive: true, force: true });
await cp("site", "public-site", { recursive: true });
await cp("dist/index.js", "public-site/pragotron.js");

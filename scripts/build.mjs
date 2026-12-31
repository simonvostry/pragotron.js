import { build } from "esbuild";
import { cp, rm } from "node:fs/promises";

await build({
	entryPoints: ["src/index.ts"],
	bundle: true,
	format: "esm",
	target: "es2022",
	loader: { ".wav": "dataurl" },
	outfile: "dist/index.js",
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

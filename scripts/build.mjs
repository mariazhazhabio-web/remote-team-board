// Builds the app into dist/ with esbuild (one minified JS bundle + one CSS file).
//   node scripts/build.mjs          production build
//   node scripts/build.mjs --serve  development server with rebuild-on-change at http://localhost:5173
import { build, context } from "esbuild";
import { copyFile, mkdir, rm } from "node:fs/promises";

const serve = process.argv.includes("--serve");
await rm("dist", { recursive: true, force: true });
await mkdir("dist", { recursive: true });
await copyFile("index.html", "dist/index.html");

const options = {
  entryPoints: { main: "src/main.tsx" },
  outdir: "dist/assets",
  bundle: true,
  format: "esm",
  target: "es2022",
  jsx: "automatic",
  minify: !serve,
  sourcemap: serve ? "inline" : false,
  define: { "process.env.NODE_ENV": JSON.stringify(serve ? "development" : "production") },
  logLevel: "info",
};

if (serve) {
  const ctx = await context(options);
  await ctx.watch();
  const { port } = await ctx.serve({ servedir: "dist", port: 5173 });
  console.log(`Dev server: http://localhost:${port}`);
} else {
  const result = await build({ ...options, metafile: true });
  const bytes = Object.values(result.metafile.outputs).reduce((sum, o) => sum + o.bytes, 0);
  console.log(`Built dist/ (${(bytes / 1024).toFixed(1)} KB before compression)`);
}

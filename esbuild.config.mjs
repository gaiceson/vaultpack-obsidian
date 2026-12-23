import esbuild from "esbuild";
import process from "node:process";

const banner = `/*
VaultPack AI — Context Bundler & Secret Masker for Obsidian
Built from the TypeScript source in src/ with esbuild. No minification or obfuscation.
License: MIT (see LICENSE)
*/`;

const watch = process.argv.includes("--watch");

const ctx = await esbuild.context({
  entryPoints: ["src/main.ts"],
  bundle: true,
  external: [
    "obsidian",
    "electron",
    "@codemirror/autocomplete",
    "@codemirror/collab",
    "@codemirror/commands",
    "@codemirror/language",
    "@codemirror/lint",
    "@codemirror/search",
    "@codemirror/state",
    "@codemirror/view",
    "@lezer/common",
    "@lezer/highlight",
    "@lezer/lr"
  ],
  format: "cjs",
  target: "es2018",
  logLevel: "info",
  sourcemap: watch ? "inline" : false,
  treeShaking: true,
  minify: false,
  banner: { js: banner },
  outfile: "main.js"
});

if (watch) {
  await ctx.watch();
} else {
  await ctx.rebuild();
  await ctx.dispose();
}

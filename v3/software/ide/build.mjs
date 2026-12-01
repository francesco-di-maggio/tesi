#!/usr/bin/env node
import esbuild from "esbuild";
import { readFileSync } from "node:fs";
import path from "node:path";

const pkg = JSON.parse(readFileSync("package.json", "utf-8"));
const isProduction = process.env.NODE_ENV === "production";

console.log(`Building TESI workspace v${pkg.version}...`);

await Promise.all([
  // Backend (Node.js)
  esbuild.build({
    entryPoints: ["src/server.js"],
    bundle: true,
    platform: "node",
    target: "node20",
    outfile: "dist/server.mjs",
    sourcemap: !isProduction,
    minify: isProduction,
    external: ["dgram", "http", "fs", "path", "net", "crypto", "events", "perf_hooks"],
    define: {
      "process.env.NODE_ENV": JSON.stringify(process.env.NODE_ENV || "development"),
    },
  }),

  // Frontend (Browser)
  esbuild.build({
    entryPoints: ["public/app.js"],
    bundle: true,
    platform: "browser",
    target: "es2020",
    outfile: "public/dist/app.min.js",
    sourcemap: !isProduction,
    minify: isProduction,
  }),
]);

console.log("✓ Build complete");

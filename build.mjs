import { build } from "esbuild";
await build({
  entryPoints: ["src/index.ts", "src/provider.ts"],
  outdir: "dist",
  format: "esm",
  platform: "node",
  target: "node22",
  bundle: false,
  logLevel: "warning",
});

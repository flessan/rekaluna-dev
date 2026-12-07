import { createReadStream, cpSync, existsSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import type { Plugin } from "vite";

const folders = ["cmaps", "standard_fonts", "wasm", "iccs"];
const pdf = dirname(createRequire(import.meta.url).resolve("pdfjs-dist/package.json"));

export function pdfAssets(): Plugin {
  return {
    name: "rekaluna-pdf-assets",
    configureServer(server) {
      server.middlewares.use("/pdf-assets", (req, res, next) => {
        const match = /^\/(cmaps|standard_fonts|wasm|iccs)\/([\w.-]+)$/.exec((req.url ?? "").split("?")[0]);
        if (!match || match[2] === "." || match[2] === "..") return next();
        const asset = resolve(pdf, match[1], match[2]);
        if (!existsSync(asset) || !statSync(asset).isFile()) return next();
        res.setHeader("content-type", asset.endsWith(".wasm") ? "application/wasm" : "application/octet-stream");
        createReadStream(asset).pipe(res);
      });
    },
    writeBundle(options) {
      for (const folder of folders) {
        cpSync(resolve(pdf, folder), resolve(options.dir ?? "dist", "pdf-assets", folder), {
          recursive: true,
          filter: (source) => !/quickjs[-.]|quickjs-eval/i.test(source),
        });
      }
    },
  };
}

#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientDir = path.resolve(__dirname, "..");
const standaloneCandidates = [
  path.join(clientDir, ".next", "standalone", "client", "server.js"),
  path.join(clientDir, ".next", "standalone", "server.js"),
];

const serverEntry = standaloneCandidates.find((p) => fs.existsSync(p));
if (!serverEntry) {
  console.error("Missing Next.js standalone server.js. Run `npm --prefix client run build` first.");
  process.exit(1);
}

const standaloneRoot = path.dirname(serverEntry);
const publicSrc = path.join(clientDir, "public");
const publicDest = path.join(standaloneRoot, "public");
if (fs.existsSync(publicSrc)) {
  fs.cpSync(publicSrc, publicDest, { recursive: true, force: true });
}

const staticSrc = path.join(clientDir, ".next", "static");
const staticDest = path.join(standaloneRoot, ".next", "static");
if (fs.existsSync(staticSrc)) {
  fs.cpSync(staticSrc, staticDest, { recursive: true, force: true });
}

process.env.PORT = process.env.PORT || "3000";
process.env.HOSTNAME = process.env.HOSTNAME || "0.0.0.0";
process.chdir(standaloneRoot);

await import(pathToFileURL(serverEntry).href);

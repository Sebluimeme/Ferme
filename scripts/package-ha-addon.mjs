#!/usr/bin/env node
import { cp, mkdir, rm } from "node:fs/promises";
import { resolve, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const target = process.argv[2];
if (!target || !resolve(target).startsWith("/tmp/")) throw new Error("Choose a target under /tmp");
const destination = resolve(target);
await rm(destination, { recursive: true, force: true });
await mkdir(destination, { recursive: true });
const addon = "integrations/home-assistant/addons/ferme_bridge";
for (const name of ["config.yaml", "Dockerfile", "package.json", "package-lock.json", "README.md"]) await cp(join(root, addon, name), join(destination, name));
await cp(join(root, addon, "addon-runner.mjs"), join(destination, "app/addon-runner.mjs"));
for (const name of ["home-assistant-irrigation-bridge.mjs", "home-assistant-chauffage-bridge.mjs", "home-assistant-heating-control-bridge.mjs", "home-assistant-room-d-bridge.mjs"]) await cp(join(root, "scripts", name), join(destination, "app/scripts", name));
for (const name of ["irrigationScheduler.ts", "citerneEau.ts", "irrigationSafety.ts", "weatherUnderground.ts", "chauffage.ts", "chauffage-history.ts", "heating-control.ts", "room-d-control.ts"]) await cp(join(root, "src/lib", name), join(destination, "app/src/lib", name));
console.log(`Prepared Ferme addon at ${destination}`);

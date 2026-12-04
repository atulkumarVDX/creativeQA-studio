#!/usr/bin/env node

import { spawn } from "node:child_process";
import { loadProjectEnv } from "./load-project-env.mjs";

loadProjectEnv(process.cwd());

const appArgs = process.argv.slice(2);
const renderer = spawn(process.execPath, ["scripts/ctv-ott-renderer.mjs"], { stdio: "inherit" });
const app = spawn(appArgs[0] || "vite", appArgs.slice(1), { stdio: "inherit", shell: false });

// The renderer stops its own FFmpeg children on SIGTERM (escalating to
// SIGKILL after a short grace), so wait for it rather than exiting first.
const CHILD_EXIT_WAIT_MS = 8000;

function hasExited(child) {
  return child.exitCode !== null || child.signalCode !== null;
}

function waitForExit(child) {
  if (hasExited(child)) return Promise.resolve();
  return new Promise(resolveExit => {
    const timer = setTimeout(resolveExit, CHILD_EXIT_WAIT_MS);
    child.once("exit", () => {
      clearTimeout(timer);
      resolveExit();
    });
  });
}

let stopping = false;
async function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of [renderer, app]) if (!hasExited(child)) child.kill("SIGTERM");
  await Promise.all([waitForExit(renderer), waitForExit(app)]);
  process.exit(code);
}

process.on("SIGINT", () => stop(0));
process.on("SIGTERM", () => stop(0));
process.on("SIGHUP", () => stop(0));
renderer.on("error", error => { console.error(`CTV/OTT renderer failed to start: ${error.message}`); stop(1); });
app.on("error", error => { console.error(`Preview app failed to start: ${error.message}`); stop(1); });
app.on("exit", (code, signal) => stop(typeof code === "number" ? code : signal ? 1 : 0));

#!/usr/bin/env node
/*
 * Repository build orchestration. Every step is also runnable by hand with `pac` / `npm`;
 * this file only wires them together so CI and a laptop run the same commands.
 *
 * ADD NEW BUILD STEP HERE: register a function in TASKS below.
 */
"use strict";

const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const CANVAS_SRC = path.join(ROOT, "canvas-app");
const SOLUTION = path.join(ROOT, "solution");
const SOLUTION_SRC = path.join(SOLUTION, "src");

// The canvas app and the cloud flow are authored as source; these are the generated copies that
// Solution Packager consumes. Both are git-ignored build outputs.
const CANVAS_MSAPP = path.join(
  SOLUTION_SRC,
  "CanvasApps",
  "cfs_configurablestarterapp_e4f1a_DocumentUri.msapp"
);
const FLOW_SOURCE = path.join(ROOT, "flows", "RecordCreated.json");
const FLOW_STAGED = path.join(
  SOLUTION_SRC,
  "Workflows",
  "RecordCreatedConfigurableNotification-9A8F0F0E-6F4F-4A35-8A3A-2B3B7A1C9D01.json"
);

function run(command, args, cwd) {
  console.log(`> ${command} ${args.join(" ")}`);
  execFileSync(command, args, { cwd: cwd || ROOT, stdio: "inherit" });
}

function npmRun(prefix, script) {
  run(process.platform === "win32" ? "npm.cmd" : "npm", ["--prefix", prefix, "run", script]);
}

const TASKS = {
  "build:pcf": () => {
    npmRun("pcf/dynamic-form", "build");
    npmRun("pcf/configurable-dashboard", "build");
  },

  "canvas:pack": () => {
    fs.mkdirSync(path.dirname(CANVAS_MSAPP), { recursive: true });
    run("pac", ["canvas", "pack", "--sources", CANVAS_SRC, "--msapp", CANVAS_MSAPP]);
  },

  // Round-trips the packed app back to source. Use it after editing the app in Power Apps Studio:
  // download the .msapp, unpack it here, then commit the YAML diff.
  "canvas:unpack": () => {
    if (!fs.existsSync(CANVAS_MSAPP)) {
      throw new Error(`No .msapp at ${CANVAS_MSAPP}. Export one from Studio or run canvas:pack.`);
    }
    run("pac", ["canvas", "unpack", "--msapp", CANVAS_MSAPP, "--sources", CANVAS_SRC]);
  },

  "flow:stage": () => {
    fs.mkdirSync(path.dirname(FLOW_STAGED), { recursive: true });
    fs.copyFileSync(FLOW_SOURCE, FLOW_STAGED);
    console.log(`staged ${path.relative(ROOT, FLOW_STAGED)}`);
  },

  // dotnet build packs solution/src; the ProjectReferences in solution.cdsproj build both PCF
  // controls and drop their bundles into the solution first.
  "solution:pack": () => {
    // Unmanaged: the app must stay editable in Studio so each environment can bind its own
    // Dataverse data sources. Pass -p:SolutionPackageType=Managed for a locked production build.
    run(
      "dotnet",
      ["build", "solution.cdsproj", "-c", "Release", "-p:SolutionPackageType=Unmanaged"],
      SOLUTION
    );
    const zip = path.join(SOLUTION, "bin", "Release", "solution.zip");
    if (!fs.existsSync(zip)) throw new Error(`Solution zip not produced at ${zip}`);
    const outDir = path.join(ROOT, "out");
    fs.mkdirSync(outDir, { recursive: true });
    const target = path.join(outDir, "ConfigurableStarterTemplate.zip");
    fs.copyFileSync(zip, target);
    console.log(`solution artifact: ${path.relative(ROOT, target)}`);
  },

  build: () => {
    TASKS["canvas:pack"]();
    TASKS["flow:stage"]();
    TASKS["solution:pack"]();
  },

  clean: () => {
    for (const dir of [
      path.join(ROOT, "out"),
      path.join(SOLUTION, "bin"),
      path.join(SOLUTION, "obj"),
      path.join(ROOT, "pcf", "dynamic-form", "out"),
      path.join(ROOT, "pcf", "configurable-dashboard", "out"),
    ]) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
    fs.rmSync(CANVAS_MSAPP, { force: true });
    fs.rmSync(FLOW_STAGED, { force: true });
  },
};

const requested = process.argv.slice(2);
if (requested.length === 0) {
  console.error(`usage: node tools/build.js <${Object.keys(TASKS).join("|")}>`);
  process.exit(2);
}
for (const name of requested) {
  const task = TASKS[name];
  if (task === undefined) {
    console.error(`unknown task '${name}'. Known: ${Object.keys(TASKS).join(", ")}`);
    process.exit(2);
  }
  task();
}

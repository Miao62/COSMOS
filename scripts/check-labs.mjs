// Run the production single-file UI in isolated browser profiles. No dev
// server, saved user session or source-tree screenshots are required.
import { spawn } from "node:child_process";
import { mkdir, readFile, writeFile, access } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const groups = {
  legacy: [
    "browser",
    "device-browser",
    "amplifier-browser",
    "differential-browser",
    "mirror-browser",
    "experiment-browser",
    "analog-ease-browser",
    "analog-plots",
    "spectral-browser",
    "interaction-browser",
    "mirror-ux-browser",
    "differential-ux-browser",
    "spectral-ux-browser",
  ],
  digital: [
    "front-browser",
    "seq-browser",
    "memory-browser",
    "studio-browser",
    "layout-digital",
  ],
  analog: [
    "opamp-browser",
    "stability-browser",
    "reference-browser",
    "analog-browser",
    "layout-analog",
    "workbench-browser",
    "plot-layout",
  ],
};
const queue = process.argv.slice(2);
const all = Object.values(groups).flat();
const jobs = [
  ...new Set(queue.length ? queue.flatMap((k) => groups[k] ?? [k]) : all),
];
for (const k of jobs) if (!all.includes(k)) throw Error("Unknown UI test " + k);
const root = resolve(process.env.COSMOS_QA_DIR ?? "test-results", "course-ui");
const file = (name) => pathToFileURL(resolve("dist", name)).href;
const main = file("COSMOS.html");
await access(resolve("dist/COSMOS.html")).catch(() => {
  throw Error("Run npm run standalone first");
});
const route = {
  "device-browser": "Device",
  "amplifier-browser": "Amplifier",
  "differential-browser": "Differential",
  "differential-ux-browser": "Differential",
  "mirror-browser": "Current-Mirror",
  "mirror-ux-browser": "Current-Mirror",
};
async function run(name) {
  const dir = resolve(root, name);
  await mkdir(dir, { recursive: true });
  const url =
    name in route ? file("COSMOS-" + route[name] + "-Lab.html") : main;
  const layout = name.startsWith("layout-");
  const script = resolve("tests", (layout ? "studio-layout" : name) + ".mjs");
  const args = [script];
  if (!["seq-browser", "stability-browser"].includes(name)) args.push(url);
  if (name === "opamp-browser") args.push(dir);
  if (layout) args.push(name.slice(7));
  const started = Date.now();
  console.log("RUN", name);
  const child = spawn(process.execPath, args, {
    windowsHide: true,
    env: { ...process.env, COSMOS_URL: url, COSMOS_QA_DIR: dir },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let log = "";
  for (const s of [child.stdout, child.stderr]) {
    s.setEncoding("utf8");
    s.on("data", (v) => (log += v));
  }
  const code = await new Promise((accept, reject) => {
    child.on("close", accept);
    child.on("error", reject);
  });
  await writeFile(resolve(dir, "result.txt"), log);
  const ms = Date.now() - started;
  const result = { name, code, seconds: ms / 1000 };
  if (layout && code === 0) {
    const views = JSON.parse(
      await readFile(
        resolve(dir, "geometry-" + name.slice(7), "states.json"),
        "utf8",
      ),
    );
    result.views = views.length;
    result.inspect = views
      .filter(
        (v) =>
          v.overlap?.length ||
          v.outside?.length ||
          v.bad ||
          v.problem ||
          v.tiny ||
          v.missing,
      )
      .map((v) => v.id);
    console.log(
      "SVG",
      views.length,
      "views",
      result.inspect.length ? "Inspect " + result.inspect.join(", ") : "clean",
    );
  }
  await writeFile(resolve(dir, "result.json"), JSON.stringify(result, null, 2));
  console.log(code === 0 ? "PASS" : "FAIL", name, result.seconds + "s");
  if (code !== 0) console.error(log.slice(-1200));
  return result;
}
let failed = [];
for (const job of jobs) {
  const r = await run(job);
  if (r.code !== 0) failed.push(job);
}
console.log(
  jobs.length - failed.length + "/" + jobs.length + " browser suites passed",
);
if (failed.length) {
  console.error("Failures", failed.join(", "));
  process.exitCode = 1;
}

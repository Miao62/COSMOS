// Package the verified production bundle as one offline HTML document.
import { readFile, writeFile } from "node:fs/promises";
import { resolve, dirname } from "node:path";
const source = resolve("dist/index.html"),
  dir = dirname(source);
let html = await readFile(source, "utf8");
const script = html.match(/<script\b[^>]*\bsrc="([^"]+)"[^>]*><\/script>/);
const sheet = html.match(
  /<link\b[^>]*rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/,
);
if (!script || !sheet)
  throw Error("Expected one bundle and one stylesheet in Vite output");
const js = await readFile(resolve(dir, script[1]), "utf8"),
  css = await readFile(resolve(dir, sheet[1]), "utf8");
html = html
  .replace(script[0], "")
  .replace(sheet[0], () => "<style>" + css + "</style>")
  .replace(
    "</body>",
    () =>
      '<script type="module">' +
      js.replace(/<\/script/gi, "<\\/script") +
      "</script></body>",
  );
await writeFile(process.argv[2] ?? "dist/COSMOS.html", html);
const labFile =
  process.argv[3] ?? (!process.argv[2] ? "dist/COSMOS-Device-Lab.html" : null);
if (labFile)
  await writeFile(
    labFile,
    html.replace("<html ", '<html data-entry="device-lab" '),
  );

if (!process.argv[2] || process.argv[4])
  await writeFile(
    process.argv[4] ?? "dist/COSMOS-Amplifier-Lab.html",
    html.replace("<html ", '<html data-entry="amplifier-lab" '),
  );

if (!process.argv[2] || process.argv[5])
  await writeFile(
    process.argv[5] ?? "dist/COSMOS-Differential-Lab.html",
    html.replace("<html ", '<html data-entry="differential-lab" '),
  );

if (!process.argv[2] || process.argv[6])
  await writeFile(
    process.argv[6] ?? "dist/COSMOS-Current-Mirror-Lab.html",
    html.replace("<html ", '<html data-entry="current-mirror-lab" '),
  );

if (!process.argv[2])
  for (const name of ["Frequency", "Noise", "Feedback", "Op-Amp", "Stability", "Reference"])
    await writeFile(
      "dist/COSMOS-" + name + "-Lab.html",
      html.replace(
        "<html ",
        '<html data-entry="' + name.toLowerCase() + '-lab" ',
      ),
    );

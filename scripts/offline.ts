import { createHash } from "node:crypto";
import { globSync, readFileSync, statSync, writeFileSync } from "node:fs";

const out = new URL("../out/", import.meta.url);
const skip = /opengraph-image|_not-found|^404\.html$|^offline\.js$|^_headers$/;
const names = globSync("**/*", { cwd: out }).map((name) => name.replaceAll("\\", "/")).filter((name) => statSync(new URL(name, out)).isFile() && !skip.test(name)).sort();
const code = readFileSync(new URL("offline-worker.js", import.meta.url), "utf8");
const hash = createHash("sha256").update(code);
for (const name of names) hash.update(name).update(readFileSync(new URL(name, out)));
const files = names.map((name) => `/${name === "index.html" ? "" : name.replace(/\.html$/, "")}`);
writeFileSync(new URL("offline.js", out), `self.offline = ${JSON.stringify({ version: hash.digest("hex").slice(0, 12), files })};\n${code}`);
console.log(`Kept ${files.length} files for playing offline`);

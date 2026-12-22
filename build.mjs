import { copyFile, cp, link, mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { applyText, problems } from "./src/text.mjs";

const root = dirname(fileURLToPath(import.meta.url));
const outFlag = process.argv.indexOf("--out");
const out = resolve(outFlag > -1 ? process.argv[outFlag + 1] : join(root, "dist"));
const textDir = join(root, "text");
const reserved = new Set(["about", "privacy", "credits", "js", "css", "vendor", "schizo", "gallery", "models"]);

async function write(path, content) {
  const target = join(out, path);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, content);
}

async function galleryItems(folder) {
  const names = existsSync(folder) ? await readdir(folder) : [];
  const items = [];
  for (const file of names) {
    if (!/\.(jpe?g|png|gif|webp|avif|mp4|webm)$/i.test(file)) continue;
    const captionFile = join(folder, file.replace(/\.[^.]+$/, ".txt"));
    const caption = existsSync(captionFile) ? (await readFile(captionFile, "utf8")).trim() : "";
    items.push({ file, caption, video: /\.(mp4|webm)$/i.test(file), time: (await stat(join(folder, file))).mtimeMs });
  }
  return items.sort((a, b) => b.time - a.time);
}

const edited = [];
async function withText(file, target, label, mode, skip) {
  const source = await readFile(file, "utf8");
  const patched = await applyText(source, join(textDir, label.replace(/\.m?js$/, ".txt")), label, mode, skip);
  await writeFile(target, patched);
  if (patched !== source) edited.push({ target, source, label });
}

async function keepParsable() {
  const checker = `const vm = require("node:vm"); const fs = require("node:fs"); const bad = []; for (const file of JSON.parse(fs.readFileSync(0, "utf8"))) { try { new vm.SourceTextModule(fs.readFileSync(file, "utf8")); } catch (error) { bad.push([file, error.message]); } } process.stdout.write(JSON.stringify(bad));`;
  const bad = JSON.parse(execFileSync(process.execPath, ["--experimental-vm-modules", "--no-warnings", "-e", checker], { input: JSON.stringify(edited.map(({ target }) => target)) }));
  for (const [target, message] of bad) {
    const { source, label } = edited.find((entry) => entry.target === target);
    await writeFile(target, source);
    problems.push(`text/${label.replace(/\.m?js$/, ".txt")}: з цими правками файл ламається (${message}),тому для нього взято оригінальні тексти`);
  }
  edited.length = 0;
}

const work = await mkdtemp(join(tmpdir(), "roofnyak-"));
await mkdir(join(work, "catalog"));
for (const name of await readdir(join(root, "src/catalog"))) {
  const file = join(root, "src/catalog", name);
  if (name === "index.mjs") await copyFile(file, join(work, "catalog", name));
  else await withText(file, join(work, "catalog", name), `catalog/${name}`, "all", /id: "$/);
}
await withText(join(root, "src/pages.mjs"), join(work, "pages.mjs"), "pages.mjs", "page");
await withText(join(root, "src/credits.mjs"), join(work, "credits.mjs"), "credits.mjs", "all", /url: "$/);
await keepParsable();
const categories = (await import(pathToFileURL(join(work, "catalog/index.mjs")))).default;
const pages = await import(pathToFileURL(join(work, "pages.mjs")));
const credits = (await import(pathToFileURL(join(work, "credits.mjs")))).default;

await rm(out, { recursive: true, force: true });
await cp(join(root, "src/static"), out, { recursive: true });
for (const file of await readdir(out, { recursive: true })) {
  if (!file.endsWith(".js") || file.startsWith("vendor")) continue;
  await withText(join(out, file), join(out, file), file, file === "schizo/bits.js" ? "all" : "cyrillic");
}
await keepParsable();
await rm(work, { recursive: true, force: true });

const modelsDir = join(root, "models");
if (existsSync(modelsDir)) {
  for (const file of await readdir(modelsDir, { recursive: true })) {
    const source = join(modelsDir, file);
    if (!(await stat(source)).isFile() || file.endsWith(".part")) continue;
    const target = join(out, "models", file);
    await mkdir(dirname(target), { recursive: true });
    await link(source, target).catch((error) => {
      if (error.code !== "EXDEV") throw error;
      return copyFile(source, target);
    });
  }
}

const missing = [];
for (const category of categories) {
  for (const tool of category.tools) {
    if (reserved.has(tool.id)) throw new Error(`Tool id "${tool.id}" is reserved`);
    if (!tool.gallery && !existsSync(join(out, "js/tools", `${tool.id}.js`))) missing.push(tool.id);
  }
}
const built = categories
  .map((category) => ({ ...category, tools: category.tools.filter((tool) => !missing.includes(tool.id)) }))
  .filter((category) => category.tools.length);

await write("index.html", pages.home(built));
await write("about/index.html", pages.about());
await write("privacy/index.html", pages.privacy(built));
await write("credits/index.html", pages.credits(credits));
await write("404.html", pages.notFound());
const lastChange = async (...files) => {
  const times = await Promise.all(files.map((file) => stat(join(root, file)).then((info) => info.mtimeMs, () => 0)));
  return new Date(Math.max(...times)).toISOString().slice(0, 10);
};
const changed = {};
for (const path of ["/", "/about/", "/privacy/", "/credits/"]) changed[path] = await lastChange("src/pages.mjs", "text/pages.txt", ...(path === "/credits/" ? ["src/credits.mjs", "text/credits.txt"] : []));
for (const tool of built.flatMap((category) => category.tools)) changed[`/${tool.id}/`] = await lastChange(`src/static/js/tools/${tool.id}.js`, `text/js/tools/${tool.id}.txt`, `src/static/css/${tool.id}.css`);
await write("sitemap.xml", pages.sitemap(built, changed));
await write("robots.txt", "User-agent: *\nDisallow: /models/\nDisallow: /404\n\nSitemap: https://roofnyak.info/sitemap.xml\n");

for (const category of built) {
  for (const tool of category.tools) {
    if (tool.gallery) {
      await write(`${tool.id}/index.html`, pages.gallery(tool, await galleryItems(join(root, "src/static", tool.id))));
      continue;
    }
    const hasStylesheet = existsSync(join(out, "css", `${tool.id}.css`));
    await write(`${tool.id}/index.html`, pages.tool(tool, category, hasStylesheet));
  }
}

const files = (await readdir(out, { recursive: true })).sort();
const hash = createHash("sha256");
for (const file of files) if (/\.(js|css|svg|png|ico)$/.test(file) && !file.startsWith("models")) hash.update(file).update(await readFile(join(out, file)));
const version = hash.digest("hex").slice(0, 10);
const codeAsset = /(["'])(\/(?:js|vendor|schizo|css)\/[^"'?]+\.(?:js|css)|\/style\.css|\/[\w-]+\.svg)\1/g;
const pageAsset = new RegExp(codeAsset.source.replace("\\.svg)", "\\.(?:svg|png|ico))"), "g");
for (const file of files) {
  if (!/\.(js|html|css)$/.test(file) || file.startsWith("vendor")) continue;
  const content = await readFile(join(out, file), "utf8");
  const versioned = content.replace(file.endsWith(".html") ? pageAsset : codeAsset, (_, quote, url) => `${quote}${url}?v=${version}${quote}`);
  if (versioned !== content) await writeFile(join(out, file), versioned);
}

console.log(`Built ${out}`);
if (missing.length) console.log(`Skipped tools without code: ${missing.join(", ")}`);
if (problems.length) console.log(`\nправки з text/ які не застосувались:\n${problems.map((line) => `  ${line}`).join("\n")}`);

import { execFile } from "node:child_process";
import { createServer } from "node:http";
import { mkdir, readdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const host = "127.0.0.1";
const port = Number(process.env.MARKD_PUBLISH_PORT || 4319);
const repoRoot = process.cwd();
const publishedDir = path.resolve(repoRoot, "published");
const pagesDir = path.resolve(publishedDir, "pages");
const branch = process.env.MARKD_PUBLISH_BRANCH || "main";
const skipPush = process.env.MARKD_SKIP_PUSH === "1";

if (!pagesDir.startsWith(`${publishedDir}${path.sep}`)) throw new Error("Unsafe publish directory.");

function corsHeaders(origin) {
  return {
    "access-control-allow-origin": origin || `http://${host}`,
    "access-control-allow-methods": "GET, POST, OPTIONS",
    "access-control-allow-headers": "content-type",
    "cache-control": "no-store",
  };
}

function allowedOrigin(origin) {
  if (!origin) return true;
  try {
    const url = new URL(origin);
    return url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  } catch {
    return false;
  }
}

function json(response, status, body, origin) {
  response.writeHead(status, { ...corsHeaders(origin), "content-type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(body));
}

async function git(...args) {
  return execFileAsync("git", ["-c", `safe.directory=${repoRoot.replaceAll("\\", "/")}`, ...args], {
    cwd: repoRoot,
    windowsHide: true,
    maxBuffer: 1024 * 1024 * 8,
  });
}

function githubPagesUrl(remote) {
  const match = remote.trim().match(/github\.com[/:]([^/]+)\/([^/]+?)(?:\.git)?$/i);
  if (!match) return null;
  const [, owner, repository] = match;
  return `https://${owner.toLowerCase()}.github.io/${repository}/`;
}

function validateManifest(value, fileNames) {
  if (!value || typeof value !== "object" || !Array.isArray(value.pages) || value.pages.length === 0) throw new Error("The comic manifest is empty.");
  if (value.pages.length !== fileNames.length) throw new Error("The page list does not match the uploaded PNG files.");
  const pages = value.pages.map((page, index) => {
    const expectedFile = `pages/${fileNames[index]}`;
    if (!page || typeof page !== "object" || page.file !== expectedFile) throw new Error(`Invalid page entry ${index + 1}.`);
    return { id: String(page.id || `page-${index + 1}`).slice(0, 120), title: String(page.title || `Page ${index + 1}`).slice(0, 160), file: expectedFile };
  });
  return {
    title: String(value.title || "Markd").slice(0, 160),
    publishedAt: new Date().toISOString(),
    pageSize: value.pageSize && Number.isFinite(value.pageSize.width) && Number.isFinite(value.pageSize.height)
      ? { width: value.pageSize.width, height: value.pageSize.height }
      : null,
    pages,
  };
}

async function publish(form) {
  let remote = "";
  if (!skipPush) {
    try {
      ({ stdout: remote } = await git("remote", "get-url", "github"));
    } catch {
      throw new Error("GitHub remote is not configured yet. Add a remote named 'github' first.");
    }
    if (!/github\.com[/:]/i.test(remote)) throw new Error("The 'github' remote does not point to GitHub.");
  }

  const files = form.getAll("pages");
  if (files.length === 0 || files.length > 200) throw new Error("Publish between 1 and 200 pages.");
  const fileNames = files.map((file, index) => {
    if (!(file instanceof File) || file.type !== "image/png") throw new Error(`Page ${index + 1} is not a PNG file.`);
    if (file.size > 50 * 1024 * 1024) throw new Error(`Page ${index + 1} is larger than 50 MB.`);
    const expected = `page-${String(index + 1).padStart(3, "0")}.png`;
    if (file.name !== expected) throw new Error(`Unexpected page filename: ${file.name}`);
    return expected;
  });
  const rawManifest = form.get("manifest");
  if (typeof rawManifest !== "string") throw new Error("The comic manifest is missing.");
  const manifest = validateManifest(JSON.parse(rawManifest), fileNames);

  await mkdir(pagesDir, { recursive: true });
  for (const existing of await readdir(pagesDir)) {
    if (/^page-\d{3}\.png$/.test(existing) && !fileNames.includes(existing)) await unlink(path.join(pagesDir, existing));
  }
  await Promise.all(files.map(async (file, index) => writeFile(path.join(pagesDir, fileNames[index]), Buffer.from(await file.arrayBuffer()))));
  await writeFile(path.join(publishedDir, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`, "utf8");

  if (skipPush) return { message: `Prepared ${files.length} pages locally.`, url: null };

  await git("add", "--", "published");
  const { stdout: staged } = await git("diff", "--cached", "--name-only", "--", "published");
  if (staged.trim()) await git("commit", "-m", `Publish ${manifest.title} (${files.length} pages)`, "--", "published");
  await git("push", "github", `HEAD:${branch}`);
  return { message: `Published ${files.length} pages.`, url: githubPagesUrl(remote) };
}

const server = createServer(async (request, response) => {
  const origin = request.headers.origin || "";
  if (!allowedOrigin(origin)) return json(response, 403, { error: "Only the local Markd editor may publish." }, origin);
  if (request.method === "OPTIONS") {
    response.writeHead(204, corsHeaders(origin));
    return response.end();
  }
  if (request.method === "GET" && request.url === "/health") return json(response, 200, { ready: true }, origin);
  if (request.method !== "POST" || request.url !== "/publish") return json(response, 404, { error: "Not found." }, origin);
  const contentLength = Number(request.headers["content-length"] || 0);
  if (contentLength > 300 * 1024 * 1024) return json(response, 413, { error: "The publication is larger than 300 MB." }, origin);

  try {
    const webRequest = new Request(`http://${host}:${port}/publish`, {
      method: "POST",
      headers: request.headers,
      body: Readable.toWeb(request),
      duplex: "half",
    });
    const result = await publish(await webRequest.formData());
    json(response, 200, result, origin);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Publishing failed.";
    json(response, 500, { error: message }, origin);
  }
});

server.listen(port, host, () => {
  console.log(`Markd publisher ready at http://${host}:${port}`);
  if (!skipPush) console.log("Publish target: GitHub remote named 'github'");
});


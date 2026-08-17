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

async function resolveGitHubRemote() {
  const preferred = [process.env.MARKD_PUBLISH_REMOTE, "github", "origin"].filter(Boolean);
  const { stdout: configured } = await git("remote");
  const candidates = [...new Set([...preferred, ...configured.split(/\r?\n/).filter(Boolean)])];
  for (const name of candidates) {
    try {
      const { stdout: url } = await git("remote", "get-url", name);
      if (/github\.com[/:]/i.test(url)) return { name, url: url.trim() };
    } catch {
      // Keep checking the remaining configured remotes.
    }
  }
  throw new Error("No GitHub remote was found. Add the GitHub repository as 'origin' or 'github'.");
}

async function waitForDeployment(url, publishedAt) {
  if (!url) return false;
  for (let attempt = 0; attempt < 30; attempt += 1) {
    try {
      const response = await fetch(`${url}manifest.json?publish=${encodeURIComponent(publishedAt)}`, { cache: "no-store" });
      if (response.ok && (await response.json()).publishedAt === publishedAt) return true;
    } catch {
      // GitHub Pages may be unavailable for a short time during deployment.
    }
    await new Promise((resolve) => setTimeout(resolve, 4000));
  }
  return false;
}

function translatedStrings(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value)
    .filter(([code, translation]) => ["en", "hu"].includes(code) && typeof translation === "string" && translation.trim())
    .map(([code, translation]) => [code, translation.slice(0, 160)]));
}

function validateManifest(value, fileNames) {
  if (!value || typeof value !== "object" || !Array.isArray(value.pages) || value.pages.length === 0) throw new Error("The comic manifest is empty.");
  const expectedUploads = new Set();
  const pages = value.pages.map((page, index) => {
    if (!page || typeof page !== "object") throw new Error(`Invalid page entry ${index + 1}.`);
    const baseName = `page-${String(index + 1).padStart(3, "0")}.png`;
    const englishFile = `pages/${baseName}`;
    const hungarianName = `page-${String(index + 1).padStart(3, "0")}-hu.png`;
    const hungarianFile = page.files?.hu === `pages/${hungarianName}` ? `pages/${hungarianName}` : englishFile;
    if (page.file !== englishFile || (page.files?.en && page.files.en !== englishFile)) throw new Error(`Invalid page entry ${index + 1}.`);
    expectedUploads.add(baseName);
    if (hungarianFile !== englishFile) expectedUploads.add(hungarianName);
    return {
      id: String(page.id || `page-${index + 1}`).slice(0, 120),
      title: String(page.title || `Page ${index + 1}`).slice(0, 160),
      titleTranslations: translatedStrings(page.titleTranslations),
      kind: page.kind === "cover" ? "cover" : "story",
      file: englishFile,
      files: { en: englishFile, hu: hungarianFile },
    };
  });
  if (expectedUploads.size !== fileNames.length || fileNames.some((fileName) => !expectedUploads.has(fileName))) throw new Error("The page list does not match the uploaded PNG files.");
  return {
    title: String(value.title || "Markd").slice(0, 160),
    titleTranslations: translatedStrings(value.titleTranslations),
    publishedAt: new Date().toISOString(),
    readingDirection: value.readingDirection === "rtl" ? "rtl" : "ltr",
    defaultLanguage: "en",
    languages: [{ code: "en", label: "English" }, { code: "hu", label: "Magyar" }],
    pageSize: value.pageSize && Number.isFinite(value.pageSize.width) && Number.isFinite(value.pageSize.height)
      ? { width: value.pageSize.width, height: value.pageSize.height }
      : null,
    pages,
  };
}

async function publish(form) {
  let remote = null;
  if (!skipPush) {
    remote = await resolveGitHubRemote();
  }

  const files = form.getAll("pages");
  if (files.length === 0 || files.length > 400) throw new Error("Publish between 1 and 400 localized page images.");
  const fileNames = files.map((file, index) => {
    if (!(file instanceof File) || file.type !== "image/png") throw new Error(`Page ${index + 1} is not a PNG file.`);
    if (file.size > 50 * 1024 * 1024) throw new Error(`Page ${index + 1} is larger than 50 MB.`);
    if (!/^page-\d{3}(?:-hu)?\.png$/.test(file.name)) throw new Error(`Unexpected page filename: ${file.name}`);
    return file.name;
  });
  if (new Set(fileNames).size !== fileNames.length) throw new Error("The publication contains duplicate page filenames.");
  const rawManifest = form.get("manifest");
  if (typeof rawManifest !== "string") throw new Error("The comic manifest is missing.");
  const manifest = validateManifest(JSON.parse(rawManifest), fileNames);

  await mkdir(pagesDir, { recursive: true });
  for (const existing of await readdir(pagesDir)) {
    if (/^page-\d{3}(?:-hu)?\.png$/.test(existing) && !fileNames.includes(existing)) await unlink(path.join(pagesDir, existing));
  }
  await Promise.all(files.map(async (file) => writeFile(path.join(pagesDir, file.name), Buffer.from(await file.arrayBuffer()))));
  await writeFile(path.join(publishedDir, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`, "utf8");

  if (skipPush) return { message: `Prepared ${files.length} pages locally.`, url: null };

  await git("add", "--", "published");
  const { stdout: staged } = await git("diff", "--cached", "--name-only", "--", "published");
  if (staged.trim()) await git("commit", "-m", `Publish ${manifest.title} (${files.length} pages)`, "--", "published");
  await git("push", remote.name, `HEAD:${branch}`);
  const url = githubPagesUrl(remote.url);
  const deployed = await waitForDeployment(url, manifest.publishedAt);
  return {
    message: deployed ? `Published ${files.length} pages.` : `Uploaded ${files.length} pages. GitHub Pages is still updating.`,
    url,
    deployed,
  };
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
  if (!skipPush) console.log("Publish target: an automatically detected GitHub remote");
});

import fs from "node:fs/promises";
import path from "node:path";

const BASE_ORIGIN = "https://norats.tokotema.xyz";
const PAGE_SLUGS = [
  "home",
  "about-us",
  "services",
  "service-details",
  "projects",
  "pricing",
  "team",
  "help-center",
  "404",
  "contact-us",
];

const outRoot = path.resolve("public");
const templateRoot = path.join(outRoot, "template-kit");
const assetsRoot = path.join(outRoot, "assets");
const failuresPath = path.join(outRoot, "template-kit", "download-failures.txt");
const allowedHosts = new Set(["norats.tokotema.xyz", "s.w.org"]);
const ignorableMissingSvgs = [
  "square-rotate.svg",
  "pentagon-shape.svg",
  "hexagon-shape.svg",
];

const downloaded = new Set();
const failures = [];

const textExt = new Set([".css", ".js", ".mjs", ".json", ".map", ".txt", ".xml", ".svg"]);

function isSkippable(raw) {
  if (!raw) return true;
  const v = raw.trim();
  return (
    v.startsWith("#") ||
    v.startsWith("mailto:") ||
    v.startsWith("tel:") ||
    v.startsWith("javascript:") ||
    v.startsWith("data:")
  );
}

function normalizeUrl(raw, base) {
  if (isSkippable(raw)) return null;
  let normalized = raw.trim().replace(/^['"]|['"]$/g, "");
  if (normalized.startsWith("//")) normalized = `https:${normalized}`;
  try {
    return new URL(normalized, base);
  } catch {
    return null;
  }
}

function collectHtmlUrls(html) {
  const found = new Set();

  const attrRe = /\b(?:src|href|poster|data-src|data-lazy-src)\s*=\s*["']([^"']+)["']/gi;
  let m;
  while ((m = attrRe.exec(html)) !== null) found.add(m[1]);

  const srcsetRe = /\bsrcset\s*=\s*["']([^"']+)["']/gi;
  while ((m = srcsetRe.exec(html)) !== null) {
    for (const part of m[1].split(",")) {
      const candidate = part.trim().split(/\s+/)[0];
      if (candidate) found.add(candidate);
    }
  }

  const cssUrlRe = /url\(([^)]+)\)/gi;
  while ((m = cssUrlRe.exec(html)) !== null) {
    found.add(m[1].trim().replace(/^['"]|['"]$/g, ""));
  }

  return found;
}

function collectCssUrls(css) {
  const found = new Set();
  const cssUrlRe = /url\(([^)]+)\)/gi;
  let m;
  while ((m = cssUrlRe.exec(css)) !== null) {
    const candidate = m[1].trim().replace(/^['"]|['"]$/g, "");
    if (candidate) found.add(candidate);
  }
  return found;
}

function shouldDownloadAsset(urlObj) {
  if (!urlObj || !/^https?:$/.test(urlObj.protocol)) return false;
  if (!allowedHosts.has(urlObj.host)) return false;

  const p = urlObj.pathname.toLowerCase();
  if (
    p.includes("/template-kit/") ||
    p.endsWith("/feed/") ||
    p.endsWith("/comments/feed/") ||
    p.includes("/wp-json/") ||
    p.endsWith("/xmlrpc.php")
  ) {
    return false;
  }

  if (
    p.includes("/wp-content/") ||
    p.includes("/wp-includes/") ||
    p.includes("/wp-admin/") ||
    /\.(css|js|mjs|png|jpe?g|gif|webp|svg|ico|woff2?|ttf|otf|eot|json|webm|mp4)$/i.test(p)
  ) {
    return true;
  }

  return false;
}

function toLocalAssetPath(urlObj) {
  let pathname = decodeURIComponent(urlObj.pathname);
  if (!pathname || pathname.endsWith("/")) pathname = `${pathname}index.html`;
  const clean = pathname.replace(/^\/+/, "");
  return path.join(assetsRoot, urlObj.host, clean);
}

function rewriteToLocal(text) {
  let out = text;

  const replacements = [
    ['href="https://norats.tokotema.xyz"', 'href="/template-kit/home/"'],
    ['href="http://norats.tokotema.xyz"', 'href="/template-kit/home/"'],
    ['href="//norats.tokotema.xyz"', 'href="/template-kit/home/"'],
    ["https:\\/\\/norats.tokotema.xyz", "\\/template-kit\\/home\\/"],
    ["https://norats.tokotema.xyz/template-kit/", "/template-kit/"],
    ["http://norats.tokotema.xyz/template-kit/", "/template-kit/"],
    ["//norats.tokotema.xyz/template-kit/", "/template-kit/"],
    ["https:\\/\\/norats.tokotema.xyz\\/template-kit\\/", "\\/template-kit\\/"],
    ["http:\\/\\/norats.tokotema.xyz\\/template-kit\\/", "\\/template-kit\\/"],
    ["\\/\\/norats.tokotema.xyz\\/template-kit\\/", "\\/template-kit\\/"],
    ["https://s.w.org/", "/assets/s.w.org/"],
    ["//s.w.org/", "/assets/s.w.org/"],
    ["https://norats.tokotema.xyz/", "/assets/norats.tokotema.xyz/"],
    ["http://norats.tokotema.xyz/", "/assets/norats.tokotema.xyz/"],
    ["//norats.tokotema.xyz/", "/assets/norats.tokotema.xyz/"],
    ["https:\\/\\/s.w.org\\/", "\\/assets\\/s.w.org\\/"],
    ["\\/\\/s.w.org\\/", "\\/assets\\/s.w.org\\/"],
    ["https:\\/\\/norats.tokotema.xyz\\/", "\\/assets\\/norats.tokotema.xyz\\/"],
    ["http:\\/\\/norats.tokotema.xyz\\/", "\\/assets\\/norats.tokotema.xyz\\/"],
    ["\\/\\/norats.tokotema.xyz\\/", "\\/assets\\/norats.tokotema.xyz\\/"],
  ];

  for (const [from, to] of replacements) out = out.split(from).join(to);
  return out;
}

async function downloadAsset(urlObj, queue) {
  const key = urlObj.href;
  if (downloaded.has(key) || !shouldDownloadAsset(urlObj)) return;
  downloaded.add(key);

  try {
    const res = await fetch(key, { redirect: "follow" });
    if (!res.ok) {
      failures.push(`${res.status} ${key}`);
      return;
    }

    const filePath = toLocalAssetPath(urlObj);
    await fs.mkdir(path.dirname(filePath), { recursive: true });

    const ext = path.extname(filePath).toLowerCase();
    const contentType = (res.headers.get("content-type") || "").toLowerCase();
    const isText =
      contentType.startsWith("text/") ||
      contentType.includes("javascript") ||
      contentType.includes("json") ||
      contentType.includes("xml") ||
      textExt.has(ext);

    if (isText) {
      const raw = await res.text();
      if (ext === ".css" || contentType.includes("text/css")) {
        for (const rawUrl of collectCssUrls(raw)) {
          const nested = normalizeUrl(rawUrl, key);
          if (nested && shouldDownloadAsset(nested)) queue.add(nested.href);
        }
      }
      const rewritten = rewriteToLocal(raw);
      await fs.writeFile(filePath, rewritten, "utf8");
    } else {
      const buffer = Buffer.from(await res.arrayBuffer());
      await fs.writeFile(filePath, buffer);
    }
  } catch (err) {
    failures.push(`${key} -> ${err.message}`);
  }
}

function pageUrl(slug) {
  return `${BASE_ORIGIN}/template-kit/${slug}/`;
}

async function fetchPageHtml(slug) {
  const url = pageUrl(slug);
  const res = await fetch(url, { redirect: "follow" });
  if (!res.ok) throw new Error(`Failed page ${slug}: ${res.status}`);
  return res.text();
}

async function main() {
  await fs.mkdir(templateRoot, { recursive: true });
  await fs.mkdir(assetsRoot, { recursive: true });

  const queue = new Set();

  for (const slug of PAGE_SLUGS) {
    const originalHtml = await fetchPageHtml(slug);
    for (const raw of collectHtmlUrls(originalHtml)) {
      const urlObj = normalizeUrl(raw, pageUrl(slug));
      if (urlObj && shouldDownloadAsset(urlObj)) queue.add(urlObj.href);
    }

    const rewrittenHtml = rewriteToLocal(originalHtml);
    const targetPath = path.join(templateRoot, slug, "index.html");
    await fs.mkdir(path.dirname(targetPath), { recursive: true });
    await fs.writeFile(targetPath, rewrittenHtml, "utf8");
  }

  while (queue.size > 0) {
    const batch = Array.from(queue).slice(0, 25);
    batch.forEach((u) => queue.delete(u));
    await Promise.all(batch.map((u) => downloadAsset(new URL(u), queue)));
  }

  for (const svgName of ignorableMissingSvgs) {
    const fallback = path.join(
      assetsRoot,
      "norats.tokotema.xyz",
      "wp-content",
      "plugins",
      "the-plus-addons-for-elementor-page-builder",
      "assets",
      "css",
      "plugins",
      "the-plus-addons-for-elementor-page-builder",
      "assets",
      "images",
      "info-box",
      svgName
    );
    await fs.mkdir(path.dirname(fallback), { recursive: true });
    await fs.writeFile(
      fallback,
      "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 100 100\"></svg>\n",
      "utf8"
    );
  }

  const filteredFailures = failures.filter(
    (line) => !ignorableMissingSvgs.some((svgName) => line.includes(svgName))
  );

  if (filteredFailures.length > 0) {
    await fs.mkdir(path.dirname(failuresPath), { recursive: true });
    await fs.writeFile(failuresPath, `${filteredFailures.join("\n")}\n`, "utf8");
  } else {
    await fs.rm(failuresPath, { force: true });
  }

  console.log(`Pages cloned: ${PAGE_SLUGS.length}`);
  console.log(`Assets downloaded: ${downloaded.size}`);
  console.log(`Failures: ${filteredFailures.length}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

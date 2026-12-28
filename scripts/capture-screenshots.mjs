/**
 * Capture real screenshots of the eight featured projects from their live URLs.
 *
 * Usage:
 *   npm run screenshots
 *   npm run screenshots -- agentguard disbux
 *
 * Requirements:
 *   - Google Chrome, Microsoft Edge, or Chromium installed locally (or set
 *     CHROME_PATH to a Chromium-based browser executable)
 *   - `npm install` for playwright-core and sharp
 *
 * What it does:
 *   - Opens each live URL at a 1440x900 viewport (16:10, matching the project cards)
 *   - Waits for network idle, fonts, images and scroll-triggered animations
 *   - Retries failed captures (up to three attempts per project) and rejects renders with missing
 *     visible images, empty content or failed same-origin assets, so a broken
 *     page is never accepted as a final screenshot (no placeholders are written)
 *   - Writes optimised PNGs to images/projects/ and updates manifest.json with
 *     the live URL, dimensions, file size, hash and capture timestamp
 */

import { chromium } from "playwright-core";
import sharp from "sharp";
import { createHash } from "node:crypto";
import fsSync from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const OUTPUT_DIR = path.join(ROOT, "images", "projects");
const MANIFEST_PATH = path.join(OUTPUT_DIR, "manifest.json");

// 1440x900 is 16:10, matching the project-card media ratio.
const VIEWPORT = { width: 1440, height: 900 };
const ASPECT_RATIO = "16:10";

const PROJECTS = [
  {
    id: "agentguard",
    name: "AgentGuard",
    url: "https://agentguard-dashboard-two.vercel.app/",
    waitMs: 3000
  },
  {
    id: "hotelpro",
    name: "HotelPro",
    url: "https://hotelpro-five.vercel.app/welcome",
    waitMs: 2200
  },
  {
    id: "stockbit-pro",
    name: "StockBit Pro",
    url: "https://stockbitpro.netlify.app/",
    waitMs: 3000
  },
  {
    id: "disbux",
    name: "Disbux",
    url: "https://disbux.com/",
    waitMs: 2200
  },
  {
    id: "ophixe",
    name: "Ophixe",
    url: "https://ophixe.com/",
    waitMs: 2200
  },
  {
    id: "athenas-beauty-hub",
    name: "Athan's Beauty Hub",
    url: "https://athansbeautyhub.vercel.app/",
    waitMs: 3500
  },
  {
    id: "crixnook-hotel",
    name: "CrixNook Hotel",
    url: "https://crixnookhotel.vercel.app/",
    waitMs: 3200
  },
  {
    id: "oneryder-inmotion",
    name: "OneRyder InMotion",
    url: "https://oneryder-inmotion.vercel.app/",
    waitMs: 3200
  }
];

function findBrowserExecutable() {
  const candidates = [
    process.env.CHROME_PATH,
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser"
  ].filter(Boolean);

  return candidates.find((candidate) => fsSync.existsSync(candidate));
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function dismissCommonOverlays(page) {
  // Cookie / consent banners only. Never touch auth or paywalls.
  const labels = [
    /^accept all$/i,
    /^accept cookies$/i,
    /^allow all$/i,
    /^i agree$/i,
    /^got it$/i,
    /^close$/i,
    /^dismiss$/i
  ];

  const candidates = page.locator("button, [role='button']");
  const count = Math.min(await candidates.count(), 40);

  for (let i = 0; i < count; i++) {
    const el = candidates.nth(i);
    try {
      if (!(await el.isVisible())) continue;
      const text = ((await el.innerText()) || "").trim();
      if (!text || text.length > 30) continue;
      if (!labels.some((rx) => rx.test(text))) continue;
      // Avoid navigation/login/account controls.
      const inHeader = await el.evaluate((node) => Boolean(node.closest("header, nav")));
      if (inHeader) continue;
      await el.click({ timeout: 1500 });
      await sleep(350);
    } catch {
      // Ignore elements that disappear or are covered.
    }
  }
}

async function primePage(page, waitMs, project) {
  await page.waitForLoadState("domcontentloaded");
  await page.waitForLoadState("load", { timeout: 30000 }).catch(() => {});
  await page.waitForLoadState("networkidle", { timeout: 25000 }).catch(() => {});

  await page
    .evaluate(() => (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()))
    .catch(() => {});

  // Give client-rendered apps a moment to paint their first view.
  await page
    .waitForFunction(() => document.body && document.body.innerText.trim().length > 20, null, {
      timeout: 15000
    })
    .catch(() => {});

  await sleep(700);
  await dismissCommonOverlays(page);

  // Scroll through the page to trigger lazy-loaded media and reveal animations.
  await page.evaluate(async () => {
    const step = Math.max(360, Math.floor(window.innerHeight * 0.8));
    const max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    for (let y = 0; y <= max; y += step) {
      window.scrollTo(0, y);
      await new Promise((resolve) => setTimeout(resolve, 260));
    }
    window.scrollTo(0, 0);
  });

  await sleep(500);

  await page
    .evaluate(async () => {
      const images = Array.from(document.images);
      await Promise.all(
        images.map((img) => {
          if (img.complete) return Promise.resolve();
          return new Promise((resolve) => {
            img.addEventListener("load", resolve, { once: true });
            img.addEventListener("error", resolve, { once: true });
            setTimeout(resolve, 8000);
          });
        })
      );
    })
    .catch(() => {});

  if (typeof project.prepare === "function") {
    await project.prepare(page);
  }

  await page.evaluate(() => window.scrollTo(0, 0));
  await sleep(waitMs);
  await page.waitForLoadState("networkidle", { timeout: 10000 }).catch(() => {});
}

async function validateRenderedPage(page, project, assetErrors) {
  const pageReport = await page.evaluate(() => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const broken = [];
    for (const img of document.images) {
      const rect = img.getBoundingClientRect();
      const style = getComputedStyle(img);
      const inViewport =
        style.display !== "none" &&
        style.visibility !== "hidden" &&
        rect.width > 1 &&
        rect.height > 1 &&
        rect.bottom > 0 &&
        rect.top < vh &&
        rect.right > 0 &&
        rect.left < vw;
      if (inViewport && (!img.complete || img.naturalWidth === 0)) {
        broken.push(img.currentSrc || img.src || "(inline image)");
      }
    }
    return {
      textLength: (document.body?.innerText || "").trim().length,
      brokenImages: broken
    };
  });

  const problems = [];
  if (assetErrors.length) {
    problems.push(`critical assets failed: ${[...new Set(assetErrors)].slice(0, 5).join("; ")}`);
  }
  if (pageReport.textLength < 50) {
    problems.push(`page rendered almost no text (${pageReport.textLength} chars)`);
  }
  if (pageReport.brokenImages.length) {
    problems.push(`visible image(s) failed to load: ${pageReport.brokenImages.join(", ")}`);
  }
  if (problems.length) {
    throw new Error(`${project.id} capture rejected — ${problems.join("; ")}`);
  }
}

async function optimizePng(pngBuffer) {
  return sharp(pngBuffer, { failOn: "none" })
    .png({ compressionLevel: 9, effort: 10, adaptiveFiltering: true })
    .toBuffer();
}

function sha256(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

async function captureProject(browser, project, requestedIds) {
  if (requestedIds.length && !requestedIds.includes(project.id)) return null;

  const outputPath = path.join(OUTPUT_DIR, `${project.id}.png`);
  const sourceOrigin = new URL(project.url).origin;
  let lastError;

  for (let attempt = 1; attempt <= 3; attempt++) {
    const context = await browser.newContext({
      viewport: VIEWPORT,
      deviceScaleFactor: 1,
      locale: "en-US",
      colorScheme: project.colorScheme || "light"
    });

    const page = await context.newPage();
    page.setDefaultTimeout(20000);

    // Track failed same-origin images, scripts, stylesheets and fonts so a
    // partial/broken render is retried instead of being accepted.
    const assetErrors = [];
    const isCriticalType = (type) =>
      ["image", "stylesheet", "script", "font"].includes(type);
    page.on("requestfailed", (request) => {
      if (!isCriticalType(request.resourceType())) return;
      try {
        if (new URL(request.url()).origin !== sourceOrigin) return;
      } catch {
        return;
      }
      assetErrors.push(
        `${request.resourceType()} ${request.url()} (${request.failure()?.errorText || "failed"})`
      );
    });
    page.on("response", (response) => {
      const type = response.request().resourceType();
      if (response.status() < 400 || !isCriticalType(type)) return;
      try {
        if (new URL(response.url()).origin !== sourceOrigin) return;
      } catch {
        return;
      }
      assetErrors.push(`${type} HTTP ${response.status()} ${response.url()}`);
    });

    try {
      console.log(`[${project.id}] attempt ${attempt}: ${project.url}`);
      const response = await page.goto(project.url, {
        waitUntil: "domcontentloaded",
        timeout: 60000
      });

      if (response && response.status() >= 400) {
        throw new Error(`HTTP ${response.status()} from ${project.url}`);
      }

      await primePage(page, project.waitMs ?? 2500, project);
      await validateRenderedPage(page, project, assetErrors);

      // Capture the above-the-fold viewport at a consistent 16:10 ratio so
      // every project card shows a crisp, comparable view of the live product.
      const png = await page.screenshot({
        type: "png",
        fullPage: false,
        animations: "allow"
      });

      const optimized = await optimizePng(png);
      const meta = await sharp(optimized).metadata();

      if (meta.width !== VIEWPORT.width || meta.height !== VIEWPORT.height) {
        throw new Error(
          `Unexpected screenshot size ${meta.width}x${meta.height}; expected ${VIEWPORT.width}x${VIEWPORT.height}`
        );
      }

      await fs.mkdir(OUTPUT_DIR, { recursive: true });
      await fs.writeFile(outputPath, optimized);

      console.log(
        `[${project.id}] saved ${path.relative(ROOT, outputPath)} (${meta.width}x${meta.height}, ${(
          optimized.length / 1024
        ).toFixed(0)} KB)`
      );

      await context.close();
      return {
        id: project.id,
        name: project.name,
        ok: true,
        file: outputPath,
        bytes: optimized.length,
        width: meta.width,
        height: meta.height,
        sha256: sha256(optimized),
        capturedAt: new Date().toISOString()
      };
    } catch (error) {
      lastError = error;
      console.warn(`[${project.id}] attempt ${attempt} failed: ${error.message}`);
      await context.close().catch(() => {});
      // Brief pause; a timed-out/failed load can leave the edge cache or
      // network connection in a bad state, so give the retry room to recover.
      if (attempt < 3) await sleep(3000);
    }
  }

  return { id: project.id, ok: false, error: lastError?.message || "Unknown error" };
}

async function updateManifest(results) {
  let existing = {};
  try {
    existing = JSON.parse(await fs.readFile(MANIFEST_PATH, "utf8"));
  } catch {
    // First run or unreadable manifest: rebuild from this run.
  }

  const previousProjects =
    existing && typeof existing.projects === "object" && existing.projects ? existing.projects : {};
  const nextProjects = {};

  // Keep entries ordered like the featured section.
  for (const project of PROJECTS) {
    const result = results.find((item) => item.id === project.id);
    if (result?.ok) {
      nextProjects[project.id] = {
        name: project.name,
        sourceUrl: project.url,
        file: `images/projects/${project.id}.png`,
        width: result.width,
        height: result.height,
        bytes: result.bytes,
        sha256: result.sha256,
        capturedAt: result.capturedAt
      };
    } else if (previousProjects[project.id]) {
      nextProjects[project.id] = previousProjects[project.id];
    }
  }

  const manifest = {
    description:
      "Real screenshots of the live featured projects. Regenerate with `npm run screenshots`.",
    viewport: VIEWPORT,
    aspectRatio: ASPECT_RATIO,
    generatedAt: new Date().toISOString(),
    projects: nextProjects
  };

  await fs.writeFile(MANIFEST_PATH, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
  console.log(`\nManifest updated: ${path.relative(ROOT, MANIFEST_PATH)}`);
}

async function main() {
  const requestedIds = process.argv.slice(2).map((arg) => arg.toLowerCase());
  const validIds = new Set(PROJECTS.map((project) => project.id));
  const unknownIds = requestedIds.filter((id) => !validIds.has(id));
  if (unknownIds.length) {
    throw new Error(
      `Unknown project id(s): ${unknownIds.join(", ")}. Valid ids: ${[...validIds].join(", ")}`
    );
  }

  const executablePath = findBrowserExecutable();
  if (!executablePath) {
    throw new Error(
      "No Chrome/Edge/Chromium executable found. Set CHROME_PATH to a Chromium-based browser."
    );
  }

  console.log(`Using browser: ${executablePath}`);
  console.log(`Viewport: ${VIEWPORT.width}x${VIEWPORT.height} (${ASPECT_RATIO})`);
  await fs.mkdir(OUTPUT_DIR, { recursive: true });

  const browser = await chromium.launch({
    executablePath,
    headless: true,
    args: [
      "--disable-blink-features=AutomationControlled",
      "--disable-dev-shm-usage",
      "--hide-scrollbars",
      "--force-color-profile=srgb"
    ]
  });

  const results = [];
  try {
    for (const project of PROJECTS) {
      const result = await captureProject(browser, project, requestedIds);
      if (result) results.push(result);
    }
  } finally {
    await browser.close();
  }

  await updateManifest(results);

  console.log("\nScreenshot summary:");
  for (const result of results) {
    if (result.ok) {
      console.log(`  OK   ${result.id} (${(result.bytes / 1024).toFixed(0)} KB)`);
    } else {
      console.log(`  FAIL ${result.id}: ${result.error}`);
    }
  }

  if (results.some((result) => !result.ok)) {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

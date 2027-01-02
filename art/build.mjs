// Writes the scenes of the website: packed numbers for the script, and still pictures for everybody else.
//   node art/build.mjs           site/scene
//   node art/build.mjs banner    assets/banner.gif, assets/banner.png and site/share.png
// Needs ffmpeg. The banner also needs playwright-core with its Chromium; PLAYWRIGHT is the path of that package.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateRawSync } from "node:zlib";
import { falls, lake } from "./paint.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const ffmpeg = (args, input) => execFileSync("ffmpeg", ["-y", "-loglevel", "error", ...args], { input });

function scene(name, { w, h, px, pal, cycles }) {
  const data = deflateRawSync(px, { level: 9 }).toString("base64");
  const code = `window.SCENE=window.SCENE||{};SCENE.${name}=${JSON.stringify({ w, h, pal, cycles, data })};\n`;
  writeFileSync(join(root, `site/scene/${name}.js`), code);
  const still = Buffer.from([...px].flatMap(i => pal[i]));
  ffmpeg(
    ["-f", "rawvideo", "-pix_fmt", "rgb24", "-s", `${w}x${h}`, "-i", "-", join(root, `site/scene/${name}.png`)],
    still,
  );
}

/** Serves the repository on this computer only, because a browser reads modules and fonts only from a server. */
async function serve() {
  const types = {
    ".html": "text/html",
    ".css": "text/css",
    ".js": "text/javascript",
    ".mjs": "text/javascript",
    ".png": "image/png",
  };
  const server = createServer((request, answer) => {
    try {
      const body = readFileSync(join(root, new URL(request.url, "http://localhost").pathname));
      answer.writeHead(200, { "content-type": types[extname(request.url)] ?? "application/octet-stream" }).end(body);
    } catch {
      answer.writeHead(404).end();
    }
  });
  await new Promise(ready => server.listen(0, "127.0.0.1", ready));
  return server;
}

async function banner() {
  const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? "playwright-core");
  const server = await serve();
  const address = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch();
  const folder = mkdtempSync(join(tmpdir(), "banner-"));
  const frames = 24;

  const page = await browser.newPage({ viewport: { width: 427, height: 147 }, deviceScaleFactor: 2 });
  await page.goto(`${address}/art/banner.html`);
  await page.evaluate(() => document.fonts.ready);
  for (let i = 0; i < frames; i++) {
    await page.evaluate(([i, frames]) => window.frame(i, frames), [i, frames]);
    await page.screenshot({ path: join(folder, `${String(i).padStart(2, "0")}.png`) });
  }
  const colors =
    "split[a][b];[a]palettegen=max_colors=256:stats_mode=full[p];[b][p]paletteuse=dither=none:diff_mode=rectangle";
  const gif = join(root, "assets/banner.gif");
  ffmpeg(["-framerate", "12", "-i", join(folder, "%02d.png"), "-vf", colors, "-loop", "0", gif]);
  // The still picture, for readers who have motion turned off: the first frame
  ffmpeg(["-i", gif, "-frames:v", "1", "-pix_fmt", "rgb24", join(root, "assets/banner.png")]);

  const share = await browser.newPage({ viewport: { width: 1200, height: 630 }, reducedMotion: "reduce" });
  await share.goto(`${address}/site/index.html`);
  await share.addStyleTag({ url: `${address}/art/share.css` });
  await share.waitForTimeout(900);
  await share.screenshot({ path: join(root, "site/share.png") });

  await browser.close();
  server.close();
  rmSync(folder, { recursive: true });
}

if (process.argv[2] === "banner") await banner();
else
  for (const [name, picture] of Object.entries({ wide: falls("wide"), tall: falls("tall"), lake: lake() }))
    scene(name, picture);

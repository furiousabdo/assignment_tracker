// Draws every STUDIÉ icon from the one logo below: `npm run icons`.
// The same shapes are in src/components/Logo.tsx, where they follow the theme.
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const temp = mkdtempSync(join(tmpdir(), "studie-icons-"));

const mark = `<g fill="none" stroke-linecap="round" stroke-linejoin="round">
    <path d="M11 20l4.5 4.5 8-9.5" stroke="#D0AC6C" stroke-width="4.8"/>
    <path d="M52.5 19.5h-15a7 7 0 0 0 0 14h8a7 7 0 0 1 0 14h-16" stroke="#F3E9D6" stroke-width="5"/>
  </g>
  <circle cx="16.5" cy="33.5" r="3.7" fill="#F3E9D6"/>
  <circle cx="16.5" cy="47.5" r="3.7" fill="#F3E9D6"/>`;

// `margin` is the empty space around the tile, `radius` its corners, and `scale`
// the size of the logo inside it.
function icon({ margin = 0, radius = 0, scale = 1 }) {
  const size = 64 + margin * 2;
  const inset = 32 - 32 * scale;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="${-margin} ${-margin} ${size} ${size}">
  <rect width="64" height="64" rx="${radius}" fill="#2B2018"/>
  <g transform="translate(${inset} ${inset}) scale(${scale})">
  ${mark}
  </g>
</svg>
`;
}

function render(name, svg, sizes) {
  const source = join(temp, `${name}.svg`);
  const out = join(temp, name);
  mkdirSync(out);
  writeFileSync(source, svg);
  const args = ["tauri", "icon", source, "--output", out, ...(sizes ?? []).flatMap((s) => ["--png", String(s)])];
  execFileSync("npx", args, { cwd: root, stdio: ["ignore", "ignore", "inherit"], shell: process.platform === "win32" });
  return (file, to) => copyFileSync(join(out, file), join(root, to));
}

try {
  // Mac icons keep Apple's empty margin. Windows and browser icons fill the space,
  // which keeps them readable in the taskbar and in tabs.
  const mac = icon({ margin: 7.8, radius: 14.5 });
  const tile = icon({ radius: 14 });
  writeFileSync(join(root, "public/favicon.svg"), tile);
  writeFileSync(join(root, "src-tauri/icons/app-icon.svg"), mac);

  const fromMac = render("mac", mac);
  for (const file of ["icon.icns", "icon.png", "32x32.png", "64x64.png", "128x128.png", "128x128@2x.png"]) fromMac(file, `src-tauri/icons/${file}`);

  const fromTile = render("tile", tile);
  for (const file of ["icon.ico", "StoreLogo.png", ...[30, 44, 71, 89, 107, 142, 150, 284, 310].map((s) => `Square${s}x${s}Logo.png`)]) fromTile(file, `src-tauri/icons/${file}`);

  const store = render("store", tile, [16, 24, 32, 44, 48, 50, 88, 100, 150, 256, 300]);
  for (const s of [16, 24, 32, 48, 256]) {
    store(`${s}x${s}.png`, `store/assets/Square44x44Logo.targetsize-${s}.png`);
    store(`${s}x${s}.png`, `store/assets/Square44x44Logo.targetsize-${s}_altform-unplated.png`);
  }
  for (const [name, s] of [["Square44x44Logo", 44], ["StoreLogo", 50], ["Square150x150Logo", 150]]) {
    store(`${s}x${s}.png`, `store/assets/${name}.scale-100.png`);
    store(`${s * 2}x${s * 2}.png`, `store/assets/${name}.scale-200.png`);
  }
  store("300x300.png", "store/screenshots/logo-300x300.png");

  // Phones cut the corners themselves. Android may cut a full circle out of the
  // maskable one, so its logo is smaller.
  const phone = render("phone", icon({ scale: 0.92 }), [180, 192, 512]);
  phone("180x180.png", "web/icons/apple-touch-icon.png");
  phone("192x192.png", "web/icons/icon-192.png");
  phone("512x512.png", "web/icons/icon-512.png");
  render("maskable", icon({ scale: 0.8 }), [512])("512x512.png", "web/icons/maskable-512.png");
} finally {
  rmSync(temp, { recursive: true, force: true });
}

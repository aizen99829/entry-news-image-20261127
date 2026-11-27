// THE WORLD — 27 November 2026: one-image summary of the day's world news.
// Pure Node 22, no dependencies, no network. Deterministic: two runs produce
// byte-identical PNG output. Writes /output/entry.png (1024x1024, < 1 MiB).
import { writeFileSync, mkdirSync } from "node:fs";
import { deflateSync } from "node:zlib";

const W = 1024;
const H = 1024;

// ---- palette: classic broadsheet ink on paper ----
const PAPER: [number, number, number] = [250, 246, 236];
const INK: [number, number, number] = [18, 18, 18];
const RULE: [number, number, number] = [90, 86, 78];
const RED: [number, number, number] = [168, 32, 26];
const BLUE: [number, number, number] = [28, 68, 128];
const TEAL: [number, number, number] = [14, 110, 104];
const GOLD: [number, number, number] = [176, 128, 28];
const SLATE: [number, number, number] = [74, 84, 96];
const LEAD_BG: [number, number, number] = [238, 232, 218];
const SKY: [number, number, number] = [214, 228, 240];
const SKY_DARK: [number, number, number] = [160, 186, 210];

// ---- pixel buffer (RGB, row major) ----
const px = new Uint8Array(W * H * 3);
for (let i = 0; i < W * H; i++) {
  px[i * 3] = PAPER[0];
  px[i * 3 + 1] = PAPER[1];
  px[i * 3 + 2] = PAPER[2];
}

function setPixel(x: number, y: number, c: [number, number, number]): void {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const o = (y * W + x) * 3;
  px[o] = c[0];
  px[o + 1] = c[1];
  px[o + 2] = c[2];
}

function fillRect(x: number, y: number, w: number, h: number, c: [number, number, number]): void {
  for (let yy = y; yy < y + h; yy++) {
    for (let xx = x; xx < x + w; xx++) setPixel(xx, yy, c);
  }
}

function fillCircle(cx: number, cy: number, r: number, c: [number, number, number]): void {
  for (let yy = cy - r; yy <= cy + r; yy++) {
    for (let xx = cx - r; xx <= cx + r; xx++) {
      const dx = xx - cx;
      const dy = yy - cy;
      if (dx * dx + dy * dy <= r * r) setPixel(xx, yy, c);
    }
  }
}

function drawLine(x0: number, y0: number, x1: number, y1: number, c: [number, number, number]): void {
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  let x = x0;
  let y = y0;
  for (let guard = 0; guard < 4096; guard++) {
    setPixel(x, y, c);
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x += sx; }
    if (e2 <= dx) { err += dx; y += sy; }
  }
}

function fillTriangle(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, c: [number, number, number]): void {
  const minX = Math.min(ax, bx, cx);
  const maxX = Math.max(ax, bx, cx);
  const minY = Math.min(ay, by, cy);
  const maxY = Math.max(ay, by, cy);
  const d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
  if (d === 0) return;
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const w0 = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / d;
      const w1 = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / d;
      const w2 = 1 - w0 - w1;
      if (w0 >= 0 && w1 >= 0 && w2 >= 0) setPixel(x, y, c);
    }
  }
}

// ---- CRC32 (PNG chunk checksums) ----
const CRC_TABLE: number[] = [];
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE.push(c >>> 0);
}
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

function encodePNG(): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const raw = Buffer.alloc(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0; // filter: none
    raw.set(px.subarray(y * W * 3, (y + 1) * W * 3), y * (1 + W * 3) + 1);
  }
  const idat = deflateSync(raw, { level: 9 });
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([sig, pngChunk("IHDR", ihdr), pngChunk("IDAT", idat), pngChunk("IEND", Buffer.alloc(0))]);
}

// ---- 5x7 bitmap font, drawn from scratch, scaled by the text routines ----
const FONT: Record<string, string[]> = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01110", "10001", "10000", "10000", "10000", "10001", "01110"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  G: ["01110", "10001", "10000", "10111", "10001", "10001", "01111"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["01110", "00100", "00100", "00100", "00100", "00100", "01110"],
  J: ["00111", "00010", "00010", "00010", "00010", "10010", "01100"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
  "3": ["11111", "00010", "00100", "00010", "00001", "10001", "01110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["00110", "01000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
};
const FONT2: Record<string, string[]> = {
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
  W: ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
  X: ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
  ".": ["00000", "00000", "00000", "00000", "00000", "01100", "01100"],
  ",": ["00000", "00000", "00000", "00000", "01100", "00100", "01000"],
  ":": ["00000", "01100", "01100", "00000", "01100", "01100", "00000"],
  ";": ["00000", "01100", "01100", "00000", "01100", "00100", "01000"],
  "!": ["00100", "00100", "00100", "00100", "00100", "00000", "00100"],
  "?": ["01110", "10001", "00001", "00110", "00100", "00000", "00100"],
  "'": ["00100", "00100", "01000", "00000", "00000", "00000", "00000"],
  '"': ["01010", "01010", "00000", "00000", "00000", "00000", "00000"],
  "-": ["00000", "00000", "00000", "01110", "00000", "00000", "00000"],
  "(": ["00010", "00100", "01000", "01000", "01000", "00100", "00010"],
  ")": ["01000", "00100", "00010", "00010", "00010", "00100", "01000"],
  "/": ["00001", "00010", "00010", "00100", "01000", "01000", "10000"],
  "%": ["11001", "11010", "00010", "00100", "01000", "01011", "10011"],
  "+": ["00000", "00100", "00100", "11111", "00100", "00100", "00000"],
  "&": ["01100", "10010", "10100", "01000", "10101", "10010", "01101"],
  "=": ["00000", "00000", "11111", "00000", "11111", "00000", "00000"],
  _: ["00000", "00000", "00000", "00000", "00000", "00000", "11111"],
  "#": ["01010", "01010", "11111", "01010", "11111", "01010", "01010"],
  "*": ["00000", "00100", "10101", "01110", "10101", "00100", "00000"],
  "@": ["01110", "10001", "10111", "10101", "10110", "10000", "01110"],
  $: ["00100", "01111", "10100", "01110", "00101", "11110", "00100"],
};

function glyph(ch: string): string[] {
  const up = ch.toUpperCase();
  if (FONT[up]) return FONT[up];
  if (FONT2[ch]) return FONT2[ch];
  if (FONT2[up]) return FONT2[up];
  return FONT2[" "] as string[];
}

function textWidth(text: string, scale: number): number {
  return text.length * 6 * scale - scale;
}

function drawText(x: number, y: number, text: string, scale: number, c: [number, number, number]): void {
  for (let i = 0; i < text.length; i++) {
    const g = glyph(text[i]);
    for (let r = 0; r < 7; r++) {
      for (let col = 0; col < 5; col++) {
        if (g[r][col] === "1") {
          fillRect(x + i * 6 * scale + col * scale, y + r * scale, scale, scale, c);
        }
      }
    }
  }
}

function drawTextCentered(cx: number, y: number, text: string, scale: number, c: [number, number, number]): void {
  drawText(cx - Math.floor(textWidth(text, scale) / 2), y, text, scale, c);
}

// Greedy word wrap into lines that fit maxWidth px at the given scale.
function wrapText(text: string, scale: number, maxWidth: number): string[] {
  const words = text.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const test = cur === "" ? w : cur + " " + w;
    if (textWidth(test, scale) <= maxWidth) {
      cur = test;
    } else {
      if (cur !== "") lines.push(cur);
      cur = w;
    }
  }
  if (cur !== "") lines.push(cur);
  return lines;
}

function drawPara(x: number, y: number, text: string, scale: number, maxWidth: number, maxLines: number, c: [number, number, number]): number {
  const lines = wrapText(text, scale, maxWidth);
  const n = Math.min(lines.length, maxLines);
  for (let i = 0; i < n; i++) {
    let line = lines[i];
    if (i === n - 1 && lines.length > maxLines && line.length > 3) {
      line = line.slice(0, line.length - 3) + "...";
    }
    drawText(x, y + i * (7 * scale + 3), line, scale, c);
  }
  return y + n * (7 * scale + 3);
}

// ---- the news: 40 verified wire stories from Friday 27 November 2026 ----
type Story = { section: string; title: string; summary: string };

const LEAD_TITLE = "DRONE STRIKE IN KUWAIT KILLS TWO ITALIAN WORKERS; IRAN DENIES ROLE";
const LEAD_SUMMARY =
  "A drone attack in Kuwait killed two Italian workers and wounded " +
  "others. Iran denied responsibility, while Italy demanded answers " +
  "and Gulf states raised security around energy sites.";

const SECTIONS: Record<string, [number, number, number]> = {
  WORLD: RED,
  AMERICAS: BLUE,
  ECONOMY: GOLD,
  DISASTERS: TEAL,
  TECH: SLATE,
};

const STORIES: Story[] = [
  { section: "WORLD", title: "HAMAS WEIGHS GAZA REPLY", summary: "Hamas weighs reply as strikes kill ten." },
  { section: "WORLD", title: "HAMAS OFFICIAL KILLED", summary: "Naeem Abu Nahal killed in Gaza City." },
  { section: "WORLD", title: "ARAMCO REFINERY ATTACKED", summary: "One dead, some units halted in Saudi Arabia." },
  { section: "WORLD", title: "TANKERS BLAST IN HORMUZ", summary: "Two tankers explode after hitting mines." },
  { section: "WORLD", title: "KIM VOWS MORE NUKES", summary: "North Korea leader inspects nuclear site." },
  { section: "WORLD", title: "ZELENSKY FAULTS US FOCUS", summary: "Kyiv: US must press Moscow harder." },
  { section: "WORLD", title: "TRUMP TO PUTIN: END WAR", summary: "US president urges end to aggression." },
  { section: "WORLD", title: "EU DEFERS UKRAINE CALL", summary: "Decision moved to December; EUR 45bn loan." },
  { section: "ECONOMY", title: "DE COS TO LEAD ECB", summary: "Spain's Pablo de Cos picked as president." },
  { section: "ECONOMY", title: "UK MIGRATION AT 1997 LOW", summary: "Net migration lowest since 1997." },
  { section: "WORLD", title: "MYANMAR DEFIES ICJ RULING", summary: "Myanmar rejects parts of genocide ruling." },
  { section: "WORLD", title: "MECCA ALLIANCE MEETS", summary: "Pakistan, Saudi, Turkiye meet in Islamabad." },
  { section: "WORLD", title: "SYNAGOGUE PLOT FOILED", summary: "Two pro-Iran suspects arrested in Germany." },
  { section: "WORLD", title: "HAFTAR MEETS ERDOGAN", summary: "Libya talks held in Ankara." },
  { section: "AMERICAS", title: "SENATE PROBES VANCE", summary: "Inquiry into Vitol Venezuela oil licence." },
  { section: "AMERICAS", title: "TRUMP'S HOLIDAY ATTACK", summary: "Thanksgiving post targets rivals, migrants." },
  { section: "AMERICAS", title: "JUDGE BLOCKS FCC ON ABC", summary: "Court halts early review of ABC licence." },
  { section: "AMERICAS", title: "BIRTHRIGHT CURBS BLOCKED", summary: "Judge halts Trump citizenship limits." },
  { section: "ECONOMY", title: "US GDP REVISED UP TO 4.3%", summary: "Q3 growth revised from 3.4%; Trump objects." },
  { section: "ECONOMY", title: "US TARIFF PLAN HITS 14", summary: "New tariffs up to 40%; EU faces 15%." },
  { section: "ECONOMY", title: "US INFLATION HITS 3.8%", summary: "Core 3.3%; December Fed hike odds 98%." },
  { section: "ECONOMY", title: "STOCKS FALL ON AI FEARS", summary: "S&P 500 -0.25%, Nasdaq 100 -0.64%." },
  { section: "DISASTERS", title: "STORM WRECKS THANKSGIVING", summary: "800,000+ lose power; 1,000+ flights axed." },
  { section: "DISASTERS", title: "BANGKOK REFINERY FIRE", summary: "Nine hurt, three critical; units shut." },
  { section: "DISASTERS", title: "TANKER CAPSIZES OFF IBIZA", summary: "Diesel tanker overturns; one dead." },
  { section: "DISASTERS", title: "EBOLA TOPS 12,000 CASES", summary: "Congo cases pass 12,000; workers flee." },
  { section: "DISASTERS", title: "NEPAL DECLARES 4,000 DEAD", summary: "Missing landslide victims declared dead." },
  { section: "DISASTERS", title: "CAIRO FIRE KILLS 31", summary: "Fuel tanker blaze on highway; driver held." },
  { section: "DISASTERS", title: "US ARMY BLASTS OLD STOCK", summary: "Lead-based explosives destroyed in Iowa." },
  { section: "DISASTERS", title: "AUSTRALIA BRACES FOR FIRE", summary: "Fire ants hit Sydney as season looms." },
  { section: "TECH", title: "SPACEX WINS 1M SATELLITES", summary: "FCC clears orbital AI data centres." },
  { section: "TECH", title: "MUSK: SHARES FOR US KIDS", summary: "Every US child to get two SpaceX shares." },
  { section: "TECH", title: "NVIDIA RATING ON WATCH", summary: "S&P eyes downgrade; Huang returns as CEO." },
  { section: "TECH", title: "HUAWEI GUILTY IN US TRIAL", summary: "Verdict in Iran business criminal case." },
  { section: "TECH", title: "CIA AND ODNI CYBER BREACH", summary: "Unclassified data hit in spy agency breach." },
  { section: "TECH", title: "FIFA CONFIRMS CYBERATTACK", summary: "Hackers accessed personal, business data." },
  { section: "TECH", title: "CLAUDE MISUSED IN ATTACKS", summary: "Anthropic: AI used in cyber, weapons work." },
  { section: "TECH", title: "MICROSOFT CODE RED", summary: "Exchange Online down 24 hours." },
  { section: "TECH", title: "SAP PLANS 10,000 CUTS", summary: "AI restructuring to cut 10,000+ jobs." },
];

// ---- lead illustration: geometric Gulf scene, drawn from primitives ----
function drawLeadArt(x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, SKY);
  fillRect(x, y + Math.floor(h * 0.62), w, h - Math.floor(h * 0.62), SKY_DARK);
  fillCircle(x + Math.floor(w * 0.78), y + Math.floor(h * 0.2), 26, GOLD);
  // skyline: refinery towers and tanks
  fillRect(x + 16, y + h - 96, 26, 96, SLATE);
  fillRect(x + 48, y + h - 70, 20, 70, INK);
  fillRect(x + 74, y + h - 110, 18, 110, SLATE);
  fillRect(x + 98, y + h - 56, 44, 56, INK);
  fillCircle(x + 120, y + h - 56, 22, SLATE);
  fillRect(x + 150, y + h - 84, 22, 84, SLATE);
  // flare stack flame
  fillTriangle(x + 78, y + h - 110, x + 88, y + h - 110, x + 83, y + h - 138, RED);
  // drone: body, arms, rotors
  const dx = x + Math.floor(w * 0.52);
  const dy = y + Math.floor(h * 0.3);
  fillRect(dx - 16, dy - 6, 32, 12, INK);
  drawLine(dx - 34, dy - 18, dx + 34, dy - 18, INK);
  drawLine(dx - 34, dy + 18, dx + 34, dy + 18, INK);
  fillCircle(dx - 34, dy - 18, 7, RED);
  fillCircle(dx + 34, dy - 18, 7, RED);
  fillCircle(dx - 34, dy + 18, 7, RED);
  fillCircle(dx + 34, dy + 18, 7, RED);
  fillCircle(dx, dy, 4, RED);
  // blast starburst under the drone
  const bx = x + Math.floor(w * 0.52);
  const by = y + h - 40;
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4;
    const tx = Math.round(bx + Math.cos(a) * 34);
    const ty = Math.round(by + Math.sin(a) * 34);
    const ux = Math.round(bx + Math.cos(a + 0.4) * 12);
    const uy = Math.round(by + Math.sin(a + 0.4) * 12);
    fillTriangle(bx, by, tx, ty, ux, uy, k % 2 === 0 ? RED : GOLD);
  }
  fillCircle(bx, by, 10, RED);
}

// ---- poster layout ----
function drawPoster(): void {
  // outer frame
  fillRect(0, 0, W, 8, INK);
  fillRect(0, H - 8, W, 8, INK);
  fillRect(0, 0, 8, H, INK);
  fillRect(W - 8, 0, 8, H, INK);

  // masthead
  drawTextCentered(512, 26, "THE WORLD", 9, INK);
  fillRect(32, 104, 960, 3, INK);
  drawTextCentered(512, 114, "FRIDAY, 27 NOVEMBER 2026  -  ONE DAY, FORTY STORIES", 2, RULE);
  fillRect(32, 142, 960, 2, RULE);

  // lead story block
  const leadY = 156;
  const leadH = 246;
  fillRect(32, leadY, 960, leadH, LEAD_BG);
  fillRect(32, leadY, 960, 4, RED);
  drawText(52, leadY + 18, "LEAD STORY  -  GULF CRISIS", 2, RED);
  drawPara(52, leadY + 48, LEAD_TITLE, 3, 560, 3, INK);
  drawPara(52, leadY + 132, LEAD_SUMMARY, 2, 560, 5, INK);
  drawLeadArt(648, leadY + 14, 324, leadH - 28);
  fillRect(32, leadY + leadH, 960, 2, INK);

  // section legend
  const legendY = leadY + leadH + 16;
  drawText(32, legendY, "SECTIONS:", 2, INK);
  const names = ["WORLD", "AMERICAS", "ECONOMY", "DISASTERS", "TECH"];
  let lx = 32 + textWidth("SECTIONS:  ", 2);
  for (const n of names) {
    fillRect(lx, legendY + 2, 12, 12, SECTIONS[n]);
    drawText(lx + 18, legendY, n, 2, INK);
    lx += 18 + textWidth(n, 2) + 22;
  }

  // grid: 3 columns x 13 rows of the 39 other stories
  const gridY = legendY + 30;
  const colW = 320;
  const rowH = 41;
  for (let i = 0; i < STORIES.length; i++) {
    const s = STORIES[i];
    const col = i % 3;
    const row = Math.floor(i / 3);
    const cx = 32 + col * colW;
    const cy = gridY + row * rowH;
    fillRect(cx, cy + 2, 5, rowH - 8, SECTIONS[s.section]);
    const tx = cx + 12;
    const tw = colW - 20;
    drawPara(tx, cy + 2, s.title, 2, tw, 1, INK);
    drawPara(tx, cy + 20, s.summary, 1, tw, 1, RULE);
    if (row < 12) fillRect(cx, cy + rowH - 2, colW - 8, 1, RULE);
  }

  // footer
  const fy = H - 34;
  fillRect(32, fy, 960, 2, INK);
  drawTextCentered(512, fy + 8, "SOURCES: REUTERS - BBC - NYT - AP  |  ALL FORTY STORIES VERIFIED FROM 27 NOV 2026 WIRE REPORTS", 1, RULE);
}

// ---- entrypoint: render and write, exit 0 fast ----
function main(): void {
  drawPoster();
  const png = encodePNG();
  mkdirSync("/output", { recursive: true });
  writeFileSync("/output/entry.png", png);
  console.log("wrote /output/entry.png " + png.length + " bytes, 1024x1024, stories=40");
}

main();

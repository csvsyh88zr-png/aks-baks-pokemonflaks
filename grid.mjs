// Normalize to a common width so row detection is independent of phone resolution.
export const width = 864;
const centers = [159, 432, 705];
const pitch = 312;
const ink = (r, g, b) =>
  r < 126 &&
  g < 159 &&
  b < 162 &&
  g - r >= 13 &&
  g - r < 70 &&
  Math.abs(b - g) < 23;
const health = (r, g, b) =>
  g > 180 && g - r > 68 && b - r > 30 && g - b > 8 && g - b < 90;

export function locateGrid({ data, height, width: w }) {
  if (w !== width) return [];
  const hits = [];
  const count = (x, y, half, test) => {
    let n = 0;
    for (let i = 4 * (y * w + x - half), end = i + 8 * half; i < end; i += 4)
      if (test(data[i], data[i + 1], data[i + 2])) n++;
    return n;
  };
  // The health bar is immediately below the name. Require both geometry and color.
  for (const x of centers) {
    let start = 0;
    for (let y = 260; y < height; y++) {
      const match =
        count(x, y, 62, health) > 92 && count(x, y, 85, health) < 137;
      if (match && !start) start = y;
      if (!match && start) {
        const mid = Math.round((start + y) / 2);
        if (
          y - start >= 3 &&
          y - start <= 14 &&
          count(x, mid - 32, 115, ink) > 7
        )
          hits.push(mid);
        start = 0;
      }
    }
  }
  if (!hits.length) return [];
  const anchor = hits.sort((a, b) => a - b)[0];
  const rows = [];
  // Include clipped rows even when the bar itself has scrolled out of view.
  for (
    let y = anchor - Math.floor((anchor - 290) / pitch) * pitch;
    y < height + 240;
    y += pitch
  ) {
    const bar = hits.find((v) => Math.abs(v - y) < 24) ?? y;
    const row = [];
    for (const [i, x] of centers.entries()) {
      const band = (top, bottom, half) => {
        let n = 0;
        for (let k = Math.max(0, top); k < Math.min(height, bottom); k++)
          if (count(x, k, half, ink) >= 6) n++;
        return n;
      };
      // Older clients draw CP slightly farther down. Locate the digit band before cropping.
      let start = 0,
        cpTop = 0;
      for (let k = bar - 263; k <= Math.min(height, bar - 194); k++) {
        const hasInk = k < height && count(x, k, 76, ink) >= 5;
        if (hasInk && !start) start = k;
        if (!hasInk && start) {
          if (k - start >= 27 && k - start <= 42) {
            cpTop = Math.round((start + k) / 2) - 24;
            break;
          }
          start = 0;
        }
      }
      const cp = !!cpTop;
      const name = band(bar - 52, bar - 13, 124) >= 13;
      const hp = bar < height && count(x, bar, 62, health) > 90;
      if (!hp && !cp && !name) continue;
      if (!hp && !cp && bar < height - 10 && !hits.includes(bar)) continue;
      let purple = 0;
      for (let k = bar - 113; k < bar - 65; k++)
        for (let j = x - 87; j < x - 46; j++) {
          const q = 4 * (k * w + j);
          if (
            data[q + 2] > 190 &&
            data[q + 2] - data[q + 1] > 48 &&
            data[q] - data[q + 1] > 15
          )
            purple++;
        }
      row.push({
        x,
        bar,
        col: i + 1,
        cpTop,
        cpVisible: cp,
        nameVisible: name,
        shadow: purple > 110,
      });
    }
    if (row.length) rows.push(row);
  }
  return rows.flatMap((row, i) => row.map((c) => ({ ...c, row: i + 1 })));
}

const normalize = (s) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[^a-z0-9]/g, "");
export function identify(raw, dex) {
  const name = normalize(raw);
  if (!name) return;
  const exact = dex.get(name);
  if (exact) return exact;
  // A single insertion, deletion or substitution is accepted only for a unique long match.
  if (name.length < 6) return;
  let match;
  for (const [key, id] of dex) {
    if (!id || Math.abs(key.length - name.length) > 1) continue;
    let i = 0;
    while (i < name.length && name[i] === key[i]) i++;
    if (
      name.slice(i + Number(name.length >= key.length)) ===
      key.slice(i + Number(key.length >= name.length))
    ) {
      if (match) return;
      match = id;
    }
  }
  return match;
}
export function dictionary(p) {
  const dex = new Map();
  for (const [id, v] of Object.entries(p)) {
    const key = normalize(v.name);
    dex.set(key, dex.has(key) ? null : id);
  }
  return dex;
}

// Pack all labels into two clean strips. Geometry, not OCR result order, assigns lines to cells.
async function strip(worker, ctx, cells, cp) {
  const strip = document.createElement("canvas");
  const stride = 78;
  strip.width = 300;
  strip.height = stride * cells.length;
  const target = strip.getContext("2d");
  target.fillStyle = "white";
  target.fillRect(0, 0, strip.width, strip.height);
  cells.forEach(({ x, bar, cpTop, cpVisible, nameVisible }, i) => {
    if (!(cp ? cpVisible : nameVisible)) return;
    const crop = ctx.getImageData(x - 129, cp ? cpTop : bar - 56, 258, 48);
    for (let j = 0; j < crop.data.length; j += 4) {
      const black = ink(crop.data[j], crop.data[j + 1], crop.data[j + 2]);
      crop.data.fill(black ? 0 : 255, j, j + 3);
      crop.data[j + 3] = 255;
    }
    target.putImageData(crop, 21, i * stride + 15);
  });
  await worker.setParameters({
    tessedit_pageseg_mode: "6",
    tessedit_char_whitelist: cp ? "0123456789" : "",
  });
  const {
    data: { blocks },
  } = await worker.recognize(strip, {}, { blocks: true, text: false });
  const result = cells.map(() => []);
  for (const block of blocks || [])
    for (const para of block.paragraphs)
      for (const line of para.lines)
        for (const word of line.words) {
          const { y0, y1 } = word.bbox;
          const i = Math.floor((y0 + y1) / 2 / stride);
          if (y1 - y0 >= 12) result[i]?.push(word.text);
        }
  return result.map((words) => words.join(cp ? "" : " ").trim());
}
export async function scanGrid(worker, ctx, cells, p, dex) {
  const names = await strip(worker, ctx, cells, false);
  const cps = await strip(worker, ctx, cells, true);
  return cells.map(
    ({ row, col, x, bar, shadow, cpVisible, nameVisible }, i) => {
      const raw = nameVisible ? names[i] : "";
      let id = identify(raw, dex);
      if (id && shadow && p[id + "_shadow"]) id += "_shadow";
      const cp = cpVisible && /^[1-9]\d{1,3}$/.test(cps[i]) ? +cps[i] : "";
      const thumb = document.createElement("canvas");
      thumb.width = 132;
      thumb.height = 140;
      thumb
        .getContext("2d")
        .drawImage(ctx.canvas, x - 132, bar - 266, 264, 280, 0, 0, 132, 140);
      return {
        row,
        col,
        id,
        raw,
        cp,
        iv: ["", "", ""],
        thumb: thumb.toDataURL("image/jpeg", 0.85),
      };
    },
  );
}
export function duplicateFlags(items, box) {
  const key = (x) => (x.id && x.cp ? x.id + ":" + x.cp : null);
  const existing = new Set(box.map(key));
  const seen = new Map();
  for (const x of items)
    if (x.selected) seen.set(key(x), (seen.get(key(x)) || 0) + 1);
  return items.map((x) =>
    !key(x)
      ? ""
      : existing.has(key(x))
        ? "Finnes med samme art og CP i samlingen"
        : seen.get(key(x)) > 1
          ? "Samme art og CP i opplastingen"
          : "",
  );
}

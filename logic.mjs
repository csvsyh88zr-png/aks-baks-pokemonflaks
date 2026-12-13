export function analyze(d) {
  const { pokemon: p, chart, leagues, moves } = d;
  const index = {};
  function defense(id, t) {
    return p[id].types.reduce((n, v) => n + chart[t][v], 0);
  }
  for (const [cap, rows] of Object.entries(leagues)) {
    index[cap] = {};
    for (const r of rows) {
      index[cap][r.id] = r;
      const [f, ...charged] = r.moves.map((m) => moves[m]);
      r.seconds = Math.min(
        ...charged.map(
          (m) => (Math.ceil(m.energy / f.energyGain) * f.cooldown) / 1000,
        ),
      );
      r.weak = Object.keys(chart).filter((t) => defense(r.id, t) > 0);
      r.resist = Object.keys(chart).filter((t) => defense(r.id, t) < 0);
    }
  }
  function best({ id, cp = 0 }) {
    return Object.keys(index)
      .filter((c) => cp <= +c && index[c][id])
      .sort((a, b) => index[a][id].rank - index[b][id].rank)[0];
  }
  function team(box, cap, calc) {
    // Retain forms until scoring. The species clause applies only after a pick.
    const forms = new Map();
    for (const item of box) {
      const r = index[cap][item.id];
      if (item.cp > cap || !r) continue;
      const option = calc
        ?.analyze(item)
        ?.options.find((z) => z.id === item.id && z.cap === +cap);
      // Use the weakest compatible IV rank to avoid rewarding an unverified best case.
      const merit =
        r.score +
        (6 * item.cp) / (+cap === 10000 ? 5000 : +cap) -
        r.seconds * 0.25 +
        (option ? 4 * (1 - option.rank[1] / 4096) : 0);
      if (!forms.has(item.id) || forms.get(item.id).merit < merit)
        forms.set(item.id, { ...r, item, merit, dex: p[item.id].dex });
    }
    const pool = [...forms.values()].sort((a, b) => b.merit - a.merit);
    const shortlist = pool.slice(0, 30);
    // Keep one candidate per species even when the shortlist is dominated by forms.
    const distinct = [...new Map(pool.map((x) => [x.dex, x.dex])).keys()];
    for (const dex of distinct.slice(0, 3))
      if (!shortlist.some((r) => r.dex === dex))
        shortlist.push(pool.find((r) => r.dex === dex));
    const pair = shortlist.map((a) =>
      shortlist.map((b) =>
        a.dex === b.dex
          ? -Infinity
          : -6 * a.weak.filter((t) => b.weak.includes(t)).length +
            a.weak.filter((t) => b.resist.includes(t)).length +
            b.weak.filter((t) => a.resist.includes(t)).length,
      ),
    );
    let high = -Infinity,
      chosen = [];
    for (let i = 0; i < shortlist.length; i++)
      for (let j = i + 1; j < shortlist.length; j++)
        for (let k = j + 1; k < shortlist.length; k++) {
          const score =
            shortlist[i].merit +
            shortlist[j].merit +
            shortlist[k].merit +
            pair[i][j] +
            pair[j][k] +
            pair[i][k];
          if (score > high) {
            high = score;
            chosen = [shortlist[i], shortlist[j], shortlist[k]];
          }
        }
    if (!chosen.length)
      return distinct.map((dex) => pool.find((r) => r.dex === dex));
    if (chosen.length < 3) return chosen;
    chosen.sort((a, b) => a.seconds - b.seconds);
    if (chosen[1].bulk > chosen[2].bulk) chosen.push(chosen.splice(1, 1)[0]);
    return chosen;
  }
  return { best, index, team };
}
export function readText(text, p) {
  const cp = Number(text.match(/\bcp\s*[:.]?\s*(\d{1,4})\b/i)?.[1]) || "";
  const lines = text
    .toLowerCase()
    .split("\n")
    .map((s) => s.replace(/[^a-z0-9]/g, ""));
  const id = Object.keys(p).find((id) =>
    lines.includes(p[id].name.toLowerCase().replace(/[^a-z0-9]/g, "")),
  );
  const iv = ["attack|angrep", "defense|defence|forsvar", "hp|stamina"].map(
    (key) => {
      const n = text.match(
        new RegExp("^ *(?:" + key + ") *[:.]? *(1[0-5]|[0-9]) *$", "im"),
      );
      return n ? Number(n[1]) : "";
    },
  );
  return { cp, id, iv };
}
// Detect three equal-width, aligned appraisal bars in the lower left of a 600px wide image.
export function bars({ data, width: w, height: h }) {
  const rows = [];
  for (let y = Math.floor(h * 0.47); y < h * 0.95; y++) {
    let start = -1,
      last = -1,
      fill = -1;
    for (let x = 12; x < w * 0.66; x++) {
      const i = (y * w + x) * 4,
        r = data[i],
        g = data[i + 1],
        b = data[i + 2];
      const color = r > 207 && g > 65 && g < 208 && r - b > 75 && r - g > 32;
      const grey =
        b >= 188 && b < 245 && Math.max(r, g, b) - Math.min(r, g, b) < 22;
      if (color || grey) {
        if (start < 0) start = x;
        last = x;
        if (color) fill = x;
      }
      if (x - last > 5 && start >= 0) {
        if (last - start > 135 && last - start < 300 && start < 100)
          rows.push({
            start,
            y,
            len: last - start,
            iv: Math.round((15 * Math.max(0, fill - start)) / (last - start)),
          });
        start = fill = -1;
      }
    }
  }
  const bands = [];
  for (const row of rows) {
    const b = bands.at(-1);
    if (b && row.y - b.at(-1).y <= 1) b.push(row);
    else bands.push([row]);
  }
  const slim = bands
    .filter((b) => b.length >= 4 && b.length <= 24)
    .map((b) => b[Math.floor(b.length / 2)]);
  for (let i = 2; i < slim.length; i++) {
    const [a, b, c] = slim.slice(i - 2, i + 1);
    if (
      b.y - a.y > 25 &&
      b.y - a.y < 95 &&
      Math.abs(2 * b.y - a.y - c.y) < 6 &&
      [b, c].every(
        (r) => Math.abs(r.start - a.start) < 6 && Math.abs(r.len - a.len) < 9,
      )
    )
      return [a.iv, b.iv, c.iv];
  }
}

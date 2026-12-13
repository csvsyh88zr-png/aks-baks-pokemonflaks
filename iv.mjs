// Index 0 is level 1. Each subsequent step is half a level.
export const level = (i) => 1 + i / 2;
export function cpAt(s, [a, d, h], m) {
  return Math.max(
    10,
    Math.floor(
      ((s.atk + a) * Math.sqrt(s.def + d) * Math.sqrt(s.hp + h) * m * m) / 10,
    ),
  );
}
export const hpAt = (s, h, m) => Math.max(10, Math.floor((s.hp + h) * m));
const spread = (rows, fn) => {
  let min = Infinity,
    max = -Infinity;
  for (const r of rows) {
    const v = fn(r);
    min = Math.min(min, v);
    max = Math.max(max, v);
  }
  return [min, max];
};
const all = Array.from({ length: 4096 }, (_, i) => [
  i >> 8,
  (i >> 4) & 15,
  i & 15,
]);
const code = ([a, d, h]) => 256 * a + 16 * d + h;
export function calculator({ pokemon, multipliers: m, upgrade }, index) {
  const tables = new Map(),
    memo = new Map(),
    costs = new Map();
  const last = m.length - 1;
  function price(id, discount = "") {
    const key = id + ":" + discount;
    if (costs.has(key)) return costs.get(key);
    const u = pokemon[id].upgrade || upgrade;
    const shadow = id.endsWith("_shadow");
    const dustFactor = shadow
      ? u.shadowStardustMultiplier
      : discount === "purified"
        ? u.purifiedStardustMultiplier
        : 1;
    const candyFactor = shadow
      ? u.shadowCandyMultiplier
      : discount === "purified"
        ? u.purifiedCandyMultiplier
        : 1;
    const totals = [[0, 0, 0]],
      next = [];
    for (let i = 0; i < last; i++) {
      const l = Math.floor(level(i));
      const dust = Math.round(
        u.stardustCost[l - 1] * dustFactor * (discount === "lucky" ? 0.5 : 1),
      );
      const candy = (n) => Math.max(1, Math.floor(n * candyFactor));
      const xl = l >= u.xlCandyMinPokemonLevel;
      const step = [
        dust,
        xl ? 0 : candy(u.candyCost[l - 1]),
        xl ? candy(u.xlCandyCost[l - u.xlCandyMinPokemonLevel]) : 0,
      ];
      next.push(dust);
      totals.push(step.map((v, j) => v + totals[i][j]));
    }
    costs.set(key, { totals, next });
    return costs.get(key);
  }
  function enumerate(x) {
    const s = pokemon[x.id]?.stats;
    if (!s || !x.cp) return [];
    const { next } = price(x.id, x.discount);
    const results = [];
    const ivs = x.iv?.some((n) => n !== "")
      ? all.filter((v) => v.every((n, i) => x.iv[i] === "" || x.iv[i] === n))
      : all;
    for (let i = 0; i <= last; i++) {
      if (cpAt(s, all[0], m[i]) > x.cp) break;
      if (cpAt(s, all[4095], m[i]) < x.cp || (x.dust && next[i] !== x.dust))
        continue;
      for (const iv of ivs) {
        if (x.hp && hpAt(s, iv[2], m[i]) !== x.hp) continue;
        if (cpAt(s, iv, m[i]) === x.cp) results.push({ iv, i });
      }
    }
    return results;
  }
  function table(id, cap) {
    const key = id + ":" + cap;
    if (tables.has(key)) return tables.get(key);
    const s = pokemon[id].stats,
      targets = new Uint8Array(4096),
      ranks = new Uint16Array(4096);
    const products = all.map((iv, k) => {
      let lo = 0,
        hi = last;
      while (lo < hi) {
        const mid = Math.ceil((lo + hi) / 2);
        if (cpAt(s, iv, m[mid]) <= cap) lo = mid;
        else hi = mid - 1;
      }
      targets[k] = lo;
      return (
        (s.atk + iv[0]) * (s.def + iv[1]) * m[lo] ** 2 * hpAt(s, iv[2], m[lo])
      );
    });
    const order = Array.from(products.keys()).sort(
      (a, b) => products[b] - products[a],
    );
    order.forEach(
      (k, j) =>
        (ranks[k] =
          j && products[k] === products[order[j - 1]]
            ? ranks[order[j - 1]]
            : j + 1),
    );
    if (tables.size >= 300) tables.delete(tables.keys().next().value);
    const t = { targets, ranks };
    tables.set(key, t);
    return t;
  }
  function analyze(x) {
    const key = [x.id, x.cp, x.iv, x.hp, x.dust, x.discount].join("|");
    if (memo.has(key)) return memo.get(key);
    const rows = enumerate(x);
    if (!rows.length) return null;
    const count = new Set(rows.map((r) => code(r.iv))).size;
    const result = {
      count,
      exact: count === 1 ? rows[0].iv : null,
      percent: spread(rows, (r) =>
        Math.round((100 * (r.iv[0] + r.iv[1] + r.iv[2])) / 45),
      ),
      levels: spread(rows, (r) => level(r.i)),
      options: [],
    };
    const seen = new Set();
    function visit(id, evoCandy) {
      if (!pokemon[id]?.stats || seen.has(id)) return;
      seen.add(id);
      const s = pokemon[id].stats;
      const after = spread(rows, (r) => cpAt(s, r.iv, m[r.i]));
      const { totals } = price(id, x.discount);
      for (const c of Object.keys(index)) {
        const cap = +c;
        if (after[0] > cap) continue;
        const { targets, ranks } = table(id, cap);
        const valid = rows.filter((r) => targets[code(r.iv)] >= r.i);
        if (!valid.length) continue;
        const target = (r) => targets[code(r.iv)];
        const rank = spread(valid, (r) => ranks[code(r.iv)]);
        const species = index[c][id];
        const certain = valid.length === rows.length;
        const green = certain && species?.rank <= 100 && rank[1] <= 200;
        const score =
          (species?.score ?? 0) - rank[1] / 400 - (certain ? 0 : 12);
        result.options.push({
          id,
          cap,
          evoCandy,
          after,
          certain,
          rank,
          green,
          score,
          species,
          cp: spread(valid, (r) => cpAt(s, r.iv, m[target(r)])),
          level: spread(valid, (r) => level(target(r))),
          cost: [0, 1, 2].map((j) =>
            spread(valid, (r) => totals[target(r)][j] - totals[r.i][j]),
          ),
        });
      }
      for (const next of pokemon[id].evo) {
        const candy = pokemon[id].cost?.[next];
        visit(next, candy && evoCandy != null ? evoCandy + candy : null);
      }
    }
    visit(x.id, 0);
    result.options.sort(
      (a, b) =>
        Number(b.green) - Number(a.green) ||
        b.score - a.score ||
        a.rank[0] - b.rank[0],
    );
    if (memo.size >= 2000) memo.delete(memo.keys().next().value);
    memo.set(key, result);
    return result;
  }
  return { enumerate, table, price, analyze };
}
export function readExtras(text) {
  const hp =
    text.match(/(?:HP\s*)?\d{1,3}\s*\/\s*(\d{2,3})\s*HP\b/i) ||
    text.match(/\bHP\s*\d{1,3}\s*\/\s*(\d{2,3})/i);
  const dust = text.match(
    /(?:power\s*up|oppgrader)[^\d\n]{0,8}(\d{1,2}(?:[., ]?\d{3})|\d{3})\b/i,
  );
  return {
    hp: hp ? +hp[1] : null,
    dust: dust ? +dust[1].replace(/\D/g, "") : null,
  };
}

// Appraisal fallback when white CP text blends into the image background.
export function cpFromAppraisal(x, data) {
  const stats = data.pokemon[x.id]?.stats;
  if (!stats || !x.hp || x.iv.some((v) => v === "")) return;
  const choices = new Set(
    data.multipliers
      .filter((m) => hpAt(stats, x.iv[2], m) === x.hp)
      .map((m) => cpAt(stats, x.iv, m)),
  );
  if (choices.size === 1) return [...choices][0];
}

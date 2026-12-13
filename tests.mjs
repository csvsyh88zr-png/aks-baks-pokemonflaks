import test from "node:test";
import assert from "node:assert/strict";
import data from "./public/data.json" with { type: "json" };
import { analyze, readText, bars } from "./logic.mjs";
const { index, best, team } = analyze(data);
test("Rangeringer og energibruk", () => {
  for (const rows of Object.values(data.leagues)) {
    assert.ok(rows.length > 100);
    for (const r of rows) {
      assert.ok(
        r.bulk > 0 && r.seconds > 0 && Number.isFinite(r.seconds),
        r.id,
      );
      assert.ok(r.moves.every((k) => data.moves[k]));
    }
  }
});
test("Liga og typer", () => {
  assert.equal(best({ id: "dragonite", cp: 3000 }), "10000");
  assert.ok(index[1500].charizard.weak.includes("rock"));
  assert.ok(index[1500].charizard.resist.includes("ground"));
  assert.ok(data.pokemon.charizard.elite.includes("BLAST_BURN"));
});
test("Laget følger CP-grense og artsklausul", () => {
  const box = data.leagues[1500]
    .slice(0, 6)
    .map(({ id }, i) => ({ id, cp: i ? 1500 : 1501 }));
  const picks = team([...box, ...box], 1500);
  assert.equal(new Set(picks.map((x) => x.dex)).size, 3);
  assert.ok(picks.every((x) => x.item.cp <= 1500));
  assert.equal(team([], 1500).length, 0);
});
test("Ukjent IV forblir tom", () => {
  assert.deepEqual(
    readText("CP 812\nPikachu\nAttack 0\nDefense 14", data.pokemon),
    { id: "pikachu", cp: 812, iv: [0, 14, ""] },
  );
});
test("Tre vurderingsstolper", () => {
  const im = { width: 600, height: 1100, data: new Uint8Array(600 * 1100 * 4) };
  assert.equal(bars(im), undefined);
  for (const [i, n] of [0, 12, 15].entries())
    for (let y = 700 + i * 50; y < 710 + i * 50; y++)
      for (let x = 0; x < 210; x++)
        im.data.set(
          x < n * 14 ? [255, 145, 56] : [223, 225, 227],
          4 * (y * 600 + x + 33),
        );
  assert.deepEqual(bars(im), [0, 12, 15]);
});
test("Helsepoeng forveksles ikke med IV", () => {
  assert.deepEqual(readText("HP 12/12", data.pokemon).iv, ["", "", ""]);
});
import { dictionary, identify, duplicateFlags, locateGrid } from "./grid.mjs";
test("Art krever entydig treff, ukjente kallenavn må bekreftes", () => {
  const dex = dictionary(data.pokemon);
  assert.equal(identify("ShuckIe", dex), "shuckle");
  assert.equal(identify("#Trade", dex), undefined);
  assert.equal(identify("Pikachu", dex), "pikachu");
  assert.equal(
    identify(
      "AAAAAA",
      new Map([
        ["aaaaab", "x"],
        ["aaaaac", "y"],
      ]),
    ),
    undefined,
  );
});
test("Like funn merkes uten å endre data eller slå sammen individer", () => {
  const item = { id: "pikachu", cp: 450, selected: true };
  const items = [
    item,
    { ...item },
    { ...item, cp: 451 },
    { ...item, id: "raichu" },
  ];
  const before = structuredClone(items);
  assert.deepEqual(duplicateFlags(items, []).map(Boolean), [
    true,
    true,
    false,
    false,
  ]);
  assert.deepEqual(items, before);
  items[0].selected = false;
  assert.equal(duplicateFlags(items, [])[1], "");
  assert.match(duplicateFlags(items, [item])[1], /samlingen/);
});
test("Ingen ruter i blankt bilde", () => {
  assert.deepEqual(
    locateGrid({
      width: 864,
      height: 1200,
      data: new Uint8ClampedArray(864 * 1200 * 4),
    }),
    [],
  );
});
test("Valgte lag bruker bare én form per art og følger ligagrensene", () => {
  const box = [
    "charizard",
    "charizard_shadow",
    "venusaur",
    "blastoise",
    "dragonite",
    "melmetal",
  ].flatMap((id) => [1498, 2498, 3000].map((cp) => ({ id, cp })));
  for (const cap of [1500, 2500, 10000]) {
    const picked = team(box, cap);
    assert.equal(new Set(picked.map((r) => r.dex)).size, 3);
    assert.ok(picked.every((r) => r.item.cp <= cap));
  }
});
import { calculator, cpAt, hpAt, cpFromAppraisal, readExtras } from "./iv.mjs";
const model = calculator(data, index);
const cases = [
  ["eevee", 715, 104, [14, 12, 13]],
  ["jigglypuff", 513, 179, [11, 15, 13]],
  ["mew", 1354, 122, [10, 14, 11]],
  ["mewtwo", 2931, 150, [13, 13, 12]],
];
test("Fire Appraise-bilder gir konsistente CP-, HP- og IV-tall", () => {
  for (const [id, cp, hp, iv] of cases) {
    const x = { id, cp, hp, iv };
    assert.equal(cpFromAppraisal(x, data), cp);
    assert.deepEqual(model.analyze(x).exact, iv);
    assert.equal(model.enumerate(x).length, 1);
    assert.ok(
      model.enumerate({ id, cp }).length >
        model.enumerate({ id, cp, hp }).length,
    );
  }
});
test("Uavhengig uttømmende sammenligning av alle 4096 IV-er på 99 halvnivåer", () => {
  for (const [id, cp] of [
    ["eevee", 715],
    ["shuckle_shadow", 58],
    ["magikarp", 10],
    ["azumarill", 1499],
    ["dragonite", 4287],
  ]) {
    const { atk, def, hp } = data.pokemon[id].stats;
    const expected = [];
    for (const [i, m] of data.multipliers.entries())
      for (let a = 0; a <= 15; a++)
        for (let d = 0; d <= 15; d++)
          for (let h = 0; h <= 15; h++) {
            const value = Math.max(
              10,
              Math.floor(
                ((atk + a) * Math.sqrt((def + d) * (hp + h)) * m ** 2) / 10,
              ),
            );
            if (value === cp) expected.push({ i, iv: [a, d, h] });
          }
    assert.ok(expected.length);
    assert.deepEqual(model.enumerate({ id, cp }), expected);
    assert.equal(
      model.analyze({ id, cp }).count,
      new Set(expected.map((x) => x.iv.join())).size,
    );
  }
});
test("Kjente førsteplasser og CP-grenser ved maksnivå 50", () => {
  for (const [id, cap, iv, cp, l] of [
    ["azumarill", 1500, [0, 15, 15], 1499, 45.5],
    ["swampert", 2500, [0, 14, 13], 2499, 33.5],
    ["dragonite", 10000, [15, 15, 15], 4287, 50],
  ]) {
    const t = model.table(id, cap),
      k = iv[0] * 256 + iv[1] * 16 + iv[2];
    assert.equal(t.ranks[k], 1);
    assert.equal(1 + t.targets[k] / 2, l);
    assert.equal(
      cpAt(data.pokemon[id].stats, iv, data.multipliers[t.targets[k]]),
      cp,
    );
    for (let j = 0; j < 4096; j++) {
      const values = [j >> 8, (j >> 4) & 15, j & 15],
        i = t.targets[j];
      assert.ok(
        cpAt(data.pokemon[id].stats, values, data.multipliers[i]) <= cap,
      );
      if (i < 98)
        assert.ok(
          cpAt(data.pokemon[id].stats, values, data.multipliers[i + 1]) > cap,
        );
    }
  }
});
test("Pris for neste steg, rabatter og XL fra nivå 40", () => {
  const normal = model.price("eevee");
  assert.deepEqual(normal.totals[98], [520000, 304, 296]);
  assert.equal(normal.totals[78][2], 0);
  assert.equal(normal.totals[79][2], 10);
  assert.equal(model.price("bulbasaur_shadow").next[0], 240);
  assert.equal(model.price("eevee", "lucky").next[0], 100);
  assert.equal(model.price("eevee", "purified").next[0], 180);
  const rows = model.enumerate({ id: "eevee", cp: 715 });
  const dust = normal.next[rows[0].i];
  const filtered = model.enumerate({ id: "eevee", cp: 715, dust });
  assert.deepEqual(
    filtered,
    rows.filter((x) => normal.next[x.i] === dust),
  );
  assert.ok(filtered.length < rows.length);
});
test("Ukjent, delvis, entydig og umulig IV", () => {
  const x = { id: "eevee", cp: 715, iv: ["", "", ""] };
  const a = model.analyze(x);
  assert.equal(a.exact, null);
  assert.deepEqual(a.percent, [4, 93]);
  assert.ok(
    model.enumerate({ ...x, iv: [0, "", ""] }).every((r) => r.iv[0] === 0),
  );
  assert.equal(model.analyze({ ...x, hp: 999 }), null);
  assert.equal(model.analyze({ ...x, cp: 9999 }), null);
  assert.deepEqual(
    model.analyze({ id: "dragonite", cp: 4287 }).exact,
    [15, 15, 15],
  );
  assert.equal(hpAt({ hp: 10 }, 0, 0.094), 10);
});
test("Utvikling beholder nivå og IV, samler Candy og utelukker for høy CP", () => {
  const x = { id: "bulbasaur", iv: [15, 15, 15] };
  x.cp = cpAt(data.pokemon.bulbasaur.stats, x.iv, data.multipliers[38]);
  const a = model.analyze(x);
  const v = a.options.find((z) => z.id === "venusaur" && z.cap === 10000);
  assert.equal(v.evoCandy, 125);
  assert.equal(
    v.after[0],
    cpAt(data.pokemon.venusaur.stats, x.iv, data.multipliers[38]),
  );
  assert.ok(!a.options.some((z) => z.id === "venusaur" && z.cap === 1500));
  assert.equal(v.cost[2][0], 296);
});
test("Skann maks HP og prisen for ett steg uten å lese saldo som pris", () => {
  assert.deepEqual(readExtras("HP 34/105\nSTARDUST 45,000\nPOWER UP 2,500 2"), {
    hp: 105,
    dust: 2500,
  });
  assert.deepEqual(readExtras("10/85 HP\nSTARDUST 123456"), {
    hp: 85,
    dust: null,
  });
});

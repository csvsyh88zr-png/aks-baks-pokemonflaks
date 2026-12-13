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

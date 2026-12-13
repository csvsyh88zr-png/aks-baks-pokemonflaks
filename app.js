import {
  get,
  set as putItem,
  del as removeItem,
  values as allItems,
} from "idb-keyval";
import { createWorker } from "tesseract.js";
import { analyze, bars, readText } from "./logic.mjs";
const $ = (s) => document.querySelector(s),
  main = $("main"),
  modal = $("dialog"),
  file = $("#file");
const icon = (i) => ICONS[i] || "",
  esc = (v) =>
    String(v ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll('"', "&quot;");
const names = { 1500: "Great", 2500: "Ultra", 10000: "Master" },
  league = (c) => (names[c] ? names[c] + " League" : "Urangert");
const pages = ["Hjem", "PvP", "Lagbygger", "Samling", "Nyheter"],
  symbols = ["house", "swords", "users", "layers", "calendar-days"];
const types = {
  normal: "Normal",
  fighting: "Kamp",
  flying: "Flyvende",
  poison: "Gift",
  ground: "Jord",
  rock: "Stein",
  bug: "Insekt",
  ghost: "Spøkelse",
  steel: "Stål",
  fire: "Ild",
  water: "Vann",
  grass: "Gress",
  electric: "Elektrisk",
  psychic: "Psykisk",
  ice: "Is",
  dragon: "Drage",
  dark: "Mørke",
  fairy: "Fe",
};
let page = 0,
  cap = "1500",
  box = [],
  data,
  p,
  index,
  best,
  team,
  logo,
  install,
  sort = "Rangering",
  order = "CP",
  fav = false,
  filter = "",
  timer;
const btn = (act, label, i = "", cls = "", title = "") =>
  `<button class="${cls}" data-do="${act}" ${title ? 'aria-label="' + title + '" title="' + title + '"' : ""}>${icon(i)}${label}</button>`;
function toast(msg) {
  const status = $("[role=status]");
  (modal.open ? modal : document.body).append(status);
  clearTimeout(timer);
  $("[role=status]").textContent = msg;
  timer = setTimeout(() => ($("[role=status]").textContent = ""), 4500);
}
function show(html) {
  document.body.append($("[role=status]"));
  modal.innerHTML = btn("close", "", "x", "close", "Lukk") + html;
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
}
const title = (i, t) => `<h2>${icon(i)}${t}</h2>`;
const tabs = () =>
  '<div class="tabs">' +
  Object.keys(names)
    .map((c) => btn("cap:" + c, names[c], "", c === cap ? "active" : ""))
    .join("") +
  "</div>";
const select = (id, list, v) =>
  `<select id="${id}" aria-label="Sorter etter">${list.map((x) => `<option ${v === x ? "selected" : ""}>${x}</option>`).join("")}</select>`;
const portrait = (id) =>
  `<span class="sprite"><img alt="" loading="lazy" src="https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${p[id].dex}.png"></span>`;
const tags = (ts) =>
  ts.map((t) => `<small class="${t}">${types[t]}</small>`).join(" ");
const iv = (x) =>
  x.iv.every((n) => n !== "")
    ? Math.round((x.iv.reduce((a, b) => a + b, 0) * 100) / 45)
    : null;
const rank = (x) => index[best(x)]?.[x.id]?.rank ?? Infinity;
const row = (r) =>
  btn(
    "detail:" + r.id,
    `<b class="rank">#${r.rank}</b>${portrait(r.id)}<span class="grow"><strong>${esc(p[r.id].name)}</strong>${tags(p[r.id].types)}</span><b class="score">${page === 1 && sort === "Ladetid" ? r.seconds + " s" : page === 1 && sort === "Tåleevne" ? r.bulk : r.score.toFixed(1).replace(".", ",")}</b>${icon("chevron-right")}`,
    "",
    "row",
  );
function details(r) {
  if (!r) return "<p>Ingen rangering i denne ligaen.</p>";
  const list = (ids) =>
    ids.map((k) => esc(p[k]?.name || k)).join(", ") || "Ingen data";
  return `<p>#${r.rank} · ${r.score} poeng · Tåleevne ${r.bulk}</p><h3>Anbefalte angrep</h3>${r.moves
    .map((key, i) => {
      const m = data.moves[key],
        f = data.moves[r.moves[0]];
      return `<div class="move">${tags([m.type])} <b>${esc(m.name)}</b> ${p[r.id].elite.includes(key) ? "<mark>Elite TM</mark>" : ""}<br>${i ? "Ladet · −" + m.energy + " energi · klar på " + (Math.ceil(m.energy / f.energyGain) * f.cooldown) / 1000 + " s" : "Hurtig · +" + m.energyGain + " energi per " + m.cooldown / 1000 + " s"} · Styrke ${m.power}</div>`;
    })
    .join(
      "",
    )}<h3>Svak mot</h3>${tags(r.weak) || "Ingen"}<h3>Motstår</h3>${tags(r.resist) || "Ingen"}<h3>Gode motstandere</h3>${list(r.good)}<h3>Vanskelige motstandere</h3>${list(r.bad)}`;
}
function events() {
  const items = data.events
    .filter(
      (e) =>
        Date.parse(page ? e.end || e.start : e.start) >= Date.now() &&
        e.eventType.includes(filter),
    )
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
  return (
    items
      .slice(0, page ? items.length : 4)
      .map((e) => {
        const d = new Date(e.start),
          kind = e.eventType;
        const label = kind.includes("raid")
          ? "Raid"
          : kind.includes("league")
            ? "PvP"
            : kind.includes("spotlight")
              ? "Spotlight Hour"
              : kind.includes("community")
                ? "Community Day"
                : "Arrangement";
        return `<a class="row" href="${esc(e.link)}" target="_blank" rel="noopener"><time>${d.getDate()}<em>${d.toLocaleString("nb", { month: "short" })}</em></time><span class="grow"><strong>${esc(e.name)}</strong><span>${label} · ${d <= Date.now() ? "Pågår nå" : d.toLocaleTimeString("nb", { hour: "2-digit", minute: "2-digit" })}</span></span>${icon("chevron-right")}</a>`;
      })
      .join("") || "<p>Ingen publiserte datoer i denne kategorien.</p>"
  );
}
function home() {
  return `<section class="hero"><div class="art"><div class="orbit"></div><img alt="" src="${logo || "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/25.png"}"></div><div class="copy"><label>${icon("scan-line")} POKÉMON-SKANNER</label><h1>Hvor god er din<br><i>Pokémon?</i></h1><p>Velg bilder fra Pokémon GO. Se hvem du bør satse på og hvem som passer på lag.</p><div class="flex">${btn("upload", "Last opp skjermbilder", "upload", "primary")}${btn("manual", "Legg inn manuelt", "plus", "outline")}</div></div></section>
 <div class="grid"><section><div class="flex">${title("trophy", "PvP-topplisten")}${btn("page:1", "Vis alle", "arrow-right", "link")}</div>${tabs()}${data.leagues[cap].slice(0, 4).map(row).join("")}</section><section><div class="flex">${title("calendar-days", "Kommende")}${btn("page:4", "Vis alle", "arrow-right", "link")}</div>${events()}</section></div>`;
}
import { calculator, readExtras, cpFromAppraisal } from "./iv.mjs";
let calc;
const span = ([a, b]) => (a === b ? String(a) : a + "–" + b);
function hints(x) {
  return `<details class="hints" ${x.hp || x.dust || x.discount ? "open" : ""}><summary>Har du HP eller pris? Få et sikrere svar</summary>
 <p>Står det 45/60 HP? Skriv 60. Bruk prisen ved Power Up for ett steg.</p><div class="flex">
 <label>Maks HP<input class="maxhp" type="number" inputmode="numeric" min="10" max="999" placeholder="Ukjent" value="${x.hp || ""}"></label>
 <label>Stjernestøv<input class="dust" type="number" inputmode="numeric" min="1" placeholder="Ukjent" value="${x.dust || ""}"></label></div>
 <label>Pris<select class="discount">${[
   ["", "Vanlig eller Shadow"],
   ["lucky", "Lucky"],
   ["purified", "Renset"],
 ]
   .map(
     ([k, v]) =>
       '<option value="' +
       k +
       '" ' +
       (x.discount === k ? "selected" : "") +
       ">" +
       v +
       "</option>",
   )
   .join("")}</select></label></details>`;
}
function extraFields(root) {
  const value = (s) => root.querySelector(s).value;
  return {
    hp: +value(".maxhp") || null,
    dust: +value(".dust") || null,
    discount: value(".discount"),
    confirmed: !!root.querySelector(".checkedIV:checked"),
  };
}
function confirmIV(x) {
  return (
    '<label class="checkIV"><input type="checkbox" class="checkedIV" ' +
    (x.confirmed ? "checked" : "") +
    ">Jeg har sjekket alle tre IV-tallene i spillet</label>"
  );
}
function badge(x, a = calc.analyze(x)) {
  if (!a)
    return '<span class="tip caution">Sjekk først · Tallene passer ikke sammen. Sjekk navn, form, CP og IV.</span>';
  const o = a.options[0];
  const green = o?.green;
  const label =
    x.confirmed && iv(x) !== null
      ? "Bekreftet av deg ·"
      : iv(x) !== null
        ? "Ikke bekreftet ·"
        : a.exact
          ? "Beregnet"
          : "Mulig";
  const rank = o
    ? "<br>" +
      league(o.cap) +
      " · IV-plass " +
      span(o.rank) +
      (o.certain ? "" : " · Kan få for høy CP")
    : "";
  const target = o && o.id !== x.id ? " → " + esc(p[o.id].name) : "";
  const action = green
    ? "Godt valg"
    : !o?.species || o.species.rank > 200
      ? "Spar stjernestøvet"
      : "Sjekk først";
  return `<span class="tip ${green ? "promising" : "caution"}"><b>${green ? "✓" : "?"} ${action}${target}</b><br>${label} IV · ${span(a.percent)} %${rank}</span>`;
}
function resources(o) {
  const [dust, candy, xl] = o.cost;
  return (
    "Power Up · " +
    span(dust) +
    " stjernestøv · " +
    span(candy) +
    " Candy" +
    (xl[1] ? " · " + span(xl) + " XL Candy" : "") +
    (o.evoCandy === 0
      ? ""
      : "<br>Utvikling · " +
        (o.evoCandy == null ? "Sjekk Candy i spillet" : o.evoCandy + " Candy"))
  );
}
function plan(o, x, open = false) {
  return `<details ${open ? "open" : ""}><summary>${esc(p[o.id].name)} · ${league(o.cap)} · IV-plass ${span(o.rank)}</summary>
 <p>${o.id === x.id ? "Nå" : "Etter utvikling"} · CP ${span(o.after)}<br>Etter Power Up · CP ${span(o.cp)} på nivå ${span(o.level)}</p>
 <p>${resources(o)}</p>${o.certain ? "" : "<p>Pass på! Noen mulige IV-er gir for høy CP.</p>"}
 ${o.species ? details(o.species) : "<p>Arten mangler på PvPokes liste.</p>"}</details>`;
}
function explain(x) {
  const a = calc.analyze(x);
  if (!a)
    return (
      badge(x) +
      "<p>Er bestevenn-bonusen på? Sjekk CP uten bonus. Du kan fortsatt lagre.</p>"
    );
  const o = a.options[0];
  const instruction =
    iv(x) !== null && !x.confirmed
      ? "Sjekk de tre tallene før du bruker stjernestøv."
      : o?.green
        ? o.id !== x.id
          ? "Sjekk utviklingen i spillet før du bruker Candy."
          : o.cost[0][1]
            ? "Denne kan være verdt å oppgradere."
            : "Denne er klar for kamp!"
        : "Spar stjernestøvet foreløpig.";
  return (
    badge(x, a) +
    `<p>${instruction}</p>
 <details><summary>Vis mer · IV, angrep og pris</summary>
 <p>IV er tre tall fra 0 til 15. Plass 1 er best av 4 096 for denne arten i ligaen. Lavt angrep kan være bra når det er en CP-grense.</p>
 <p>${a.count} mulige IV-kombinasjoner · nivå ${span(a.levels)}${a.exact ? "<br>Angrep / forsvar / HP · " + a.exact.join(" / ") : ""}</p>
 ${a.options.map((z) => plan(z, x)).join("")}
 <details><summary>Se alle mulige tall</summary><div class="ivlist">${calc
   .enumerate(x)
   .map(
     (r) => "<div>" + r.iv.join(" / ") + " · nivå " + (1 + r.i / 2) + "</div>",
   )
   .join("")}</div></details>
 <p>Grønt krever at arten er i topp 100 og alle mulige IV-er er i topp 200. Vi regner med nivå 1–50 uten bestevenn-bonus. Sjekk alltid pris og ny CP i spillet. Noen utviklinger krever spesielle ting.</p></details>`
  );
}
function candidates() {
  const choices = box
    .map((x) => ({
      x,
      o: calc.analyze(x)?.options.find((o) => o.cap === +cap && o.species),
    }))
    .filter((v) => v.o);
  choices.sort(
    (a, b) => Number(b.o.green) - Number(a.o.green) || b.o.score - a.o.score,
  );
  if (!choices.length) return "";
  return (
    "<h3>Hvem bør jeg satse på?</h3><p>Grønt er et godt valg. Gult betyr at du bør sjekke først. Trykk på navnet for å se prisen.</p>" +
    choices
      .slice(0, 3)
      .map(
        ({ x, o }) =>
          '<details><summary class="tip ' +
          (o.green ? "promising" : "caution") +
          '">' +
          (o.green ? "✓ Godt valg" : "? Sjekk først") +
          " · " +
          esc(p[x.id].name) +
          " CP " +
          x.cp +
          (o.id === x.id ? "" : " → " + esc(p[o.id].name)) +
          "</summary>" +
          plan(o, x, true) +
          "</details>",
      )
      .join("")
  );
}

function collection() {
  const compare = {
    CP: (a, b) => b.cp - a.cp,
    IV: (a, b) => (iv(b) ?? -1) - (iv(a) ?? -1),
    Liga: (a, b) => (best(a) || Infinity) - (best(b) || Infinity),
    "PvP-rangering": (a, b) => rank(a) - rank(b),
  };
  return `<section><div class="flex">${title("layers", "Min samling (" + box.length + ")")}${btn("upload", "Skann", "scan-line", "primary")}${btn("manual", "Legg til", "plus")}</div><div class="flex">${select("order", Object.keys(compare), order)}${btn("fav", "Favoritter", "heart", fav ? "active" : "")}</div>${box.length ? overview() : ""}${
    box
      .filter((x) => !fav || x.fav)
      .sort(compare[order])
      .map(
        (x) =>
          `<div class="flex entry">${btn("edit:" + x.key, portrait(x.id) + '<span class="grow"><strong>' + esc(p[x.id].name) + " · CP " + x.cp + "</strong>" + (iv(x) === null ? "IV ukjent · " : "") + (best(x) ? "Artens plass i " + league(best(x)) + " · " + rank(x) : "Ingen artsrangering") + badge(x) + "</span>", "", "row")}${btn("heart:" + x.key, "", "heart", x.fav ? "liked" : "", "Favoritt")}${btn("remove:" + x.key, "", "trash-2", "", "Slett")}</div>`,
      )
      .join("") || "<p>Ingen Pokémon her ennå.</p>"
  }<p>Samlingen og skjermbildene ligger bare i denne nettleseren. Sletting av nettsteddata fjerner dem.</p></section>`;
}
function overview() {
  return (
    '<div class="overview">' +
    Object.keys(names)
      .map((c) => {
        const picks = team(box, c, calc);
        return btn(
          "squad:" + c,
          "<span><strong>" +
            league(c) +
            "</strong>" +
            (picks.length === 3
              ? picks.map((x) => esc(p[x.id].name)).join(" · ")
              : picks.length + " av 3 arter") +
            "</span>",
          "swords",
        );
      })
      .join("") +
    "</div>"
  );
}
function teams() {
  const chosen = team(box, cap, calc);
  const shared = Object.keys(types).filter(
    (t) => chosen.filter((r) => r.weak.includes(t)).length >= 2,
  );
  return `<section>${title("users", "Lagbygger")}${overview()}${tabs()}${candidates()}<h3>Laget ditt nå</h3><p>${league(cap)} · ${+cap === 10000 ? "Fri CP" : "Maks " + cap + " CP"}</p>${chosen.length < 3 ? "<p>Du har " + chosen.length + " av 3 ulike, rangerte arter innenfor CP-grensen.</p>" + btn("manual", "Legg til Pokémon", "plus", "primary") : `<p>Felles svakheter &nbsp; ${tags(shared) || "Ingen"}</p><div class="team">${chosen.map((r, i) => "<article><h3>" + ["Start", "Bytte", "Avslutter"][i] + "</h3>" + portrait(r.id) + "<strong>" + esc(p[r.id].name) + " · CP " + r.item.cp + "</strong>" + details(r) + "</article>").join("")}</div><p>Vi ser på CP, IV-plass og PvP-poeng. Vi prøver å finne tre som tåler ulike angrep. Raskeste lader starter, og den mest robuste av resten avslutter. Kampene er ikke simulert for dine IV-er.</p>`}</section>`;
}
let changes = [];
async function compareUpdates() {
  const store = createStore("flaks-history", "snapshots");
  const prior = await get("last", store);
  if (prior?.updated === data.updated) {
    changes = prior.changes;
    return;
  }
  const summary = {};
  for (const [c, rows] of Object.entries(data.leagues)) {
    summary[c] = {};
    for (const r of rows) {
      const prev = prior?.summary[c]?.[r.id];
      const moves = r.moves.map((m) => data.moves[m].name).join(" / ");
      summary[c][r.id] = { rank: r.rank, moves };
      if (
        prev &&
        r.rank <= 30 &&
        (prev.rank !== r.rank || prev.moves !== moves)
      ) {
        changes.push({
          name: p[r.id].name,
          league: league(c),
          old: prev.rank,
          rank: r.rank,
          moves: prev.moves !== moves ? moves : "",
        });
      }
    }
  }
  await putItem("last", { updated: data.updated, summary, changes }, store);
}
function changeList() {
  return (
    "<h3>Endringer i PvP-toppen</h3>" +
    (changes.length
      ? "<details><summary>" +
        changes.length +
        " endringer blant topp 30 siden forrige datasett</summary>" +
        changes
          .map(
            (x) =>
              "<p>" +
              esc(x.league) +
              " · " +
              esc(x.name) +
              " #" +
              x.old +
              " → #" +
              x.rank +
              " " +
              esc(x.moves) +
              "</p>",
          )
          .join("") +
        "</details>"
      : "<p>Ingen registrerte endringer ennå. Appen sammenligner plasseringer og anbefalte angrep i topp 30 når den henter nye data.</p>")
  );
}
function render() {
  $("header").innerHTML =
    `<div class="wrap">${btn("page:0", '<img src="' + (logo || "logo.svg") + '" alt=""><span>Aks Baks<em>100 meter PokemonFlaks</em></span>', "", "brand")}<nav>${pages.map((n, i) => btn("page:" + i, n, symbols[i], i === page ? "active" : "")).join("")}</nav><div class="flex">${btn("theme", "", document.body.className ? "moon" : "sun", "", "Bytt tema")}${btn("settings", "", "settings", "", "Innstillinger")}${btn("install", "<span>Installer</span>", "download", "install", "Installer")}</div></div>`;
  main.innerHTML = [
    home,
    () =>
      `<section>${title("trophy", "PvP-rangering")}${tabs()}<div class="flex"><input id="query" placeholder="Søk etter Pokémon" aria-label="Søk etter Pokémon">${select("sort", ["Rangering", "Tåleevne", "Ladetid"], sort)}</div><p>${league(cap)} · ${sort === "Tåleevne" ? "Forsvar × HP ved PvPokes nivå" : sort === "Ladetid" ? "Sekunder fra null energi til første ladede angrep" : "PvPoke-poeng av 100"}</p><div id="rows"></div></section>`,
    teams,
    collection,
    () =>
      `<section>${title("calendar-days", "Nyheter og arrangementer")}<div class="flex">${Object.entries(
        {
          "": "Alle",
          community: "Community Days",
          spotlight: "Spotlight Hours",
          raid: "Raid",
          league: "PvP",
          season: "Sesong",
        },
      )
        .map(([k, v]) =>
          btn("filter:" + k, v, "", filter === k ? "active" : ""),
        )
        .join(
          "",
        )}</div>${filter === "league" || filter === "season" || !filter ? changeList() : ""}${events()}<h2>Raid-bosser fra LeekDuck</h2>${data.raids.map((r) => "<p>" + esc(r.name) + " · " + esc(r.tier) + "</p>").join("")}<a href="https://pokemongo.com/news">Offisielle nyheter og sesongendringer ↗</a></section>`,
  ][page]();
  if (page === 1) ranking();
  $("footer").innerHTML =
    `<div>Data hentet ${new Date(data.updated).toLocaleString("nb")} · <a href="https://pvpoke.com/rankings/">PvPoke</a> · <a href="https://github.com/PokeMiners/game_masters">PokeMiners</a> · <a href="https://pokeapi.co/">PokéAPI</a> · <a href="https://github.com/bigfoott/ScrapedDuck">ScrapedDuck</a> / <a href="https://leekduck.com/">LeekDuck.com</a></div>${btn("share", "Del appen", "share-2")}`;
}
function ranking(limit = 50) {
  const rows = data.leagues[cap].filter((r) =>
    p[r.id].name.toLowerCase().includes($("#query").value.toLowerCase()),
  );
  if (sort !== "Rangering")
    rows.sort((a, b) =>
      sort === "Tåleevne" ? b.bulk - a.bulk : a.seconds - b.seconds,
    );
  $("#rows").innerHTML =
    (rows.slice(0, limit).map(row).join("") || "<p>Ingen treff i ligaen.</p>") +
    (rows.length > limit ? btn("more:" + (limit + 50), "Vis flere") : "");
}
let draft, preview, originalPreview;
function editor(x = {}, note = "") {
  draft = { ...x };
  if (preview) URL.revokeObjectURL(preview);
  if (originalPreview) URL.revokeObjectURL(originalPreview);
  originalPreview =
    x.appraisalImage && x.image ? URL.createObjectURL(x.image) : "";
  preview =
    x.appraisalImage || x.image
      ? URL.createObjectURL(x.appraisalImage || x.image)
      : "";
  show(
    title(
      "scan-line",
      x.key
        ? esc(p[x.id]?.name)
        : x.image
          ? "Sjekk tallene"
          : "Legg til Pokémon",
    ) +
      (x.key
        ? btn("appraise", "Skann IV-stolpene", "scan-line") +
          '<input id="appraisal" hidden type="file" accept="image/*">'
        : "") +
      (originalPreview
        ? '<details><summary>Første bilde</summary><img width="100%" src="' +
          originalPreview +
          '"></details>'
        : "") +
      (preview
        ? `<details><summary>Vis skjermbildet</summary><img width="100%" src="${preview}"></details>`
        : "") +
      `<p>${note || "Skriv navnet og CP. Resten er valgfritt."}</p><form>
 <label>Pokémon<input required id="species" autocomplete="off" list="speciesList" placeholder="Skriv navn og velg art" value="${esc(p[x.id]?.name)}"></label><datalist id="speciesList">${Object.values(
   p,
 )
   .map((a) => '<option value="' + esc(a.name) + '"></option>')
   .join("")}</datalist>
 ${x.inferred ? "<p>Vi regnet ut CP fra HP og stolpene. Sjekk tallet mot bildet.</p>" : ""}<label>CP<input type="number" inputmode="numeric" min="10" max="9999" required id="cp" value="${x.cp || ""}"></label>
 ${hints(x)}<p>Trykk ☰ og velg Appraise i spillet. Da ser du de tre IV-stolpene.</p><div class="flex">${["Angrep", "Forsvar", "HP"].map((t, i) => `<label>${t}<input type="number" inputmode="numeric" id="iv${i}" min="0" max="15" placeholder="0–15" value="${x.iv?.[i] ?? ""}"></label>`).join("")}</div>
 ${confirmIV(x)}<div id="analysis"></div><button class="primary">Lagre i samlingen</button></form>`,
  );
  assessment();
  $("form").onsubmit = async (e) => {
    e.preventDefault();
    const x = assessment();
    if (!x.id) return toast("Velg et gyldig navn fra listen.");
    x.key ||= crypto.randomUUID();
    try {
      await set(x.key, x);
      box = await values();
      modal.close();
      navigate(3);
    } catch (error) {
      console.error(error);
      toast("Kunne ikke lagre. Kontroller ledig plass.");
    }
  };
}
function assessment() {
  const id = Object.keys(p).find(
    (k) => p[k].name.toLowerCase() === $("#species").value.trim().toLowerCase(),
  );
  const x = {
    ...draft,
    ...extraFields($("form")),
    id,
    cp: +$("#cp").value,
    iv: [0, 1, 2].map((i) =>
      $("#iv" + i).value === "" ? "" : +$("#iv" + i).value,
    ),
  };
  const out = $("#analysis");
  out.innerHTML = "";
  if (!id || !$("form").checkValidity()) return x;
  if (iv(x) === null) {
    x.confirmed = false;
    $("form .checkedIV").checked = false;
  }
  out.innerHTML = explain(x);
  return x;
}
import { simd } from "wasm-feature-detect";
import { setMany } from "idb-keyval";
import {
  dictionary,
  duplicateFlags,
  locateGrid,
  scanGrid,
  width,
} from "./grid.mjs";

async function readImage(worker, image, dex) {
  const img = await createImageBitmap(image);
  const canvas = document.createElement("canvas"),
    ctx = canvas.getContext("2d", { willReadFrequently: true });
  try {
    const draw = (w) => {
      canvas.width = w;
      canvas.height = Math.round((img.height * w) / img.width);
      ctx.drawImage(img, 0, 0, w, canvas.height);
    };
    draw(width);
    const cells = locateGrid(ctx.getImageData(0, 0, width, canvas.height));
    if (cells.length) return await scanGrid(worker, ctx, cells, p, dex);
    draw(600);
  } finally {
    img.close();
  }
  const detected = bars(ctx.getImageData(0, 0, 600, canvas.height));
  await worker.setParameters({
    tessedit_pageseg_mode: "11",
    tessedit_char_whitelist: "",
  });
  const {
    data: { text },
  } = await worker.recognize(canvas);
  const result = { ...readText(text, p), ...readExtras(text) };
  if (!result.cp) {
    const top = ctx.getImageData(190, 30, 220, 57);
    for (let i = 0; i < top.data.length; i += 4) {
      const value = Math.min(...top.data.subarray(i, i + 3)) > 242 ? 0 : 255;
      top.data.fill(value, i, i + 3);
    }
    canvas.width = top.width;
    canvas.height = top.height;
    ctx.putImageData(top, 0, 0);
    await worker.setParameters({ tessedit_pageseg_mode: "7" });
    const retry = await worker.recognize(canvas);
    result.cp = readText(retry.data.text, p).cp;
  }
  if (detected) {
    result.iv = detected;
    result.barsFound = true;
    const inferred = cpFromAppraisal(result, data);
    if (inferred && result.cp !== inferred) {
      result.cp = inferred;
      result.inferred = true;
    }
  }
  if (
    result.dust &&
    result.id &&
    !calc.price(result.id).next.includes(result.dust)
  )
    result.dust = null;
  return [result];
}
async function scan(images, existing) {
  show(
    title("scan-line", "Leser bildene lokalt …") +
      '<progress></progress><p id="step">Starter skanneren …</p><p>Bildene forlater ikke enheten.</p>',
  );
  const progress = $("progress");
  progress.max = images.length;
  const active = () => modal.open && progress.isConnected;
  const results = [],
    dex = dictionary(p);
  let worker;
  const path = (f) => new URL(f, document.baseURI).href;
  try {
    worker = await createWorker("eng", 1, {
      workerPath: path("worker.js"),
      corePath: path((await simd()) ? "fast.wasm.js" : "core.wasm.js"),
      langPath: path(".").slice(0, -1),
      workerBlobURL: false,
    });
    for (const [i, image] of images.entries()) {
      if (!active()) return;
      $("#step").textContent =
        "Bilde " +
        (i + 1) +
        " av " +
        images.length +
        " · " +
        results.length +
        " funn så langt";
      try {
        const rows = await readImage(worker, image, dex);
        results.push(...rows.map((x) => ({ ...x, image, source: i + 1 })));
      } catch (err) {
        console.warn(err);
        results.push({ image, source: i + 1, iv: ["", "", ""], failed: true });
      }
      progress.value = i + 1;
    }
  } catch (err) {
    console.error(err);
    if (active())
      show(
        title("scan-line", "Kunne ikke starte skanneren") +
          "<p>Kontroller tilkoblingen og prøv igjen.</p>" +
          btn("upload", "Prøv igjen"),
      );
    return;
  } finally {
    worker?.terminate();
  }
  if (!active()) return;
  if (existing) {
    const read = results[0];
    if (!read.barsFound || read.row)
      return editor(
        existing,
        "Fant ikke tre stolper. Åpne Appraise og ta et nytt skjermbilde.",
      );
    if (
      (read.id && p[read.id].dex !== p[existing.id].dex) ||
      (read.cp && read.cp !== existing.cp)
    )
      return editor(
        existing,
        "Bildet har et annet navn eller CP. Sjekk at det er samme Pokémon.",
      );
    return editor(
      {
        ...existing,
        iv: read.iv,
        hp: read.hp || existing.hp,
        confirmed: false,
        appraisalImage: read.image,
      },
      "Sjekk de tre tallene. Trykk Lagre når de stemmer.",
    );
  }
  if (results.length === 1 && !results[0].row)
    return editor(
      results[0],
      results[0].failed
        ? "Kunne ikke lese bildet. Fyll ut manuelt."
        : "Kontroller art, form, CP og IV mot bildet.",
    );
  review(results);
}

function review(items) {
  const byName = new Map(
    Object.entries(p).map(([id, v]) => [v.name.toLowerCase(), id]),
  );
  const urls = new Map();
  function url(image) {
    if (!urls.has(image)) urls.set(image, URL.createObjectURL(image));
    return urls.get(image);
  }
  show(
    title("scan-line", "Kontroller funnene") +
      `<p>Sjekk navn og CP. Ta bort haken hvis du vil hoppe over noen. To like kan være forskjellige!</p>
 <datalist id="choices">${Object.values(p)
   .map((v) => '<option value="' + esc(v.name) + '"></option>')
   .join("")}</datalist>
 <div id="batch">${items
   .map(
     (x, i) => `
 ${items[i - 1]?.source === x.source ? "" : "<details><summary>Bilde " + x.source + ' · Vis original</summary><img loading="lazy" width="100%" src="' + url(x.image) + '"></details>'}
 <div class="batchItem">
 <label class="flex"><input type="checkbox" checked><b>Bilde ${x.source}${x.row ? " · Rad " + x.row + " · Kolonne " + x.col : ""}</b></label>
 <div class="fields">
 <img src="${x.thumb || url(x.image)}" alt="Utsnitt">
 <label>Pokémon<input class="species" autocomplete="off" list="choices" placeholder="Velg art" value="${esc(p[x.id]?.name || x.raw)}"></label>
 <label>CP<input class="cp" type="number" inputmode="numeric" min="10" max="9999" value="${x.cp || ""}"></label></div>
 ${x.row ? "" : x.failed ? "<span>Kunne ikke lese bildet</span>" : '<div class="flex">' + ["Angrep", "Forsvar", "HP"].map((v, j) => "<label>" + v + '<input class="individual" type="number" min="0" max="15" placeholder="–" value="' + x.iv[j] + '"></label>').join("") + "</div>"}
 ${x.inferred ? "<p>CP er beregnet. Sjekk tallet mot bildet.</p>" : ""}${hints(x)}${!x.row && !x.failed ? confirmIV(x) : ""}<div class="prediction"></div><div class="notice"></div></div>`,
   )
   .join("")}</div>
 <div class="batchSave"><div id="summary" aria-live="polite"></div><div class="flex" id="fixes"><button id="nextIssue">Vis neste feil</button><button id="skip">Hopp over ufullstendige</button></div><button class="primary">Lagre valgte</button></div>`,
  );
  const rows = [...modal.querySelectorAll(".batchItem")];
  const save = $(".batchSave .primary");
  let saving = false;
  function sync() {
    let invalid = 0;
    rows.forEach((r, i) => {
      const x = items[i];
      x.selected = r.querySelector("input").checked;
      x.id = byName.get(r.querySelector(".species").value.trim().toLowerCase());
      x.cp = +r.querySelector(".cp").value;
      r.querySelectorAll(".individual").forEach(
        (el, j) => (x.iv[j] = el.value === "" ? "" : +el.value),
      );
      Object.assign(x, extraFields(r));
      if (iv(x) === null) {
        x.confirmed = false;
        const check = r.querySelector(".checkedIV");
        if (check) check.checked = false;
      }
      x.invalid = !x.id || !x.cp || !!r.querySelector(":invalid");
      if (x.selected && x.invalid) invalid++;
    });
    const flags = duplicateFlags(items, box);
    rows.forEach((r, i) => {
      const x = items[i];
      r.querySelector(".prediction").innerHTML =
        x.invalid || !x.selected ? "" : badge(x);
      r.querySelector(".notice").textContent = !x.selected
        ? "Hoppes over"
        : x.invalid
          ? "Kontroller art og tall"
          : flags[i]
            ? "Mulig duplikat · " + flags[i]
            : "";
    });
    const n = items.filter((x) => x.selected).length;
    $("#summary").textContent =
      n + " av " + items.length + " valgt · " + invalid + " må rettes";
    save.disabled = saving || !n || !!invalid;
    $("#fixes").style.display = invalid ? "flex" : "none";
  }
  let previous = -1;
  $("#nextIssue").onclick = () => {
    for (let n = 1; n <= items.length; n++) {
      const i = (previous + n) % items.length;
      if (!items[i].selected || !items[i].invalid) continue;
      previous = i;
      const field = rows[i].querySelector(
        !items[i].id ? ".species" : !items[i].cp ? ".cp" : ":invalid",
      );
      field.focus();
      field.scrollIntoView({ block: "center" });
      return;
    }
  };
  $("#skip").onclick = () => {
    rows.forEach((r, i) => {
      if (items[i].invalid) r.querySelector("input").checked = false;
    });
    sync();
  };
  $("#batch").oninput = (e) => {
    if (!e.target.matches(".checkedIV")) {
      const check = e.target.closest(".batchItem").querySelector(".checkedIV");
      if (check) check.checked = false;
    }
    sync();
  };
  sync();
  save.onclick = async () => {
    saving = true;
    save.disabled = true;
    const entries = items
      .filter((x) => x.selected)
      .map(({ id, cp, iv, image, row, col, hp, dust, discount, confirmed }) => {
        const key = crypto.randomUUID();
        return [
          key,
          { id, cp, iv, image, row, col, hp, dust, discount, confirmed, key },
        ];
      });
    try {
      await setMany(entries, collectionStore);
    } catch {
      saving = false;
      sync();
      return toast("Ingen ble lagret. Kontroller ledig plass.");
    }
    box.push(...entries.map(([, x]) => x));
    fav = false;
    modal.close();
    navigate(3);
    toast(entries.length + " Pokémon lagret");
  };
  modal.addEventListener(
    "close",
    () => {
      for (const u of urls.values()) URL.revokeObjectURL(u);
      if (save.isConnected) {
        document.body.append($("[role=status]"));
        modal.replaceChildren();
      }
    },
    { once: true },
  );
}
function navigate(i) {
  page = i;
  filter = "";
  render();
  scrollTo(0, 0);
}
function settings() {
  show(
    title("settings", "Innstillinger") +
      btn("changeLogo", "Velg egen logo", "image") +
      btn("resetLogo", "Nullstill logo") +
      "<p>Logoen lagres lokalt og brukes i toppfeltet og på forsiden.</p>" +
      btn("share", "Del appen", "share-2") +
      "<h3>Om dataene</h3><p>Rangering, angrep og motstandere kommer fra PvPoke. Elite TM viser angrep merket som eliteangrep. Hendelser og raid kommer fra ScrapedDuck og LeekDuck. Navn beholdes på kildespråket. PokéAPI leverer typetabell og illustrasjoner av grunnformene.</p><p>Uoffisiell hjelper uten tilknytning til Niantic, Nintendo eller The Pokémon Company.</p>",
  );
}
document.onclick = async (e) => {
  const action = e.target.closest("[data-do]")?.dataset.do;
  if (!action) return;
  const [a, k] = action.split(":"),
    x = box.find((b) => b.key === k);
  switch (a) {
    case "page":
      return navigate(+k);
    case "squad":
      cap = k;
      return navigate(2);
    case "cap":
      cap = k;
      break;
    case "more":
      return ranking(+k);
    case "filter":
      filter = k;
      break;
    case "manual":
      return editor();
    case "edit":
      return editor(x);
    case "detail":
      return show(
        title("swords", esc(p[k].name)) + league(cap) + details(index[cap][k]),
      );
    case "close":
      return modal.close();
    case "appraise":
      return $("#appraisal").click();
    case "upload":
      return file.click();
    case "settings":
      return settings();
    case "changeLogo":
      return $("#logo").click();
    case "resetLogo":
      await removeItem("logo", logoStore);
      logo = "";
      modal.close();
      break;
    case "theme":
      document.body.classList.toggle("light");
      localStorage.theme = document.body.className;
      break;
    case "fav":
      fav = !fav;
      break;
    case "heart":
      await set(k, { ...x, fav: !x.fav });
      box = await values();
      break;
    case "remove":
      return show(
        "<h2>Slette " +
          esc(p[x.id].name) +
          "?</h2><p>Et eventuelt skjermbilde slettes også.</p>" +
          btn("delete:" + k, "Slett", "trash-2") +
          btn("close", "Avbryt"),
      );
    case "delete":
      await del(k);
      box = await values();
      modal.close();
      break;
    case "share":
      try {
        if (navigator.share)
          return await navigator.share({
            title: document.title,
            url: location.href,
          });
        await navigator.clipboard.writeText(location.href);
        return toast("Lenken er kopiert");
      } catch (err) {
        if (err.name !== "AbortError")
          return show(
            '<h2>Del lenken</h2><input readonly value="' +
              esc(location.href) +
              '">',
          );
        return;
      }
    case "install":
      if (install) {
        await install.prompt();
        install = null;
        return;
      }
      return show(
        title("download", "Installer appen") +
          "<h3>iPhone</h3><p>Åpne i Safari, trykk Del og velg «Legg til på Hjem-skjerm».</p><h3>Android</h3><p>Åpne menyen i Chrome og velg «Legg til på startskjermen» eller «Installer appen».</p>",
      );
  }
  render();
};
import { createStore } from "idb-keyval";
const logoStore = createStore("flaks-logo", "images");
const collectionStore = createStore("flaks-collection", "pokemon");
const values = () => allItems(collectionStore),
  set = (k, x) => putItem(k, x, collectionStore),
  del = (k) => removeItem(k, collectionStore);
document.oninput = (e) => {
  if (e.target.id === "query") ranking();
  if (e.target.form) {
    const root = e.target.form;
    const check = root.querySelector(".checkedIV");
    if (check && check !== e.target) check.checked = false;
    assessment();
  }
};
document.onchange = async (e) => {
  const { id, value, files } = e.target;
  if (id === "appraisal" && files[0]) {
    if (!$("form").reportValidity()) return;
    const record = assessment();
    if (!record.id) return toast("Velg Pokémon først.");
    return scan([files[0]], record);
  }
  if (e.target.closest(".batchItem") || e.target.form) return;
  if (id === "file" || id === "logo") {
    const images = Array.from(files),
      f = images[0];
    e.target.value = "";
    if (!f) return;
    if (id === "file") return scan(images);
    try {
      (await createImageBitmap(f)).close();
      await putItem("logo", f, logoStore);
      logo = URL.createObjectURL(f);
      modal.close();
    } catch {
      return toast("Kunne ikke lagre bildet.");
    }
  } else if (id === "sort") sort = value;
  else if (id === "order") order = value;
  else return;
  render();
};
addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  install = e;
});
document.body.className = localStorage.theme || "";
if ("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js");
async function start() {
  data = await (await fetch("data.json", { cache: "no-store" })).json();
  p = data.pokemon;
  ({ index, best, team } = analyze(data));
  calc = calculator(data, index);
  box = await values();
  await compareUpdates().catch(console.warn);
  const img = await get("logo", logoStore);
  if (img) logo = URL.createObjectURL(img);
  render();
}
document.addEventListener(
  "error",
  (e) => {
    const img = e.target;
    if (img.tagName !== "IMG" || !img.src.startsWith("https:")) return;
    if (img.closest(".art")) img.src = "logo.svg";
    else img.replaceWith(document.createTextNode("•"));
  },
  true,
);
start().catch((err) => {
  console.error(err);
  main.textContent =
    "Kunne ikke åpne appen. Kontroller nett og tillat lokal lagring, og last inn på nytt.";
});

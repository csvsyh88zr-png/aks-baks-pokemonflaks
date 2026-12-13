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
  return `<section class="hero"><div class="art"><div class="orbit"></div><img alt="" src="${logo || "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/25.png"}"></div><div class="copy"><label>${icon("scan-line")} POKÉMON-SKANNER</label><h1>Hvor god er din<br><i>Pokémon?</i></h1><p>Skann et skjermbilde fra Pokémon GO og få råd om IV, liga og angrep.</p><div class="flex">${btn("upload", "Last opp skjermbilde", "upload", "primary")}${btn("manual", "Legg inn manuelt", "plus", "outline")}</div></div></section>
 <div class="grid"><section><div class="flex">${title("trophy", "PvP-topplisten")}${btn("page:1", "Vis alle", "arrow-right", "link")}</div>${tabs()}${data.leagues[cap].slice(0, 4).map(row).join("")}</section><section><div class="flex">${title("calendar-days", "Kommende")}${btn("page:4", "Vis alle", "arrow-right", "link")}</div>${events()}</section></div>`;
}
function collection() {
  const compare = {
    CP: (a, b) => b.cp - a.cp,
    IV: (a, b) => (iv(b) ?? -1) - (iv(a) ?? -1),
    Liga: (a, b) => (best(a) || Infinity) - (best(b) || Infinity),
    "PvP-rangering": (a, b) => rank(a) - rank(b),
  };
  return `<section><div class="flex">${title("layers", "Min samling (" + box.length + ")")}${btn("upload", "Skann", "scan-line", "primary")}${btn("manual", "Legg til", "plus")}</div><div class="flex">${select("order", Object.keys(compare), order)}${btn("fav", "Favoritter", "heart", fav ? "active" : "")}</div>${
    box
      .filter((x) => !fav || x.fav)
      .sort(compare[order])
      .map(
        (x) =>
          `<div class="flex entry">${btn("edit:" + x.key, portrait(x.id) + '<span class="grow"><strong>' + esc(p[x.id].name) + " · CP " + x.cp + "</strong>IV " + (iv(x) === null ? "ukjent" : iv(x) + " %") + " · " + league(best(x)) + (best(x) ? " #" + rank(x) : "") + "</span>", "", "row")}${btn("heart:" + x.key, "", "heart", x.fav ? "liked" : "", "Favoritt")}${btn("remove:" + x.key, "", "trash-2", "", "Slett")}</div>`,
      )
      .join("") || "<p>Ingen Pokémon her ennå.</p>"
  }<p>Samlingen og skjermbildene ligger bare i denne nettleseren. Sletting av nettsteddata fjerner dem.</p></section>`;
}
function teams() {
  const chosen = team(box, cap);
  const shared = Object.keys(types).filter(
    (t) => chosen.filter((r) => r.weak.includes(t)).length >= 2,
  );
  return `<section>${title("users", "Lagbygger")}${tabs()}<p>${league(cap)} · ${+cap === 10000 ? "Fri CP" : "Maks " + cap + " CP"}</p>${chosen.length < 3 ? "<p>Du har " + chosen.length + " av 3 ulike, rangerte arter innenfor CP-grensen.</p>" + btn("manual", "Legg til Pokémon", "plus", "primary") : `<p>Felles svakheter &nbsp; ${tags(shared) || "Ingen"}</p><div class="team">${chosen.map((r, i) => "<article><h3>" + ["Start", "Bytte", "Avslutter"][i] + "</h3>" + portrait(r.id) + "<strong>" + esc(p[r.id].name) + " · CP " + r.item.cp + "</strong>" + details(r) + "</article>").join("")}</div><p>Forslaget prioriterer PvP-poeng, CP, rask lading og utfyllende motstand. Raskeste lader starter, og den mest robuste av resten avslutter. Kampene er ikke simulert for dine IV-er.</p>`}</section>`;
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
    `<div>Data hentet ${new Date(data.updated).toLocaleString("nb")} · <a href="https://pvpoke.com/rankings/">PvPoke</a> · <a href="https://pokeapi.co/">PokéAPI</a> · <a href="https://github.com/bigfoott/ScrapedDuck">ScrapedDuck</a> / <a href="https://leekduck.com/">LeekDuck.com</a></div>${btn("share", "Del appen", "share-2")}`;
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
let draft, preview;
function editor(x = {}, note = "") {
  draft = { ...x };
  if (preview) URL.revokeObjectURL(preview);
  preview = x.image ? URL.createObjectURL(x.image) : "";
  show(
    title(
      "scan-line",
      x.image ? "Kontroller skanningen" : "Registrer Pokémon",
    ) +
      (preview
        ? `<details><summary>Vis skjermbildet</summary><img width="100%" src="${preview}"></details>`
        : "") +
      `<p>${note || "Velg art og fyll inn CP. IV er valgfritt."}</p><form>
 <label>Pokémon<input required id="species" autocomplete="off" list="speciesList" placeholder="Skriv navn og velg art" value="${esc(p[x.id]?.name)}"></label><datalist id="speciesList">${Object.values(
   p,
 )
   .map((a) => '<option value="' + esc(a.name) + '"></option>')
   .join("")}</datalist>
 <label>CP<input type="number" inputmode="numeric" min="10" max="9999" required id="cp" value="${x.cp || ""}"></label>
 <div class="flex">${["Angrep", "Forsvar", "HP"].map((t, i) => `<label>${t}<input type="number" inputmode="numeric" id="iv${i}" min="0" max="15" placeholder="0–15" value="${x.iv?.[i] ?? ""}"></label>`).join("")}</div>
 <div id="analysis"></div><button class="primary">Lagre i samlingen</button></form>`,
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
    id,
    cp: +$("#cp").value,
    iv: [0, 1, 2].map((i) =>
      $("#iv" + i).value === "" ? "" : +$("#iv" + i).value,
    ),
  };
  const out = $("#analysis");
  out.innerHTML = "";
  if (!id || !$("form").checkValidity()) return x;
  const c = best(x),
    r = index[c]?.[id];
  const evos = p[id].evo
    .flatMap((k) => [k, ...(p[k]?.evo || [])])
    .filter((k) => best({ id: k, cp: x.cp }))
    .map((k) => ({ id: k, cp: x.cp }))
    .sort((a, b) => rank(a) - rank(b));
  const e = evos[0];
  const advice =
    e && rank(e) < rank(x)
      ? "Vurder å utvikle til " +
        esc(p[e.id].name) +
        " for " +
        league(best(e)) +
        " (#" +
        rank(e) +
        "). Kontroller ny CP før utvikling."
      : r?.rank <= 100
        ? "Behold denne." +
          (x.cp < +c - 50
            ? " Vurder oppgradering innenfor ligaens CP-grense."
            : " Sjekk CP før oppgradering.")
        : "Vent med å bruke stjernestøv.";
  out.innerHTML = `<h3>IV ${iv(x) === null ? "ukjent" : iv(x) + " %"} · ${league(c)}</h3><p>${advice}</p><p>Rådet bygger på artens beste plassering innenfor CP-grensen. Lavt angrep kan være en fordel i CP-begrensede ligaer.</p>${r ? "<details><summary>Se analyse og angrep #" + r.rank + "</summary>" + details(r) + "</details>" : ""}`;
  return x;
}
async function scan(image) {
  show(
    title("scan-line", "Leser bildet lokalt …") +
      "<progress></progress><p>Bildet forlater ikke enheten.</p>",
  );
  const progress = $("progress");
  let worker;
  try {
    const img = await createImageBitmap(image);
    const canvas = document.createElement("canvas"),
      ctx = canvas.getContext("2d", { willReadFrequently: true });
    canvas.width = 600;
    canvas.height = Math.round((img.height * 600) / img.width);
    ctx.drawImage(img, 0, 0, 600, canvas.height);
    img.close();
    const detected = bars(ctx.getImageData(0, 0, 600, canvas.height));
    const path = (f) => new URL(f, document.baseURI).href;
    worker = await createWorker("eng", 1, {
      workerPath: path("worker.js"),
      corePath: path("core.wasm.js"),
      langPath: path(".").slice(0, -1),
      workerBlobURL: false,
    });
    await worker.setParameters({ tessedit_pageseg_mode: "11" });
    const {
      data: { text },
    } = await worker.recognize(canvas);
    const result = readText(text, p);
    if (!result.cp) {
      // Isolate the white CP label in the top part of the detail screen.
      const top = ctx.getImageData(
        120,
        0,
        360,
        Math.floor(canvas.height * 0.17),
      );
      for (let i = 0; i < top.data.length; i += 4) {
        const value = Math.min(...top.data.subarray(i, i + 3)) > 220 ? 0 : 255;
        top.data.fill(value, i, i + 3);
      }
      canvas.width = top.width;
      canvas.height = top.height;
      ctx.putImageData(top, 0, 0);
      const retry = await worker.recognize(canvas);
      result.cp = readText(retry.data.text, p).cp;
    }
    if (detected) result.iv = detected;
    if (modal.open && progress.isConnected)
      editor(
        { ...result, image },
        "Automatisk avlesning kan ta feil. Kontroller art, form, CP og IV mot bildet.",
      );
  } catch (err) {
    console.error(err);
    if (modal.open && progress.isConnected)
      editor({ image }, "Kunne ikke lese bildet. Fyll ut manuelt.");
  } finally {
    worker?.terminate();
  }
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
  if (e.target.form) assessment();
};
document.onchange = async (e) => {
  const { id, value, files } = e.target;
  if (id === "file" || id === "logo") {
    const f = files[0];
    e.target.value = "";
    if (!f) return;
    if (id === "file") return scan(f);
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

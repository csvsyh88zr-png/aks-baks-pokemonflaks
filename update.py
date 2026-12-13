import re, json, subprocess, datetime, pathlib, csv


def raw(path):
    return subprocess.check_output(
        [
            "curl",
            "-fsSL",
            "--retry",
            "3",
            "--max-time",
            "45",
            "https://raw.githubusercontent.com/" + path,
        ]
    ).decode()


def get(path):
    return json.loads(raw(path))


base = "pvpoke/pvpoke/master/src/data/"
g = get(base + "gamemaster.json")
pokemon = {
    p["speciesId"]: dict(
        name=p["speciesName"],
        stats=p["baseStats"],
        dex=p["dex"],
        types=[t for t in p["types"] if t != "none"],
        elite=p.get("eliteMoves", []),
        evo=p.get("family", {}).get("evolutions", []),
    )
    for p in g["pokemon"]
}
source = raw("pvpoke/pvpoke/master/src/js/pokemon/Pokemon.js")
multipliers = json.loads(re.search(r"var cpms = (\[[^\]]+\])", source)[1])[:99]
master = {
    x["templateId"]: x["data"]
    for x in get("PokeMiners/game_masters/master/latest/latest.json")
}
upgrade = master["POKEMON_UPGRADE_SETTINGS"]["pokemonUpgrades"]
assert len(multipliers) == 99 and upgrade["maxNormalUpgradeLevel"] == 50
assert len(upgrade["stardustCost"]) >= 49 and len(upgrade["xlCandyCost"]) == 10
assert all(
    abs(x - y) < 1e-6
    for x, y in zip(
        multipliers[::2], master["PLAYER_LEVEL_SETTINGS"]["playerLevel"]["cpMultiplier"]
    )
)


def key(name):
    return re.sub(
        "[^a-z0-9]", "", name.lower().removesuffix("_shadow").removesuffix("_normal")
    )


overrides = {
    int(m[1]): v["pokemonUpgrades"]
    for k, v in master.items()
    if (m := re.match(r"POKEMON_UPGRADE_OVERRIDE_SETTINGS_V(\d+)_", k))
    and "pokemonUpgrades" in v
}
branches = {}
for template, record in master.items():
    if "pokemonSettings" not in record:
        continue
    mon = record["pokemonSettings"]
    for branch in mon.get("evolutionBranch", []):
        if branch.get("evolution") and branch.get("candyCost"):
            pair = (
                key(mon.get("form") or mon["pokemonId"]),
                key(branch.get("form") or branch["evolution"]),
            )
            branches.setdefault(pair, set()).add(branch["candyCost"])
for name, mon in pokemon.items():
    mon["cost"] = {}
    for target in mon["evo"]:
        costs = branches.get((key(name), key(target)), set())
        if len(costs) == 1:
            mon["cost"][target] = next(iter(costs))
    special = overrides.get(mon["dex"])
    if special:
        mon["upgrade"] = special
moves = {
    m["moveId"]: {
        k: m.get(k)
        for k in ["name", "type", "power", "energy", "energyGain", "cooldown"]
    }
    for m in g["moves"]
}
leagues = {}
for cap in (1500, 2500, 10000):
    ranks = get(base + f"rankings/all/overall/rankings-{cap}.json")
    assert len(ranks) > 100
    rows = []
    for i, r in enumerate(ranks, 1):
        key = r["speciesId"]
        if (
            key not in pokemon
            or len(r["moveset"]) < 2
            or not all(m in moves for m in r["moveset"])
        ):
            continue
        rows.append(
            dict(
                id=key,
                rank=i,
                score=r["score"],
                bulk=round(r["stats"]["def"] * r["stats"]["hp"]),
                moves=r["moveset"],
                good=[o["opponent"] for o in r["matchups"]],
                bad=[o["opponent"] for o in r["counters"]],
            )
        )
    assert len(rows) > 0.9 * len(ranks)
    leagues[cap] = rows
types = "normal fighting flying poison ground rock bug ghost steel fire water grass electric psychic ice dragon dark fairy".split()
chart = {t: {} for t in types}
for r in csv.DictReader(
    raw("PokeAPI/pokeapi/master/data/v2/csv/type_efficacy.csv").splitlines()
):
    a, b, d = map(int, r.values())
    if max(a, b) <= 18:
        chart[types[a - 1]][types[b - 1]] = {0: -2, 50: -1, 100: 0, 200: 1}[d]
assert all(len(v) == 18 for v in chart.values())
duck = "bigfoott/ScrapedDuck/data/"
events = [
    {k: e[k] for k in ["name", "start", "end", "link", "eventType"]}
    for e in get(duck + "events.json")
    if e.get("start") and e["link"].startswith("https://leekduck.com/")
]
raids = [dict(name=r["name"], tier=r["tier"]) for r in get(duck + "raids.json")]
assert raids and events
data = dict(
    pokemon=pokemon,
    upgrade=upgrade,
    multipliers=multipliers,
    moves=moves,
    leagues=leagues,
    chart=chart,
    events=events,
    raids=raids,
    updated=datetime.datetime.now(datetime.timezone.utc).isoformat(),
)
pathlib.Path("public/data.json").write_text(json.dumps(data, separators=(",", ":")))

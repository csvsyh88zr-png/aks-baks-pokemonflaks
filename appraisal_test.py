"""Run with the local server used by browser_test.py. Images stay in memory."""

from urllib.request import urlopen
from shutil import which
from playwright.sync_api import sync_playwright

base = "https://raw.githubusercontent.com/hintbox/Pokemon-Go-Screenshots/8451d25cb6f35f774216dda79de84ea8e93dff3e/Pokemon%20and%20Encounters/Shiny%20Pokemon%20IV%20(%20"
examples = [
    ["Eevee", 715, 14, 12, 13, 104],
    ["Jigglypuff", 513, 11, 15, 13, 179],
    ["Mew", 1354, 10, 14, 11, 122],
    ["Mewtwo", 2931, 13, 13, 12, 150],
]
files = []
for name, *_ in examples:
    ext = "png" if name == "Mewtwo" else "jpg"
    files.append(
        dict(
            name=f"{name}.{ext}",
            mimeType="image/png" if ext == "png" else "image/jpeg",
            buffer=urlopen(base + name + "%20)%201." + ext, timeout=30).read(),
        )
    )
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=which("chromium"))
    t = b.new_page(viewport={"width": 360, "height": 780})
    errors = []
    t.on("pageerror", lambda e: errors.append(e))
    t.route("https://**/*", lambda r: r.abort())
    t.goto("http://localhost:3000")
    t.wait_for_selector("h1")
    t.set_input_files("#file", files)
    t.wait_for_selector(".batchItem", timeout=60000)
    rows = t.eval_on_selector_all(
        ".batchItem",
        'els=>els.map(e=>[...e.querySelectorAll(".species,.cp,.individual,.maxhp")].map(x=>x.value))',
    )
    assert rows == [list(map(str, x)) for x in examples], rows
    assert t.locator(".prediction").filter(has_text="Ikke bekreftet").count() == 4
    t.locator(".checkedIV").first.check()
    t.locator(".batchSave .primary").click()
    t.wait_for_selector(".entry")
    assert t.locator(".entry").filter(has_text="Bekreftet av deg").count() == 1
    t.locator(".entry .row").filter(has_text="Eevee").click()
    t.set_input_files("#appraisal", files[0])
    t.wait_for_selector("form", timeout=30000)
    assert t.input_value("#iv2") == "13"
    assert not t.is_checked(".checkedIV")
    assert t.evaluate(
        'document.querySelector("dialog").scrollWidth<=document.querySelector("dialog").clientWidth'
    )
    t.check(".checkedIV")
    t.click("form button")
    t.wait_for_selector(".entry")
    assert t.locator(".entry").count() == 4
    t.click('[data-do="manual"]')
    t.fill("#species", "Melmetal")
    t.fill("#cp", "1499")
    for i, v in enumerate([1, 15, 14]):
        t.fill("#iv" + str(i), str(v))
    assert t.locator(".promising").count() >= 1
    assert "IV-plass 1" in t.inner_text("#analysis")
    t.locator("#analysis summary").first.click()
    assert "Double Iron Bash" in t.locator("#analysis").text_content()
    assert not errors, errors
    print("OK")

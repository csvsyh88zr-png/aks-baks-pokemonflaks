"""End-to-end test against public game screenshots. No screenshots are committed."""

from urllib.request import urlopen
from shutil import which
from playwright.sync_api import sync_playwright

base = "https://raw.githubusercontent.com/WorkOfStan/pogo-storage-mapper/a09aa73d081f501f07bcf7496249c88d0162cdcf/example/list/2026-05-09%2022."
urls = [
    base + t + ".png"
    for t in ["54.19", "54.37", "54.59", "55.35", "55.43", "56.08", "57.07"]
]
urls.append(
    "https://raw.githubusercontent.com/hintbox/Pokemon-Go-Screenshots/8451d25cb6f35f774216dda79de84ea8e93dff3e/Pokemon%20and%20Encounters/Pokemon%20List%20Screen%20(1).jpg"
)
files = [
    dict(
        name=f"{i}.png" if i < 7 else "old.jpg",
        mimeType="image/png" if i < 7 else "image/jpeg",
        buffer=urlopen(url, timeout=30).read(),
    )
    for i, url in enumerate(urls)
]

# Manually checked labels in row-major order. Zero indicates clipped or hidden CP.
expected = [
    [58],
    [58, 1018, 706],
    [0, 0, 0, 1569],
    [58, 706, 290, 744, 878, 1569],
    [58, 1018, 706, 290, 744, 878, 1569, 958],
    [58, 1018, 706, 290, 744, 878, 1569, 958, 111, 568, 641, 880, 136, 811],
    [0, 0, 0, 878, 1569, 372, 958, 1298, 111, 509, 568, 641, 880, 136, 811, 0],
    [0, 0, 0, 577, 609, 587, 1979, 252, 365, 1165, 1182, 584, 2369, 553, 285],
]
names = {
    58: "Shuckle (Shadow)",
    1018: "Togetic",
    706: "Cranidos",
    290: "Squirtle",
    744: "Solrock",
    878: "Swanna",
    1569: "Sudowoodo",
    958: "Clefairy",
    111: "Ralts (Shadow)",
    568: "Nosepass",
    641: "Shellos",
    880: "Sudowoodo",
    136: "Nosepass",
    811: "Aron",
    372: "Ferroseed",
    1298: "Duraludon",
    509: "Pawniard",
}
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=which("chromium"))
    page = b.new_page(viewport=dict(width=390, height=844))
    errors = []
    page.on("pageerror", lambda e: errors.append(e))
    page.route("https://**/*", lambda r: r.abort())
    page.goto("http://localhost:3000")
    page.wait_for_selector("h1")
    page.set_input_files("#file", files)
    page.wait_for_selector(".batchItem", timeout=60000)
    rows = page.locator(".batchItem")
    found = rows.evaluate_all(
        """els=>els.map(e=>[e.querySelector('b').innerText,e.querySelector('.species').value,Number(e.querySelector('.cp').value)])"""
    )
    assert len(found) == 67
    i = 0
    for n, group in enumerate(expected, 1):
        for j, value in enumerate(group):
            label, name, cp = found[i]
            i += 1
            assert label == f"Bilde {n} · Rad {j//3+1} · Kolonne {j%3+1}", label
            assert cp == value, (label, cp, value)
            if n < 8 and cp and not (n == 7 and j >= 13):
                assert name == names[cp], (label, name)
    assert "Mulig duplikat" in rows.first.inner_text()
    assert page.locator(".batchSave .primary").is_disabled()
    page.click("#nextIssue")
    assert page.evaluate("document.activeElement.className") == "cp"
    rows.nth(4).locator(".cp").fill("58")
    page.click("#skip")
    assert "44 av 67" in page.inner_text("#summary")
    rows.first.locator("[type=checkbox]").uncheck()
    page.click(".batchSave .primary")
    page.wait_for_selector(".entry")
    assert page.locator(".entry").count() == 43
    assert page.locator(".entry").filter(has_text="IV ukjent").count() == 43
    assert page.locator(".entry").filter(has_text="Shuckle").count() == 5
    assert page.locator(".entry").filter(has_text="Sudowoodo").count() == 7
    assert page.locator(".overview button").count() == 3
    for cap in [1500, 2500, 10000]:
        page.click(f'[data-do="squad:{cap}"]')
        assert page.locator(f'[data-do="cap:{cap}"].active').count() == 1
        if cap == 10000:
            assert "1 av 3 ulike" in page.inner_text("main")
        else:
            assert page.locator("article").count() == 3
    page.reload()
    page.wait_for_selector("h1")
    page.set_input_files("#file", files[0])
    page.wait_for_selector(".batchItem", timeout=30000)
    assert "i samlingen" in rows.first.inner_text()
    assert not errors, errors
    print("OK")

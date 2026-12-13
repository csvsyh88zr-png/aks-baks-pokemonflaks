from io import BytesIO
from shutil import which
from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw, ImageFont

im = Image.new("RGB", (600, 1100), "white")
draw = ImageDraw.Draw(im)
for y, t in [
    (40, "CP 1450"),
    (440, "Pikachu"),
    (600, "Attack 12"),
    (700, "Defense 14"),
    (800, "HP 15"),
]:
    draw.text((210, y), t, font=ImageFont.truetype("DejaVuSans.ttf", 40), fill="black")
buf = BytesIO()
im.save(buf, format="PNG")
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=which("chromium"))
    t = b.new_page(viewport={"width": 1330, "height": 1000})
    errors = []
    t.on("pageerror", lambda e: errors.append(e))
    t.route("https://**/*", lambda r: r.abort())
    t.set_default_timeout(8000)
    t.goto("http://localhost:3000/")
    t.wait_for_selector("h1")
    assert t.evaluate("document.body.scrollWidth<=innerWidth")

    t.set_viewport_size({"width": 390, "height": 844})
    assert t.evaluate("document.body.scrollWidth<=innerWidth")
    t.set_input_files(
        "#file", dict(name="test.png", mimeType="image/png", buffer=buf.getvalue())
    )
    t.wait_for_selector("form", timeout=30000)
    assert t.eval_on_selector_all(
        "#species,#cp,#iv0,#iv1,#iv2", "els=>els.map(x=>x.value)"
    ) == [
        "Pikachu",
        "1450",
        "12",
        "14",
        "15",
    ]

    def click(act):
        t.locator('[data-do="' + act + '"]').first.click()

    def save():
        t.locator("form button").click()
        t.wait_for_selector("dialog", state="hidden")
        t.wait_for_selector("#order")

    assert t.input_value("#species") == "Pikachu"
    t.fill("#species", "Charizard")
    save()
    for n in ["Melmetal", "Mimikyu"]:
        click("manual")
        t.fill("#species", n)
        t.fill("#cp", "1490")
        save()
    click("page:2")
    assert t.locator("article").count() == 3
    for c in [2500, 10000, 1500]:
        click("cap:" + str(c))
    click("page:1")
    t.fill("#query", "Charizard")
    click("detail:charizard")
    assert "Elite TM" in t.inner_text("dialog")
    click("close")
    for v in ["Ladetid", "Tåleevne"]:
        t.select_option("#sort", v)
    click("page:4")
    for f in ["raid", "spotlight", "league", "community", "season", ""]:
        click("filter:" + f)
    click("theme")
    click("install")
    click("close")
    click("settings")
    t.set_input_files("#logo", "public/192.png")
    t.wait_for_selector("dialog", state="hidden")
    click("settings")
    click("resetLogo")
    click("page:3")
    for v in ["IV", "Liga", "PvP-rangering", "CP"]:
        t.select_option("#order", v)
    t.locator('[data-do^="heart:"]').first.click()
    t.wait_for_selector(".liked")
    click("fav")
    assert t.locator(".entry").count() == 1
    t.evaluate("navigator.serviceWorker.ready.then(()=>true)")
    t.context.set_offline(True)
    t.reload()
    t.wait_for_selector("h1")
    click("page:3")
    assert t.locator(".entry").count() == 3
    assert t.locator(".liked").count() == 1
    t.locator('[data-do^="edit:"]').first.click()
    t.fill("#cp", "1498")
    save()
    t.locator('[data-do^="remove:"]').first.click()
    t.locator('[data-do^="delete:"]').click()
    t.wait_for_selector("dialog", state="hidden")
    assert t.locator(".entry").count() == 2
    assert not errors, errors
    print("OK")

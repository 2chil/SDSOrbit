#!/usr/bin/env python3
"""SDSOrbit Pro E2E test (local static server + headless Chromium).

Covers the Gumroad Pro $19 integration:
  * static: PRODUCT_URL / PRODUCT_ID constants, Pro section, license modal, script order
  * free: Pro inactive; product library limited to 1 saved product; batch ZIP + logo gated
  * license modal: invalid key error, valid key (stubbed Gumroad verify) activates Pro,
    localStorage saved, masked key shown
  * Pro: unlimited saved products (save 2, load, delete); company logo on SDS PDF + GHS label
    (SVG preview <image>, SDS PDF image, label PDF image); batch ZIP (SDS + label + JSON per product)
  * deactivate: Pro off, label logo gone, library limit returns
  * zero page errors / console errors
"""
import asyncio
import functools
import http.server
import json
import pathlib
import sys
import threading
import warnings
import zipfile
from urllib.parse import parse_qs, quote

warnings.filterwarnings("ignore")
import fitz
from PIL import Image, ImageDraw
from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent   # site/
SHOTS = ROOT.parent / "screenshots"
OUT = ROOT.parent / "test-output"
SHOTS.mkdir(parents=True, exist_ok=True)
OUT.mkdir(parents=True, exist_ok=True)

PRODUCT_URL = "https://2chil.gumroad.com/l/sdsorbit-pro"
PRODUCT_ID = "JnQXCXl95q9DmYbrD6t5Ng=="

results = []
BUCKET = {"page_errors": [], "console_errors": [], "verify_requests": []}


def check(name, ok, detail=""):
    results.append((name, bool(ok), detail))
    print(("PASS " if ok else "FAIL ") + name + (f" — {detail}" if detail else ""), flush=True)


def attach(page):
    page.on("pageerror", lambda e: BUCKET["page_errors"].append(str(e)))
    page.on("console", lambda m: BUCKET["console_errors"].append(m.text) if m.type == "error" else None)


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def start_server():
    handler = functools.partial(QuietHandler, directory=str(ROOT))
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, srv.server_address[1]


def make_logo(path):
    img = Image.new("RGB", (240, 80), (120, 40, 20))
    d = ImageDraw.Draw(img)
    d.rectangle((10, 10, 230, 70), outline=(255, 220, 40), width=4)
    d.text((30, 30), "ACME CHEMICALS", fill=(255, 255, 255))
    img.save(path)
    return path


async def make_verify_route(route, request, valid_key):
    body = request.post_data or ""
    BUCKET["verify_requests"].append(body)
    q = parse_qs(body)
    key = (q.get("license_key") or [""])[0]
    pid = (q.get("product_id") or [""])[0]
    if key == valid_key and pid == PRODUCT_ID:
        await route.fulfill(status=200, content_type="application/json", body=json.dumps({
            "success": True,
            "purchase": {"email": "buyer@example.com", "product_id": PRODUCT_ID, "refunded": False, "chargebacked": False, "disputed": False}
        }))
    else:
        await route.fulfill(status=404, content_type="application/json", body=json.dumps({
            "success": False, "message": "That license does not exist for the provided product."
        }))


def pdf_images_text(path):
    doc = fitz.open(path)
    imgs = doc.get_page_images(0)
    txt = doc[0].get_text("text")
    doc.close()
    return imgs, txt


async def text(page, sel):
    return (await page.text_content(sel)) or ""


async def download_via(page, selector, dest_name):
    async with page.expect_download(timeout=60000) as dl:
        await page.click(selector)
    d = await dl.value
    path = OUT / dest_name
    await d.save_as(str(path))
    return d.suggested_filename, path


async def main():
    srv, port = start_server()
    base = f"http://127.0.0.1:{port}/"
    valid_key = "VALID-KEY-1234-ABCD"
    logo_path = make_logo(OUT / "sds-pro-logo-test.png")

    # ---------- static ----------
    idx = (ROOT / "index.html").read_text(encoding="utf-8")
    projs = (ROOT / "assets/pro.js").read_text(encoding="utf-8")
    check("static: index Pro section Gumroad URL", PRODUCT_URL in idx and "Buy SDSOrbit Pro — $19" in idx)
    check("static: index Activate license + modal", 'id="proActivateBtn"' in idx and 'id="proModal"' in idx and "Already bought? Activate license" in idx and "Activate license</button>" in idx)
    check("static: pro.js PRODUCT_ID matches Gumroad", f"'{PRODUCT_ID}'" in projs)
    check("static: pro.js PRODUCT_URL matches", f"'{PRODUCT_URL}'" in projs)
    check("static: Gumroad verify endpoint", "https://api.gumroad.com/v2/licenses/verify" in projs)
    check("static: JSON-LD paid offer $19", '"price": "19"' in idx and PRODUCT_URL in idx)
    check("static: no 'not on sale' / 'planned' left in index", "not on sale" not in idx and "planned" not in idx.lower())
    check("static: pro.js before app.js", idx.index('src="assets/pro.js"') < idx.index('src="assets/app.js"'))
    check("static: Pro library + logo cards present", 'id="proLibraryBlock"' in idx and 'id="proBrandBlock"' in idx and 'id="proBatchZipBtn"' in idx)

    async with async_playwright() as pw:
        browser = await pw.chromium.launch()
        ctx = await browser.new_context(viewport={"width": 1280, "height": 900}, accept_downloads=True)
        page = await ctx.new_page()
        attach(page)
        page.on("dialog", lambda d: asyncio.ensure_future(d.accept()))
        await ctx.route("https://api.gumroad.com/v2/licenses/verify", lambda route, request: make_verify_route(route, request, valid_key))
        await page.goto(base + "index.html", wait_until="load")
        await page.wait_for_selector("#progress-text")

        # ---------- free ----------
        check("free: pro inactive", await page.evaluate("window.SDSPro.isActive()") is False)
        check("free: proStateText inactive", "not active" in (await text(page, "#proStateText")))
        check("free: library hint mentions 1 slot", "1 product slot" in (await text(page, "#proLibraryHint")))
        await page.click("#load-sample")
        await page.wait_for_timeout(300)
        await page.fill("#proProductName", "Product One")
        await page.click("#proSaveProductBtn")
        await page.wait_for_timeout(200)
        check("free: first product saved (1 item)", await page.locator("#proProductList .pro-item").count() == 1)
        check("free: localStorage products = 1", await page.evaluate("JSON.parse(localStorage.getItem('sdsorbit_products_v1')||'[]').length") == 1)

        await page.fill("#proProductName", "Product Two")
        await page.click("#proSaveProductBtn")
        await page.wait_for_timeout(200)
        check("free: second save opens Pro modal", await page.is_visible("#proModal"))
        check("free: still 1 product", await page.evaluate("JSON.parse(localStorage.getItem('sdsorbit_products_v1')||'[]').length") == 1)
        await page.click("#btnProClose")
        await page.wait_for_timeout(150)

        await page.click("#proLogoBtn")
        await page.wait_for_timeout(200)
        check("free: logo button opens Pro modal", await page.is_visible("#proModal"))
        await page.click("#btnProClose")
        await page.wait_for_timeout(150)

        await page.click("#proBatchZipBtn")
        await page.wait_for_timeout(200)
        check("free: batch ZIP opens Pro modal", await page.is_visible("#proModal"))
        await page.click("#btnProClose")
        await page.wait_for_timeout(150)

        # ---------- license modal ----------
        await page.click("#proActivateBtn")
        await page.wait_for_timeout(200)
        check("modal: opens with license input", await page.is_visible("#licenseKeyInput"))
        await page.fill("#licenseKeyInput", "WRONG-KEY-0000-0000")
        await page.click("#btnActivate")
        await page.wait_for_timeout(400)
        status = await text(page, "#licenseStatus")
        check("modal: invalid key error", "recognized" in status, status)
        check("modal: request product_id + key + increment=false", len(BUCKET["verify_requests"]) == 1 and ("product_id=" + quote(PRODUCT_ID, safe="")) in BUCKET["verify_requests"][0] and "license_key=WRONG-KEY-0000-0000" in BUCKET["verify_requests"][0] and "increment_uses_count=false" in BUCKET["verify_requests"][0], str(BUCKET["verify_requests"][:1]))

        await page.fill("#licenseKeyInput", valid_key)
        await page.click("#btnActivate")
        await page.wait_for_timeout(500)
        check("activate: success", await page.evaluate("window.SDSPro.isActive()") is True and "unlocked" in (await text(page, "#licenseStatus")).lower())
        check("activate: body.pro-active + localStorage", await page.evaluate("document.body.classList.contains('pro-active')") and await page.evaluate("JSON.parse(localStorage.getItem('sdsorbit_pro_license')||'null')?.productId") == PRODUCT_ID)
        check("activate: masked key shown", "…" in (await text(page, "#proStateText")), await text(page, "#proStateText"))
        await page.screenshot(path=str(SHOTS / "e2e-pro-active.png"))
        await page.click("#btnProClose")
        await page.wait_for_timeout(150)

        # ---------- Pro: library ----------
        await page.fill("#proProductName", "Product Two")
        await page.click("#proSaveProductBtn")
        await page.wait_for_timeout(200)
        check("pro: second product saved (2 items)", await page.locator("#proProductList .pro-item").count() == 2)
        check("pro: library hint says unlimited", "unlimited" in (await text(page, "#proLibraryHint")).lower())

        # modify current product name, then load first saved (index 1)
        first_name = await page.input_value("#pf-productName")
        saved_first = await page.evaluate("JSON.parse(localStorage.getItem('sdsorbit_products_v1')||'[]')[1].state.product.productName")
        await page.fill("#pf-productName", "CHANGED NAME")
        await page.locator("#proProductList [data-prod-load]").nth(1).click()
        await page.wait_for_timeout(300)
        check("pro: load restores saved product", (await page.input_value("#pf-productName")) == saved_first, await page.input_value("#pf-productName"))
        await page.locator("#proProductList [data-prod-del]").nth(0).click()
        await page.wait_for_timeout(200)
        check("pro: delete removes saved product", await page.locator("#proProductList .pro-item").count() == 1)

        # ---------- Pro: logo on preview + PDFs ----------
        await page.set_input_files("#proLogoInput", str(logo_path))
        await page.wait_for_timeout(600)
        check("pro: logo preview visible", await page.is_visible("#proLogoPreview"))
        brand = await page.evaluate("JSON.parse(localStorage.getItem('sdsorbit_brand_v1')||'null')")
        check("pro: logo stored with dimensions", bool(brand) and str(brand.get("logo", "")).startswith("data:image/png;base64,") and brand.get("w") == 240 and brand.get("h") == 80, str(brand)[:80])
        check("pro: label preview SVG has logo image", await page.locator("#label-preview svg image").count() >= 1)

        await page.click("#tab-sections")
        await page.wait_for_timeout(150)
        fn, sds_path = await download_via(page, "#download-sds", "pro-sds-with-logo.pdf")
        simgs, stxt = pdf_images_text(sds_path)
        check("pro: SDS PDF embeds logo image", len(simgs) >= 1, str(len(simgs)))
        check("pro: SDS PDF text intact", "SAFETY DATA SHEET" in stxt and "SECTION 1" in stxt.upper())

        await page.click("#tab-label")
        await page.wait_for_timeout(150)
        fnl, lab_path = await download_via(page, "#download-label", "pro-label-with-logo.pdf")
        limgs, ltxt = pdf_images_text(lab_path)
        check("pro: label PDF embeds logo image", len(limgs) >= 1, str(len(limgs)))

        # ---------- Pro: batch ZIP ----------
        await page.click("#tab-product")
        await page.wait_for_timeout(150)
        await page.fill("#pf-productName", "Product Two")
        await page.fill("#proProductName", "Product Two")
        await page.click("#proSaveProductBtn")
        await page.wait_for_timeout(200)
        check("pro: library has 2 products for batch", await page.locator("#proProductList .pro-item").count() == 2)
        fnz, zpath = await download_via(page, "#proBatchZipBtn", "pro-products.zip")
        check("pro: batch zip filename", fnz == "sdsorbit-products.zip", fnz)
        zf = zipfile.ZipFile(zpath)
        names = zf.namelist()
        check("pro: zip has 2x(SDS + label + JSON) + manifest", len([n for n in names if n.endswith("-sds-draft.pdf")]) == 2 and len([n for n in names if n.endswith("-ghs-label.pdf")]) == 2 and len([n for n in names if n.endswith(".json")]) == 2 and "manifest.txt" in names, str(names))
        d1 = fitz.open(stream=zf.read([n for n in names if n.endswith("-sds-draft.pdf")][0]), filetype="pdf")
        t1 = "".join(pg.get_text("text") for pg in d1)
        d1.close()
        check("pro: batch SDS PDF parses with sections", "SAFETY DATA SHEET" in t1 and "SECTION 16" in t1.upper())
        j = json.loads(zf.read([n for n in names if n.endswith(".json")][0]).decode("utf-8"))
        check("pro: batch JSON is SDSOrbit state", j.get("app") == "SDSOrbit" and "product" in j)
        man = zf.read("manifest.txt").decode("utf-8")
        check("pro: manifest lists products", "Product One" in man and "Product Two" in man)
        zf.close()
        check("pro: current state restored after batch", (await page.input_value("#pf-productName")) == "Product Two", await page.input_value("#pf-productName"))

        # ---------- deactivate ----------
        await page.click("#proActivateBtn")
        await page.wait_for_timeout(200)
        check("deactivate: active panel shown", await page.is_visible("#btnDeactivate"))
        await page.click("#btnDeactivate")
        await page.wait_for_timeout(200)
        check("deactivate: Pro inactive + storage cleared", await page.evaluate("window.SDSPro.isActive()") is False and await page.evaluate("localStorage.getItem('sdsorbit_pro_license')") is None)
        check("deactivate: label preview logo removed", await page.locator("#label-preview svg image").count() == 0)
        await page.click("#btnProClose")
        await page.wait_for_timeout(150)

        await page.click("#proBatchZipBtn")
        await page.wait_for_timeout(200)
        check("deactivate: batch ZIP opens Pro modal again", await page.is_visible("#proModal"))
        await page.click("#btnProClose")

        # reactivate + reload persistence
        await page.click("#proActivateBtn")
        await page.fill("#licenseKeyInput", valid_key)
        await page.click("#btnActivate")
        await page.wait_for_timeout(400)
        await page.reload(wait_until="load")
        await page.wait_for_selector("#progress-text")
        check("reload: Pro persists", await page.evaluate("window.SDSPro.isActive()") is True)
        check("reload: products persist", await page.locator("#proProductList .pro-item").count() == 2)
        check("reload: label logo persists (Pro)", await page.locator("#label-preview svg image").count() >= 1)

        left = [m for m in BUCKET["console_errors"] if "404" not in m]
        check("zero page errors", not BUCKET["page_errors"], str(BUCKET["page_errors"][:3]))
        check("zero console errors (stubbed 404 allowed)", not left, str(left[:3]))
        await ctx.close()
        await browser.close()

    srv.shutdown()
    passed = sum(1 for r in results if r[1])
    print(f"\nSDS PRO E2E SUMMARY: {passed}/{len(results)} checks passed")
    fails = [r for r in results if not r[1]]
    for name, _, detail in fails:
        print("FAILED:", name, "—", detail)
    return 0 if not fails else 1


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))

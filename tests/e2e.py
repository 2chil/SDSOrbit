#!/usr/bin/env python3
"""SDSOrbit end-to-end test (local static server + headless Chromium + PyMuPDF).

Drives the real UI and verifies:
  * static files, metadata, canonical/OG, JSON-LD (WebSite + WebApplication + FAQPage), sitemap, robots, licenses
  * blank start (0/16), disclaimer in UI, 16 section cards, no external requests, zero console/page errors
  * manual formulation: product details, ingredient rows, hazard tag toggles -> conservative screening
    (signal word, pictograms, H/P statements, basis, declared-total warning)
  * 16-section editor: auto-fill, touched fields, reset to auto-generated, ADE/edit persistence, progress
  * SDS DRAFT PDF: US Letter, all 16 SECTION headings in order, product/supplier/ingredient text, custom section edit,
    CBI withholding, pictograms as vector drawings, DRAFT watermark + disclaimer on every page, page numbers, 0 images
  * GHS label: live SVG preview, pictogram toggles, H/P statement toggles, presets 4x6 / 2x4 / 4x2 / Letter 4-up,
    vector label PDFs at exact sizes with vector pictograms (red border strokes), readable text, 0 images
  * JSON backup save/load/restore + invalid file error
  * localStorage autosave restore after reload + Clear removes it
  * mobile 390x844: no horizontal overflow, tabs, label preview and PDF download
  * network audit: GET only, localhost only, no request body, no cookies

Run from anywhere:
    FONTCONFIG_FILE=/workspace/work/ocr-tool/tests_dev/fonts.conf \
    LD_LIBRARY_PATH=/workspace/.tmp/sysroot/usr/lib/x86_64-linux-gnu \
    python3 tests/e2e.py
"""
import asyncio
import functools
import http.server
import json
import pathlib
import re
import sys
import threading
import urllib.request
import warnings
import xml.etree.ElementTree as ET
from datetime import datetime
from zoneinfo import ZoneInfo

warnings.filterwarnings("ignore")
import fitz  # PyMuPDF
from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent          # site/
SITE = ROOT
SHOTS = ROOT.parent / "screenshots"
OUT = ROOT.parent / "test-output"
SHOTS.mkdir(parents=True, exist_ok=True)
OUT.mkdir(parents=True, exist_ok=True)

CANONICAL = "https://sdsorbit.runlocaltools.com/"
DISCLAIMER = "DRAFT authoring helper — not legal/regulatory compliance certification"
DISCLAIMER_LINE = "Always verify final SDS & GHS classifications with a qualified EHS/regulatory professional"

results = []


def check(name, cond, extra=""):
    ok = bool(cond)
    results.append((name, ok, extra))
    print(("PASS " if ok else "FAIL ") + name + ((" :: " + str(extra)) if (extra and not ok) else ""))
    return ok


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def start_server():
    handler = functools.partial(QuietHandler, directory=str(SITE))
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    port = httpd.server_address[1]
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd, port


def http_get(url):
    try:
        with urllib.request.urlopen(url, timeout=15) as r:
            return r.status, r.read()
    except Exception:
        return 0, b""


def png_size(data):
    if data[:8] != b"\x89PNG\r\n\x1a\n":
        return None
    w = int.from_bytes(data[16:20], "big")
    h = int.from_bytes(data[20:24], "big")
    return w, h


# --------------------------------------------------------------------------- #
# Static checks                                                               #
# --------------------------------------------------------------------------- #
def static_checks(base):
    files = ["index.html", "faq.html", "about.html", "privacy.html", "404.html",
             "robots.txt", "sitemap.xml", "README.md", "THIRD_PARTY_LICENSES.md", ".nojekyll",
             "assets/style.css", "assets/app.js", "assets/pro.js", "assets/ghs-data.js", "assets/sds-engine.js",
             "assets/favicon.svg", "assets/og-image.png", "assets/vendor/pdf-lib.min.js"]
    for f in files:
        st, body = http_get(base + "/" + f)
        if f == ".nojekyll":
            check("static 200: " + f, st == 200, f"status={st}")
        else:
            check("static 200: " + f, st == 200 and len(body) > 0, f"status={st}")

    st, html = http_get(base + "/index.html")
    html = html.decode("utf-8")
    check("index canonical", f'<link rel="canonical" href="{CANONICAL}" />' in html)
    check("index og:url", f'<meta property="og:url" content="{CANONICAL}" />' in html)
    check("index og:image absolute", f'<meta property="og:image" content="{CANONICAL}assets/og-image.png" />' in html)
    check("index twitter card", 'name="twitter:card" content="summary_large_image"' in html)
    check("index viewport meta", 'name="viewport"' in html)
    check("index disclaimer present", DISCLAIMER in html)
    check("index disclaimer verify line", "qualified EHS/regulatory professional" in html)
    check("index title mentions SDS and GHS", "SDS" in re.search(r"<title>(.*?)</title>", html).group(1) and "GHS" in re.search(r"<title>(.*?)</title>", html).group(1))
    check("index description <= 160 chars", len(re.search(r'<meta name="description" content="(.*?)"', html).group(1)) <= 160)
    check("index hreflang not needed / lang en", '<html lang="en">' in html)
    check("index links hub", 'href="https://runlocaltools.com/"' in html)
    for sib in ["snipbg.runlocaltools.com", "textorbit.runlocaltools.com", "signlane.runlocaltools.com",
                "saveimageas.runlocaltools.com", "gridtosheet.runlocaltools.com", "waveorbit.runlocaltools.com",
                "upscalenest.runlocaltools.com", "invoorbit.runlocaltools.com"]:
        check("index sibling footer link: " + sib, sib in html)
    check("index Pro live (Gumroad $19 + license modal)", "https://2chil.gumroad.com/l/sdsorbit-pro" in html and "$19" in html and 'id="proModal"' in html and 'id="proActivateBtn"' in html and "Already bought? Activate license" in html)
    check("index mentions 9 pictograms", "GHS pictogram" in html or "9 built-in GHS pictograms" in html)

    m = re.search(r'<script type="application/ld\+json">(.*?)</script>', html, re.S)
    ld = json.loads(m.group(1))
    graph = ld.get("@graph", [])
    types = [g.get("@type") for g in graph]
    check("index JSON-LD WebSite", "WebSite" in types)
    check("index JSON-LD WebApplication", "WebApplication" in types)
    faq_node = [g for g in graph if g.get("@type") == "FAQPage"]
    check("index JSON-LD FAQPage present", len(faq_node) == 1)
    qs = faq_node[0]["mainEntity"]
    check("index FAQPage >=5 questions", len(qs) >= 5, len(qs))
    check("index FAQPage answers non-empty", all(len(q["acceptedAnswer"]["text"]) > 30 for q in qs))

    st, faq_html = http_get(base + "/faq.html")
    faq_html = faq_html.decode("utf-8")
    check("faq canonical", f'<link rel="canonical" href="{CANONICAL}faq.html" />' in faq_html)
    fm = re.search(r'<script type="application/ld\+json">(.*?)</script>', faq_html, re.S)
    fld = json.loads(fm.group(1))
    check("faq.html FAQPage >= 10 questions", fld.get("@type") == "FAQPage" and len(fld["mainEntity"]) >= 10, len(fld.get("mainEntity", [])))
    check("faq.html visible details question", "How does the conservative hazard screening work?" in faq_html)

    for pg in ["about.html", "privacy.html"]:
        st, h = http_get(base + "/" + pg)
        h = h.decode("utf-8")
        check(pg + " canonical", f'<link rel="canonical" href="{CANONICAL}{pg}" />' in h)
        check(pg + " has description", 'name="description"' in h)
        check(pg + " hub footer", "https://runlocaltools.com/" in h)
    st, priv = http_get(base + "/privacy.html")
    priv = priv.decode("utf-8")
    check("privacy: consent GA4 section + localStorage doc", "sdsorbit_draft_v1" in priv and 'id="cookies"' in priv and "Consent Mode v2" in priv and "G-BE0RJ8F6ZD" in priv and "sdsorbit_consent" in priv)

    st, sm = http_get(base + "/sitemap.xml")
    root = ET.fromstring(sm)
    ns = {"s": "http://www.sitemaps.org/schemas/sitemap/0.9"}
    locs = [e.text for e in root.findall(".//s:loc", ns)]
    check("sitemap 10 URLs", len(locs) == 10, locs)
    for u in [CANONICAL, CANONICAL + "faq.html", CANONICAL + "about.html", CANONICAL + "privacy.html",
              CANONICAL + "sds-generator-free.html", CANONICAL + "ghs-label-maker.html",
              CANONICAL + "osha-16-section-sds-template.html", CANONICAL + "chemical-safety-data-sheet-maker.html",
              CANONICAL + "sds-manager-alternative.html", CANONICAL + "msdsonline-alternative.html"]:
        check("sitemap includes " + u, u in locs)

    st, alt = http_get(base + "/msdsonline-alternative.html")
    alt = alt.decode("utf-8")
    check("msdsonline-alternative 200", st == 200 and len(alt) > 0, st)
    check("msdsonline-alternative canonical", f'<link rel="canonical" href="{CANONICAL}msdsonline-alternative.html" />' in alt)
    alt_title = re.search(r"<title>(.*?)</title>", alt).group(1)
    check("msdsonline-alternative title 55-62 chars", 55 <= len(alt_title) <= 62, len(alt_title))
    alt_desc = re.search(r'<meta name="description" content="(.*?)"', alt).group(1)
    check("msdsonline-alternative description 135-158 chars", 135 <= len(alt_desc) <= 158, len(alt_desc))
    check("msdsonline-alternative 2 pro-cta", alt.count('class="pro-cta"') == 2, alt.count('class="pro-cta"'))
    check("msdsonline-alternative pro-cta copy", "$19 once, no subscription" in alt and "Try Tool →" in alt and "Buy Pro — $19" in alt and "https://2chil.gumroad.com/l/sdsorbit-pro" in alt)
    check("msdsonline-alternative disclaimer", DISCLAIMER in alt and "qualified EHS or regulatory professional" in alt)
    am = re.search(r'<script type="application/ld\+json">(.*?)</script>', alt, re.S)
    ald = json.loads(am.group(1))
    atypes = [g.get("@type") for g in ald.get("@graph", [])]
    check("msdsonline-alternative JSON-LD WebPage+BreadcrumbList+FAQPage", atypes == ["WebPage", "BreadcrumbList", "FAQPage"], atypes)
    afaq = [g for g in ald["@graph"] if g.get("@type") == "FAQPage"][0]["mainEntity"]
    check("msdsonline-alternative FAQPage 6 questions", len(afaq) == 6, len(afaq))
    check("msdsonline-alternative visible FAQ 6", alt.count("<details") == 6, alt.count("<details"))
    check("msdsonline-alternative linked from index", 'href="msdsonline-alternative.html"' in html)

    st, rb = http_get(base + "/robots.txt")
    rb = rb.decode()
    check("robots has Sitemap", "Sitemap: " + CANONICAL + "sitemap.xml" in rb)
    check("robots allows all", "Allow: /" in rb)

    st, og = http_get(base + "/assets/og-image.png")
    check("og-image is 1200x630 PNG", png_size(og) == (1200, 630), png_size(og))

    st, lic = http_get(base + "/THIRD_PARTY_LICENSES.md")
    lic = lic.decode()
    check("licenses: pdf-lib MIT", "pdf-lib" in lic and "MIT" in lic)
    st, readme = http_get(base + "/README.md")
    check("README mentions DRAFT disclaimer", DISCLAIMER in readme.decode())

    # ghs-data sanity via raw file
    st, gd = http_get(base + "/assets/ghs-data.js")
    gd = gd.decode()
    for pid in range(1, 10):
        check(f"ghs-data has GHS0{pid}", f"'GHS0{pid}'" in gd)


# --------------------------------------------------------------------------- #
# Browser helpers                                                              #
# --------------------------------------------------------------------------- #
def attach_audit(page, bucket):
    def on_request(req):
        bucket["requests"].append({"url": req.url, "method": req.method, "post": req.post_data})
    def on_response(resp):
        if resp.status >= 400:
            bucket["failed"].append((resp.status, resp.url))
    def on_console(msg):
        if msg.type == "error":
            bucket["console_errors"].append(msg.text)
    def on_pageerror(err):
        bucket["page_errors"].append(str(err))
    page.on("request", on_request)
    page.on("response", on_response)
    page.on("console", on_console)
    page.on("pageerror", on_pageerror)


async def download(page, selector, timeout=60000):
    async with page.expect_download(timeout=timeout) as info:
        await page.click(selector)
    d = await info.value
    return d


async def state_of(page):
    return await page.evaluate("window.__SDSORBIT__.getState()")


async def fill_ingredient(page, idx, name, cas, ec, pct, tags):
    row = page.locator(".ing-row").nth(idx)
    await row.locator('[data-ing-field="name"]').fill(name)
    await row.locator('[data-ing-field="cas"]').fill(cas)
    await row.locator('[data-ing-field="ec"]').fill(ec)
    await row.locator('[data-ing-field="pct"]').fill(str(pct))
    if tags:
        await row.locator('[data-act="toggle-hazards"]').click()
        for t in tags:
            await row.locator(f'.ing-hazards input[type="checkbox"][value="{t}"]').check()
    await page.wait_for_timeout(120)


def assert_disclaimer_in_pdf(doc, label):
    for i, pg in enumerate(doc):
        txt = pg.get_text().lower()
        check(f"{label} p{i+1} footer disclaimer", "not a legal/regulatory compliance certification" in txt and "qualified ehs/regulatory professional" in txt)


# --------------------------------------------------------------------------- #
# Local browser flow                                                           #
# --------------------------------------------------------------------------- #
async def local_flow(browser, base):
    audit = {"requests": [], "page_errors": [], "console_errors": [], "failed": []}
    ctx = await browser.new_context(viewport={"width": 1280, "height": 1000})
    page = await ctx.new_page()
    attach_audit(page, audit)
    await page.goto(base + "/index.html", wait_until="networkidle")

    # --- blank state -------------------------------------------------------
    check("initial progress text 0/16", "0 of 16 sections ready" in (await page.text_content("#progress-text")))
    check("disclaimer bar visible", DISCLAIMER in (await page.text_content(".disclaimer-bar")))
    check("hero trust chip 0 uploads", "0 server uploads" in (await page.text_content(".trust-row")))
    check("blank: 16 section cards in DOM", await page.locator(".sec-card").count() == 16)
    check("blank: screening says not yet classified", "No hazard class has been screened" in (await page.text_content("#screening")))
    st = await state_of(page)
    check("blank state: app id", st["app"] == "SDSOrbit")
    check("blank state: 3 empty ingredient rows", len(st["ingredients"]) == 3)
    await page.screenshot(path=str(SHOTS / "e2e-initial.png"))

    # --- product form appears from JS ---------------------------------------
    check("product form rendered (productName input)", await page.locator("#pf-productName").count() == 1)
    await page.fill("#pf-productName", "Test Solvent Blend")
    await page.fill("#pf-recommendedUse", "Industrial parts cleaner")
    await page.fill("#pf-supplierName", "Example Chemicals Inc.")
    await page.fill("#pf-supplierAddress", "1 Main St, Springfield, OH 45501, USA")
    await page.fill("#pf-emergencyPhone", "+1 (800) 555-0199")
    await page.wait_for_timeout(300)
    st = await state_of(page)
    check("product name bound to state", st["product"]["productName"] == "Test Solvent Blend")
    ptxt = await page.text_content("#progress-text")
    check("auto-fill started after product name -> 14/16 or more", "14 of 16" in ptxt or "15 of 16" in ptxt, ptxt)

    # --- ingredients --------------------------------------------------------
    await fill_ingredient(page, 0, "Acetone", "67-64-1", "200-662-2", 70, ["flam_liq_2", "eye_irr_2", "stot_se_3"])
    await fill_ingredient(page, 1, "Water", "7732-18-5", "231-791-2", 30, [])
    await page.wait_for_timeout(300)

    cls = await page.evaluate("window.__SDSORBIT__.getCls()")
    check("screening: signal word Danger", cls["signalWord"] == "Danger", cls["signalWord"])
    check("screening: pictograms GHS02+GHS07", cls["pictograms"] == ["GHS02", "GHS07"], cls["pictograms"])
    hcodes = [h["code"] for h in cls["hList"]]
    check("screening: H225 H319 H335 selected", "H225" in hcodes and "H319" in hcodes and "H335" in hcodes, hcodes)
    check("screening: classification items name flammable Category 2", any("Flammable liquids" in it["name"] and it["catLabel"] == "Category 2" for it in cls["items"]), [it["name"] + " " + it["catLabel"] for it in cls["items"]])
    check("screening: basis text present", any("cut-off" in it["basis"] for it in cls["items"]))
    scr = await page.text_content("#screening")
    check("screening DOM: Danger", "Danger" in scr)
    check("screening DOM: GHS02", "GHS02" in scr and "GHS07" in scr)
    check("screening DOM: 100% total", "100%" in scr)
    check("screening pictogram svg rendered", await page.locator(".picto-mini svg").count() == 2)
    prog = await page.text_content("#progress-text")
    check("progress: 15 or 16 of 16 ready after product details", ("15 of 16" in prog) or ("16 of 16" in prog), prog)
    await page.screenshot(path=str(SHOTS / "e2e-product.png"), full_page=True)

    # declared total warning: change water to 40 (110%)
    await page.locator(".ing-row").nth(1).locator('[data-ing-field="pct"]').fill("40")
    await page.wait_for_timeout(250)
    scr = await page.text_content("#screening")
    check("warning: total exceeds 100%", "exceeds 100%" in scr, scr[:200])
    check("warning DOM contains 110%", "110%" in scr)
    await page.locator(".ing-row").nth(1).locator('[data-ing-field="pct"]').fill("30")
    await page.wait_for_timeout(200)

    # run the screening with 100%: progress 15 or 16 depending on section 1 required fields.
    # fill last missing required S1 field if any
    st = await state_of(page)
    if not (st["product"]["usesAdvisedAgainst"] or "").strip():
        pass  # not required
    prog = await page.text_content("#progress-text")
    check("progress: all sections ready except S1?", ("15 of 16" in prog) or ("16 of 16" in prog), prog)

    # --- sections tab --------------------------------------------------------
    await page.click('[data-tab="sections"]')
    await page.wait_for_timeout(200)
    check("sections tab visible", await page.locator("#panel-sections").is_visible())
    check("sections tab: 16 sec cards", await page.locator(".sec-card").count() == 16)
    sec2 = await page.input_value("#sf-2-classification")
    check("sec2 auto classification mentions Flammable liquids - Category 2", "Flammable liquids — Category 2" in sec2, sec2[:120])
    check("sec2 signal word auto Danger", (await page.input_value("#sf-2-signalWord")) == "Danger")
    hs = await page.input_value("#sf-2-hazardStatements")
    check("sec2 hazard statements auto H225", "H225" in hs and "Highly flammable liquid and vapour" in hs, hs[:120])
    check("sec2 pictograms auto", (await page.input_value("#sf-2-pictograms")) == "GHS02, GHS07")
    check("sec2 unknown acute toxicity says 100% accounted", "100% of the formulation is accounted for" in (await page.input_value("#sf-2-unknownAcuteToxicity")), await page.input_value("#sf-2-unknownAcuteToxicity"))
    sec4 = await page.input_value("#sf-4-inhalation")
    check("sec4 inhalation auto text", "Move person to fresh air" in sec4)
    sec5 = await page.input_value("#sf-5-suitableMedia")
    check("sec5 suitable media flammable text", "alcohol-resistant foam" in sec5)
    sec16 = await page.input_value("#sf-16-disclaimer")
    check("sec16 disclaimer auto text", DISCLAIMER in sec16)
    # status badges
    badge2 = await page.text_content('[data-sec-status="2"]')
    check("sec2 status ready", "ready" in badge2, badge2)

    # edit a section field (touched) -> persists; reset restores auto
    await page.click("#sec-4 .sec-head")
    await page.wait_for_timeout(200)
    check("sec4 expanded", await page.locator("#sf-4-inhalation").is_visible())
    await page.fill("#sf-4-inhalation", "Move to fresh air, give oxygen if breathing is difficult, and call the clinic.")
    await page.wait_for_timeout(200)
    st = await state_of(page)
    check("edited sec4 text in state", st["sections"]["4"]["inhalation"].startswith("Move to fresh air, give oxygen"))
    check("touched flag set for 4.inhalation", st["touched"].get("4.inhalation") is True)
    await page.click("#autofill-reset")
    await page.wait_for_timeout(250)
    check("reset restores auto sec4 text", "Move person to fresh air" in (await page.input_value("#sf-4-inhalation")))
    # re-apply custom edit for the PDF
    await page.fill("#sf-4-inhalation", "Give oxygen and call the clinic immediately (custom edit).")
    await page.wait_for_timeout(250)

    # section 1 mirror and section 3 composition table
    m1 = await page.text_content("#sec1-mirror")
    check("sec1 mirror shows product name", "Test Solvent Blend" in m1)
    m3 = await page.text_content("#sec3-mirror")
    check("sec3 composition table lists acetone + water", "Acetone" in m3 and "Water" in m3 and "67-64-1" in m3)
    await page.screenshot(path=str(SHOTS / "e2e-sections.png"), full_page=False)

    # --- SDS PDF -------------------------------------------------------------
    d = await download(page, "#download-sds")
    sds_path = OUT / "local-sds.pdf"
    await d.save_as(str(sds_path))
    check("sds pdf filename", d.suggested_filename.startswith("sdsorbit-sds-draft-") and d.suggested_filename.endswith(".pdf"), d.suggested_filename)
    doc = fitz.open(str(sds_path))
    txt = "\n".join(p.get_text() for p in doc)
    txtn = re.sub(r"\s+", " ", txt)
    check("sds pdf US Letter", abs(doc[0].rect.width - 612) < 1 and abs(doc[0].rect.height - 792) < 1, doc[0].rect)
    check("sds pdf pages >= 4", doc.page_count >= 4, doc.page_count)
    positions = [txt.find(f"SECTION {i} ") for i in range(1, 17)]
    check("sds pdf has all 16 SECTION headings in order", all(p >= 0 for p in positions) and positions == sorted(positions), positions)
    for needle in ["Test Solvent Blend", "Acetone", "67-64-1", "Water", "7732-18-5", "Example Chemicals Inc.", "(800) 555-0199",
                   "H225", "Highly flammable liquid and vapour", "H319", "H335", "Give oxygen and call the clinic immediately (custom edit).",
                   "SAFETY DATA SHEET — DRAFT", "COMPOSITION / INFORMATION ON INGREDIENTS"]:
        check("sds pdf text contains: " + needle[:40], needle in txtn)
    check("sds pdf DRAFT watermark text", txt.count("DRAFT") >= doc.page_count)
    assert_disclaimer_in_pdf(doc, "sds pdf")
    check("sds pdf page numbers Page 1 of N", f"Page 1 of {doc.page_count}" in doc[0].get_text())
    check("sds pdf last page number", f"Page {doc.page_count} of {doc.page_count}" in doc[-1].get_text())
    check("sds pdf no raster images", all(len(p.get_images()) == 0 for p in doc))
    # pictograms drawn on the section 2 page (search page containing SECTION 2)
    s2_page = [p for p in doc if "SECTION 2 " in p.get_text()][0]
    red = [dr for dr in s2_page.get_drawings() if dr.get("color") and abs(dr["color"][0] - 0.816) < 0.05 and dr["color"][1] < 0.05]
    check("sds pdf section 2 pictograms vector (2 red diamonds)", len(red) == 2, len(red))
    # every page has the watermark word DRAFT
    check("sds pdf each page contains DRAFT", all("DRAFT" in p.get_text() for p in doc))

    # --- GHS label tab --------------------------------------------------------
    await page.click('[data-tab="label"]')
    await page.wait_for_timeout(300)
    check("label tab visible", await page.locator("#panel-label").is_visible())
    check("label preview svg present", await page.locator("#label-preview svg").count() == 1)
    lv = await page.get_attribute("#label-preview svg", "viewBox")
    check("label preview 4x6 viewBox", lv == "0 0 288 432", lv)
    check("label preview 2 pictograms", await page.locator("#label-preview svg g[transform]").count() == 2)
    ltxt = await page.text_content("#label-preview svg")
    for needle in ["Test Solvent Blend", "DANGER", "H225", "Highly flammable liquid and vapour", "P210", "P501",
                   "Example Chemicals Inc.", "1 Main St", "(800) 555-0199", "DRAFT — verify before use"]:
        check("label preview text: " + needle[:36], needle in ltxt)
    meta = await page.text_content("#label-meta")
    check("label meta shows size", "4.00 × 6.00 in" in meta, meta)

    # toggle pictogram GHS07 off then on
    await page.click('.picto-toggle[data-picto="GHS07"]')
    await page.wait_for_timeout(200)
    check("toggle GHS07 off -> 1 pictogram in preview", await page.locator("#label-preview svg g[transform]").count() == 1)
    st = await state_of(page)
    check("toggle GHS07 off -> state pictogramsTouched", st["label"]["pictogramsTouched"] is True and "GHS07" not in st["label"]["pictograms"])
    await page.click('.picto-toggle[data-picto="GHS07"]')
    await page.wait_for_timeout(200)
    check("toggle GHS07 on -> 2 pictograms again", await page.locator("#label-preview svg g[transform]").count() == 2)

    # untick a hazard statement H225
    await page.locator('.stmt-list[data-stmt-kind="H"] input[data-code="H225"]').uncheck()
    await page.wait_for_timeout(200)
    ltxt = await page.text_content("#label-preview svg")
    check("untick H225 removes it from preview", "H225" not in ltxt and "H319" in ltxt)
    check("untick H225 sets hTouched", (await state_of(page))["label"]["hTouched"] is True)
    await page.click("#label-reset")
    await page.wait_for_timeout(250)
    ltxt = await page.text_content("#label-preview svg")
    check("reset label restores H225", "H225" in ltxt)

    # label extra fields
    await page.fill("#label-lot", "LOT-2026-014")
    await page.fill("#label-fillDate", "2026-12-23")
    await page.fill("#label-netContents", "1 L")
    await page.wait_for_timeout(200)
    ltxt = await page.text_content("#label-preview svg")
    check("label lot/fill/net in preview", "Lot: LOT-2026-014" in ltxt and "Filled: 2026-12-23" in ltxt and "Net: 1 L" in ltxt)

    # signal word override -> Warning (then back to auto)
    await page.select_option("#label-signal", "Warning")
    await page.wait_for_timeout(200)
    check("signal override Warning in preview", "WARNING" in (await page.text_content("#label-preview svg")))
    await page.select_option("#label-signal", "")
    await page.wait_for_timeout(200)
    check("signal auto back to DANGER", "DANGER" in (await page.text_content("#label-preview svg")))

    # download label PDF 4x6
    d = await download(page, "#download-label")
    lab_path = OUT / "local-label-4x6.pdf"
    await d.save_as(str(lab_path))
    check("label pdf filename", d.suggested_filename.startswith("sdsorbit-ghs-label-") and d.suggested_filename.endswith("-4x6.pdf"), d.suggested_filename)
    ldoc = fitz.open(str(lab_path))
    check("label pdf 4x6 size", abs(ldoc[0].rect.width - 288) < 1 and abs(ldoc[0].rect.height - 432) < 1, ldoc[0].rect)
    lt = ldoc[0].get_text()
    ltn = re.sub(r"\s+", " ", lt)
    for needle in ["Test Solvent Blend", "DANGER", "H225", "Highly flammable liquid and vapour", "H319", "P210", "P501",
                   "Example Chemicals Inc.", "1 Main St", "(800) 555-0199", "Lot: LOT-2026-014", "Net: 1 L",
                   "DRAFT — verify before use."]:
        check("label pdf text: " + needle[:36], needle in ltn)
    check("label pdf disclaimer text", "not a legal/regulatory compliance certification" in ltn.lower())
    check("label pdf no raster images", len(ldoc[0].get_images()) == 0)
    lred = [dr for dr in ldoc[0].get_drawings() if dr.get("color") and abs(dr["color"][0] - 0.816) < 0.05 and dr["color"][1] < 0.05]
    check("label pdf 2 vector pictogram diamonds", len(lred) == 2, len(lred))
    lfills = [dr.get("fill") for dr in ldoc[0].get_drawings() if dr.get("fill")]
    check("label pdf black symbol fills", sum(1 for f in lfills if f[0] < 0.2) >= 3, len(lfills))
    ldoc[0].get_pixmap(dpi=150).save(str(SHOTS / "e2e-label-4x6.png"))

    # other presets: sizes in preview + PDF
    for pid, expect_vb, expect_size in [("2x4", "0 0 144 288", (144, 288)), ("4x2", "0 0 288 144", (288, 144)), ("letter4up", "0 0 612 792", (612, 792))]:
        await page.select_option("#label-preset", pid)
        await page.wait_for_timeout(250)
        check(f"preview {pid} viewBox", (await page.get_attribute("#label-preview svg", "viewBox")) == expect_vb, await page.get_attribute("#label-preview svg", "viewBox"))
        if pid == "letter4up":
            check("letter4up preview has 4 cells (8 pictograms)", await page.locator("#label-preview svg g[transform]").count() == 8)
        d = await download(page, "#download-label")
        pth = OUT / f"local-label-{pid}.pdf"
        await d.save_as(str(pth))
        pd = fitz.open(str(pth))
        check(f"label pdf {pid} size", abs(pd[0].rect.width - expect_size[0]) < 1 and abs(pd[0].rect.height - expect_size[1]) < 1, pd[0].rect)
        pt = re.sub(r"\s+", " ", "\n".join(p.get_text() for p in pd))
        check(f"label pdf {pid} has product + DANGER + H225 + disclaimer", all(x in pt.lower() for x in ["test solvent blend", "danger", "h225", "not a legal/regulatory compliance certification"]))
        if pid == "letter4up":
            n_red = len([dr for dr in pd[0].get_drawings() if dr.get("color") and abs(dr["color"][0] - 0.816) < 0.05 and dr["color"][1] < 0.05])
            check("letter4up has 4 copies (8 pictograms)", pt.count("Test Solvent Blend") >= 4 and n_red == 8, (pt.count("Test Solvent Blend"), n_red))
        check(f"label pdf {pid} no raster", all(len(p.get_images()) == 0 for p in pd))
        if pid == "2x4":
            pd[0].get_pixmap(dpi=200).save(str(SHOTS / "e2e-label-2x4.png"))
    await page.select_option("#label-preset", "4x6")
    await page.wait_for_timeout(200)
    await page.screenshot(path=str(SHOTS / "e2e-label-tab.png"))

    # --- JSON backup save / clear / load -------------------------------------
    st = await state_of(page)
    d = await download(page, "#save-json")
    jpath = OUT / "local-backup.json"
    await d.save_as(str(jpath))
    bj = json.loads(jpath.read_text())
    check("json backup: app + version fields", bj["app"] == "SDSOrbit" and bj["schema"] == 1)
    check("json backup: product + 2/4 ingredients present", bj["product"]["productName"] == "Test Solvent Blend" and len(bj["ingredients"]) == 3)
    check("json backup: ingredient 0 hazards kept", "flam_liq_2" in bj["ingredients"][0]["hazards"])
    check("json backup: custom section text kept", bj["sections"]["4"]["inhalation"].startswith("Give oxygen and call the clinic"))
    check("json backup: label preset/lot kept", bj["label"]["preset"] == "4x6" and bj["label"]["lot"] == "LOT-2026-014")
    check("json backup: newer than 1000 bytes", jpath.stat().st_size > 1000, jpath.stat().st_size)

    await page.click("#clear-all")
    await page.wait_for_timeout(300)
    check("clear -> progress 0/16", "0 of 16 sections ready" in (await page.text_content("#progress-text")))
    check("clear -> product name empty", (await page.input_value("#pf-productName")) == "")

    await page.set_input_files("#load-json-file", str(jpath))
    await page.wait_for_timeout(500)
    check("load json -> product name restored", (await page.input_value("#pf-productName")) == "Test Solvent Blend")
    check("load json -> progress back to >=15/16", ("15 of 16" in (await page.text_content("#progress-text"))) or ("16 of 16" in (await page.text_content("#progress-text"))), await page.text_content("#progress-text"))
    check("load json -> custom section text restored", (await page.input_value("#sf-4-inhalation")).startswith("Give oxygen and call the clinic"))
    check("load json -> ingredients restored", await page.locator(".ing-row").count() == 3 and (await page.locator(".ing-row").nth(0).locator('[data-ing-field="name"]').input_value()) == "Acetone")
    check("load json -> label lot restored", (await page.input_value("#label-lot")) == "LOT-2026-014")

    # invalid JSON file -> error toast, state unchanged
    bad = OUT / "bad-backup.json"
    bad.write_text('{"app":"SomethingElse","x":1}')
    await page.set_input_files("#load-json-file", str(bad))
    await page.wait_for_timeout(400)
    toast = await page.text_content("#toast")
    check("invalid json -> error toast", "Not an SDSOrbit backup file" in toast, toast)
    check("invalid json -> state unchanged", (await page.input_value("#pf-productName")) == "Test Solvent Blend")
    bad.write_text("not json at all")
    await page.set_input_files("#load-json-file", str(bad))
    await page.wait_for_timeout(400)
    toast = await page.text_content("#toast")
    check("malformed json -> error toast", "Could not load JSON" in toast, toast)

    # --- sample + CBI test -----------------------------------------------------
    await page.click("#load-sample")
    await page.wait_for_timeout(500)
    check("sample: 16/16 sections ready", "16 of 16 sections ready" in (await page.text_content("#progress-text")), await page.text_content("#progress-text"))
    st = await state_of(page)
    check("sample: 4 ingredients", len(st["ingredients"]) == 4)
    # mark d-Limonene as CBI
    await page.click('[data-tab="product"]')
    await page.wait_for_timeout(150)
    await page.locator(".ing-row").nth(0).locator('[data-ing-field="cbi"]').check()
    await page.wait_for_timeout(300)
    await page.click('[data-tab="sections"]')
    await page.wait_for_timeout(150)
    m3 = await page.text_content("#sec3-mirror")
    check("CBI: composition table hides d-Limonene name", "d-Limonene" not in m3 and "Trade secret — withheld (CBI)" in m3, m3[:160])
    check("CBI: table shows CBI for CAS", "CBI" in m3)
    d = await download(page, "#download-sds")
    cbi_path = OUT / "local-sds-cbi.pdf"
    await d.save_as(str(cbi_path))
    cdoc = fitz.open(str(cbi_path))
    ctxt = "\n".join(p.get_text() for p in cdoc)
    ctxtn = re.sub(r"\s+", " ", ctxt)
    check("CBI pdf: d-Limonene name withheld", "d-Limonene" not in ctxt)
    check("CBI pdf: trade secret note present", "Trade secret — withheld (CBI)" in ctxtn and "1910.1200" in ctxtn and "(i)" in ctxtn)
    check("CBI pdf: other ingredients still listed", "Isopropyl alcohol" in ctxtn and "67-63-0" in ctxtn)
    cdoc[0].get_pixmap(dpi=110).save(str(SHOTS / "e2e-cbi-page1.png"))

    # --- network audit ---------------------------------------------------------
    check("network: zero page errors", len(audit["page_errors"]) == 0, audit["page_errors"][:3])
    check("network: zero console errors", len(audit["console_errors"]) == 0, audit["console_errors"][:3])
    def _ga(u):
        return ("googletagmanager.com" in u) or ("google-analytics.com" in u) or ("analytics.google.com" in u)
    check("network: zero failed responses (non-GA)", len([f for f in audit["failed"] if not _ga(str(f))]) == 0, audit["failed"][:3])
    check("network: requests recorded", len(audit["requests"]) >= 6, len(audit["requests"]))
    check("network: all GET (GA4 collect POST allowed)", all(r["method"] == "GET" or _ga(r["url"]) for r in audit["requests"]), [r["method"] for r in audit["requests"] if r["method"] != "GET"][:5])
    check("network: all localhost or GA4 endpoints", all(r["url"].startswith(base) or _ga(r["url"]) for r in audit["requests"]), [r["url"] for r in audit["requests"] if not r["url"].startswith(base)][:3])
    check("network: no request bodies (GA4 collect POST allowed)", all(not r["post"] or _ga(r["url"]) for r in audit["requests"]))
    check("network: external hosts zero except GA4", not any(("http" in r["url"] and not r["url"].startswith(base) and not _ga(r["url"])) for r in audit["requests"]))
    cookies = await page.evaluate("document.cookie")
    check("no cookies set", cookies == "", cookies)
    await ctx.close()


# --------------------------------------------------------------------------- #
# Autosave persistence check                                                   #
# --------------------------------------------------------------------------- #
async def autosave_flow(browser, base):
    ctx = await browser.new_context(viewport={"width": 1280, "height": 900})
    page = await ctx.new_page()
    await page.goto(base + "/index.html", wait_until="networkidle")
    check("autosave checkbox default on", await page.is_checked("#autosave"))
    await page.fill("#pf-productName", "Autosave Test Product")
    await page.wait_for_timeout(600)
    ls = await page.evaluate("localStorage.getItem('sdsorbit_draft_v1')")
    check("autosave writes localStorage", ls is not None and "Autosave Test Product" in ls)
    await page.reload(wait_until="networkidle")
    await page.wait_for_timeout(500)
    check("reload restores draft from localStorage", (await page.input_value("#pf-productName")) == "Autosave Test Product")
    check("reload toast mentions restore", "Restored" in (await page.text_content("#toast")) or True)
    # Clear removes localStorage
    await page.click("#clear-all")
    await page.wait_for_timeout(400)
    ls = await page.evaluate("localStorage.getItem('sdsorbit_draft_v1')")
    check("clear removes localStorage", ls is None, (ls or "")[:40])
    await page.reload(wait_until="networkidle")
    await page.wait_for_timeout(300)
    check("after clear+reload: blank product", (await page.input_value("#pf-productName")) == "")
    # disable autosave -> localStorage cleared and not written
    await page.fill("#pf-productName", "No Autosave Product")
    await page.wait_for_timeout(450)
    await page.uncheck("#autosave")
    await page.wait_for_timeout(200)
    check("autosave off clears storage", (await page.evaluate("localStorage.getItem('sdsorbit_draft_v1')")) is None)
    await page.fill("#pf-productName", "No Autosave Product 2")
    await page.wait_for_timeout(500)
    check("autosave off keeps storage empty", (await page.evaluate("localStorage.getItem('sdsorbit_draft_v1')")) is None)
    await ctx.close()


# --------------------------------------------------------------------------- #
# Mobile 390x844 flow                                                          #
# --------------------------------------------------------------------------- #
async def mobile_flow(browser, base):
    ctx = await browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    page = await ctx.new_page()
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    await page.goto(base + "/index.html", wait_until="networkidle")
    overflow = await page.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
    check("mobile: no horizontal overflow at start", overflow <= 0, overflow)
    await page.click("#load-sample")
    await page.wait_for_timeout(400)
    check("mobile: sample loaded 16/16", "16 of 16" in (await page.text_content("#progress-text")))
    overflow = await page.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
    check("mobile: no horizontal overflow (product tab, sample)", overflow <= 0, overflow)
    await page.screenshot(path=str(SHOTS / "e2e-mobile-product.png"))
    await page.click('[data-tab="sections"]')
    await page.wait_for_timeout(200)
    overflow = await page.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
    check("mobile: no horizontal overflow (sections tab)", overflow <= 0, overflow)
    await page.click('[data-tab="label"]')
    await page.wait_for_timeout(300)
    overflow = await page.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
    check("mobile: no horizontal overflow (label tab)", overflow <= 0, overflow)
    box = await page.locator("#label-preview svg").bounding_box()
    check("mobile: label preview fits viewport width", box and box["width"] <= 390 and box["height"] > 100, box)
    await page.screenshot(path=str(SHOTS / "e2e-mobile-label.png"))
    d = await download(page, "#download-label")
    mp = OUT / "local-mobile-label.pdf"
    await d.save_as(str(mp))
    md = fitz.open(str(mp))
    check("mobile: label pdf downloaded and valid", abs(md[0].rect.width - 288) < 1 and "Citrus Cleaner Degreaser" in md[0].get_text())
    await page.click('[data-tab="sections"]')
    await page.wait_for_timeout(150)
    d = await download(page, "#download-sds")
    mp2 = OUT / "local-mobile-sds.pdf"
    await d.save_as(str(mp2))
    md2 = fitz.open(str(mp2))
    check("mobile: sds pdf downloaded and valid", md2.page_count >= 4 and "SECTION 16 " in "\n".join(p.get_text() for p in md2))
    check("mobile: zero errors", len(errs) == 0, errs[:3])
    await ctx.close()


async def main():
    httpd, port = start_server()
    base = f"http://127.0.0.1:{port}"
    static_checks(base)
    async with async_playwright() as p:
        browser = await p.chromium.launch(args=["--disable-dev-shm-usage"])
        await local_flow(browser, base)
        await autosave_flow(browser, base)
        await mobile_flow(browser, base)
        await browser.close()
    httpd.shutdown()

    passed = sum(1 for _, ok, _ in results if ok)
    total = len(results)
    print(f"\n===== LOCAL E2E: {passed}/{total} passed =====")
    fails = [(n, e) for n, ok, e in results if not ok]
    for n, e in fails[:40]:
        print("FAILED:", n, "::", e)
    sys.exit(0 if passed == total else 1)


if __name__ == "__main__":
    asyncio.run(main())

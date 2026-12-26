#!/usr/bin/env python3
"""SDSOrbit live end-to-end test against https://sdsorbit.runlocaltools.com/ .

Verifies the deployed GitHub Pages site:
  * 2chil.github.io/SDSOrbit/ -> 301 -> https://sdsorbit.runlocaltools.com/
  * all static pages/assets 200, canonical + JSON-LD + sitemap + robots live
  * load sample -> 16/16, screening result, download SDS DRAFT PDF (16 sections, disclaimer, vector pictograms)
  * GHS label preview + 4 label PDF presets (exact sizes, vector pictograms, disclaimer)
  * JSON backup / restore round trip
  * mobile 390x844 no overflow + label PDF download
  * network audit: only sdsorbit.runlocaltools.com GETs, zero console/page errors, no cookies

Run:
    FONTCONFIG_FILE=/workspace/work/ocr-tool/tests_dev/fonts.conf \
    LD_LIBRARY_PATH=/workspace/.tmp/sysroot/usr/lib/x86_64-linux-gnu \
    python3 tests/test_live.py
"""
import asyncio
import json
import pathlib
import re
import sys
import urllib.request
import warnings

warnings.filterwarnings("ignore")
import fitz  # PyMuPDF
from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
SHOTS = ROOT.parent / "screenshots"
OUT = ROOT.parent / "test-output"
SHOTS.mkdir(parents=True, exist_ok=True)
OUT.mkdir(parents=True, exist_ok=True)

BASE = "https://sdsorbit.runlocaltools.com/"
HOST = "sdsorbit.runlocaltools.com"
results = []


def check(name, cond, extra=""):
    ok = bool(cond)
    results.append((name, ok, extra))
    print(("PASS " if ok else "FAIL ") + name + ((" :: " + str(extra)) if (extra and not ok) else ""))
    return ok


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def fetch(url, follow=True):
    if follow:
        try:
            with urllib.request.urlopen(url, timeout=20) as r:
                return r.status, r.read(), r.geturl()
        except Exception as e:
            return 0, b"", str(e)
    opener = urllib.request.build_opener(NoRedirect)
    try:
        with opener.open(url, timeout=20) as r:
            return r.status, r.read(), r.headers.get("Location", "")
    except urllib.error.HTTPError as e:
        return e.code, b"", e.headers.get("Location", "")
    except Exception as e:
        return 0, b"", str(e)


async def dl(page, selector, timeout=60000):
    async with page.expect_download(timeout=timeout) as info:
        await page.click(selector)
    return await info.value


async def main():
    # --- redirect + static ----------------------------------------------------
    st, _, loc = fetch("https://2chil.github.io/SDSOrbit/", follow=False)
    check("2chil.github.io/SDSOrbit/ -> 301", st == 301, st)
    if loc and loc.rstrip("/") != BASE.rstrip("/"):
        st2, _, loc2 = fetch(loc, follow=False)
        check("legacy runlocaltools.com/SDSOrbit/ -> 301", st2 == 301, st2)
        loc = loc2
    check("redirect target is https sdsorbit.runlocaltools.com/", loc.rstrip("/") == BASE.rstrip("/"), loc)

    for p in ["", "faq.html", "about.html", "privacy.html", "robots.txt", "sitemap.xml",
              "sds-generator-free.html", "ghs-label-maker.html", "osha-16-section-sds-template.html",
              "chemical-safety-data-sheet-maker.html", "sds-manager-alternative.html", "msdsonline-alternative.html", "assets/consent.js",
              "assets/style.css", "assets/app.js", "assets/ghs-data.js", "assets/sds-engine.js",
              "assets/favicon.svg", "assets/og-image.png", "assets/vendor/pdf-lib.min.js"]:
        st, body, _ = fetch(BASE + p)
        check("live 200: /" + p, st == 200 and len(body) > 0, st)

    st, html, _ = fetch(BASE)
    html = html.decode("utf-8")
    check("live index: title SDSOrbit", "<title>SDSOrbit" in html)
    check("live index: canonical", f'<link rel="canonical" href="{BASE}" />' in html)
    check("live index: disclaimer", "DRAFT authoring helper — not legal/regulatory compliance certification" in html)
    m = re.search(r'<script type="application/ld\+json">(.*?)</script>', html, re.S)
    ld = json.loads(m.group(1))
    check("live index: JSON-LD WebApplication + FAQPage", "WebApplication" in [g.get("@type") for g in ld["@graph"]] and "FAQPage" in [g.get("@type") for g in ld["@graph"]])
    st, sm, _ = fetch(BASE + "sitemap.xml")
    sm = sm.decode()
    for u in [BASE, BASE + "faq.html", BASE + "about.html", BASE + "privacy.html", BASE + "sds-generator-free.html",
              BASE + "ghs-label-maker.html", BASE + "osha-16-section-sds-template.html", BASE + "chemical-safety-data-sheet-maker.html",
              BASE + "sds-manager-alternative.html", BASE + "msdsonline-alternative.html"]:
        check("live sitemap URL: " + u, f"<loc>{u}</loc>" in sm)

    audit = {"requests": [], "page_errors": [], "console_errors": [], "failed": []}

    async with async_playwright() as p:
        browser = await p.chromium.launch(args=["--disable-dev-shm-usage"])
        ctx = await browser.new_context(viewport={"width": 1280, "height": 1000})
        page = await ctx.new_page()
        page.on("request", lambda r: audit["requests"].append({"url": r.url, "method": r.method, "post": r.post_data}))
        page.on("response", lambda r: audit["failed"].append((r.status, r.url)) if r.status >= 400 and "favicon" not in r.url else None)
        page.on("console", lambda m: audit["console_errors"].append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: audit["page_errors"].append(str(e)))

        await page.goto(BASE, wait_until="networkidle")
        check("live: url is https sdsorbit.runlocaltools.com/", page.url.startswith(BASE))
        check("live: 0/16 on blank start", "0 of 16" in (await page.text_content("#progress-text")))
        check("live: 16 section cards", await page.locator(".sec-card").count() == 16)
        await page.screenshot(path=str(SHOTS / "live-landing.png"))

        # sample
        await page.click("#load-sample")
        await page.wait_for_timeout(500)
        check("live: sample 16/16", "16 of 16 sections ready" in (await page.text_content("#progress-text")), await page.text_content("#progress-text"))
        scr = await page.text_content("#screening")
        check("live: screening Danger + GHS pictograms", "Danger" in scr and "GHS02" in scr and "GHS08" in scr and "GHS09" in scr)
        check("live: 5 screening pictogram svgs", await page.locator(".picto-mini svg").count() == 5)
        await page.screenshot(path=str(SHOTS / "live-product.png"))

        # sections tab + SDS PDF
        await page.click('[data-tab="sections"]')
        await page.wait_for_timeout(200)
        check("live: sec2 classification auto", "Flammable liquids — Category 3" in (await page.input_value("#sf-2-classification")))
        check("live: sec2 hazard statements auto H226", "H226" in (await page.input_value("#sf-2-hazardStatements")))
        await page.click("#sec-4 .sec-head")
        await page.wait_for_timeout(150)
        await page.fill("#sf-4-inhalation", "Live test: move to fresh air and call the clinic.")
        await page.wait_for_timeout(200)
        d = await dl(page, "#download-sds")
        sds_path = OUT / "live-sds.pdf"
        await d.save_as(str(sds_path))
        doc = fitz.open(str(sds_path))
        txt = re.sub(r"\s+", " ", "\n".join(pg.get_text() for pg in doc))
        check("live sds: US Letter", abs(doc[0].rect.width - 612) < 1 and abs(doc[0].rect.height - 792) < 1, doc[0].rect)
        check("live sds: pages >= 4", doc.page_count >= 4, doc.page_count)
        pos = [txt.find(f"SECTION {i} ") for i in range(1, 17)]
        check("live sds: 16 sections in order", all(x >= 0 for x in pos) and pos == sorted(pos), pos)
        for needle in ["Citrus Cleaner Degreaser", "d-Limonene", "5989-27-5", "Northwind Formulations LLC", "H226", "H318",
                       "Live test: move to fresh air and call the clinic.", "not a legal/regulatory compliance certification",
                       "qualified EHS/regulatory professional", "SAFETY DATA SHEET — DRAFT"]:
            check("live sds text: " + needle[:40], needle.lower() in txt.lower())
        check("live sds: no raster images", all(len(pg.get_images()) == 0 for pg in doc))
        check("live sds: DRAFT on every page", all("DRAFT" in pg.get_text() for pg in doc))
        red = [dr for pg in doc for dr in pg.get_drawings() if dr.get("color") and abs(dr["color"][0] - 0.816) < 0.05 and dr["color"][1] < 0.05]
        check("live sds: 5 vector pictograms in Section 2", len(red) == 5, len(red))
        doc[0].get_pixmap(dpi=110).save(str(SHOTS / "live-sds-p1.png"))

        # label tab
        await page.click('[data-tab="label"]')
        await page.wait_for_timeout(300)
        lv = await page.get_attribute("#label-preview svg", "viewBox")
        check("live label preview 4x6", lv == "0 0 288 432", lv)
        check("live label preview 5 pictograms", await page.locator("#label-preview svg g[transform]").count() == 5)
        ltxt = await page.text_content("#label-preview svg")
        check("live label preview text", all(x in ltxt for x in ["Citrus Cleaner Degreaser", "DANGER", "H226", "P501", "Northwind Formulations LLC", "DRAFT — verify before use"]))
        await page.screenshot(path=str(SHOTS / "live-label-tab.png"))
        d = await dl(page, "#download-label")
        lab_path = OUT / "live-label-4x6.pdf"
        await d.save_as(str(lab_path))
        ld_doc = fitz.open(str(lab_path))
        lt = re.sub(r"\s+", " ", ld_doc[0].get_text())
        check("live label 4x6 size", abs(ld_doc[0].rect.width - 288) < 1 and abs(ld_doc[0].rect.height - 432) < 1, ld_doc[0].rect)
        check("live label text", all(x.lower() in lt.lower() for x in ["Citrus Cleaner Degreaser", "DANGER", "H226", "P501", "Northwind Formulations LLC", "DRAFT — verify before use.", "not a legal/regulatory compliance certification"]))
        lred = [dr for dr in ld_doc[0].get_drawings() if dr.get("color") and abs(dr["color"][0] - 0.816) < 0.05 and dr["color"][1] < 0.05]
        check("live label 5 vector pictograms", len(lred) == 5, len(lred))
        check("live label no raster", len(ld_doc[0].get_images()) == 0)
        ld_doc[0].get_pixmap(dpi=150).save(str(SHOTS / "live-label-4x6.png"))

        for pid, size in [("2x4", (144, 288)), ("4x2", (288, 144)), ("letter4up", (612, 792))]:
            await page.select_option("#label-preset", pid)
            await page.wait_for_timeout(250)
            d = await dl(page, "#download-label")
            pth = OUT / f"live-label-{pid}.pdf"
            await d.save_as(str(pth))
            pd = fitz.open(str(pth))
            check(f"live label {pid} size", abs(pd[0].rect.width - size[0]) < 1 and abs(pd[0].rect.height - size[1]) < 1, pd[0].rect)
            pt = re.sub(r"\s+", " ", "\n".join(pg.get_text() for pg in pd)).lower()
            check(f"live label {pid} text", all(x in pt for x in ["citrus cleaner degreaser", "danger", "h226", "not a legal/regulatory compliance certification"]))
            if pid == "letter4up":
                nred = len([dr for dr in pd[0].get_drawings() if dr.get("color") and abs(dr["color"][0] - 0.816) < 0.05 and dr["color"][1] < 0.05])
                check("live letter4up: 4 labels / 20 pictograms", pt.count("citrus cleaner degreaser") >= 4 and nred == 20, (pt.count("citrus cleaner degreaser"), nred))
        await page.select_option("#label-preset", "4x6")

        # JSON round trip on live
        d = await dl(page, "#save-json")
        jp = OUT / "live-backup.json"
        await d.save_as(str(jp))
        bj = json.loads(jp.read_text())
        check("live json: app + edited section kept", bj["app"] == "SDSOrbit" and bj["sections"]["4"]["inhalation"].startswith("Live test:"))
        await page.click("#clear-all")
        await page.wait_for_timeout(300)
        check("live: clear -> 0/16", "0 of 16" in (await page.text_content("#progress-text")))
        await page.set_input_files("#load-json-file", str(jp))
        await page.wait_for_timeout(500)
        check("live: json restore product+edit", (await page.input_value("#pf-productName")) == "Citrus Cleaner Degreaser" and (await page.input_value("#sf-4-inhalation")).startswith("Live test:"))
        check("live: json restore 16/16", "16 of 16" in (await page.text_content("#progress-text")))

        # network audit
        check("live network: zero page errors", len(audit["page_errors"]) == 0, audit["page_errors"][:3])
        check("live network: zero console errors", len(audit["console_errors"]) == 0, audit["console_errors"][:3])
        def _ga(u):
            return ("googletagmanager.com" in u) or ("google-analytics.com" in u) or ("analytics.google.com" in u)
        check("live network: zero failed responses (non-GA)", len([f for f in audit["failed"] if not _ga(str(f))]) == 0, audit["failed"][:3])
        check("live network: all GET (GA4 collect POST allowed)", all(r["method"] == "GET" or _ga(r["url"]) for r in audit["requests"]))
        hosts = sorted(set(re.sub(r"^https?://([^/]+).*$", r"\1", r["url"]) for r in audit["requests"]))
        check("live network: only sdsorbit.runlocaltools.com + GA4", all(h == HOST or _ga(h) for h in hosts), hosts)
        check("live network: no request bodies (GA4 collect POST allowed)", all(not r["post"] or _ga(r["url"]) for r in audit["requests"]))
        check("live: no cookies", (await page.evaluate("document.cookie")) == "")
        await ctx.close()

        # mobile live
        mctx = await browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
        m = await mctx.new_page()
        merrs = []
        m.on("pageerror", lambda e: merrs.append(str(e)))
        m.on("console", lambda x: merrs.append(x.text) if x.type == "error" else None)
        await m.goto(BASE, wait_until="networkidle")
        await m.click("#load-sample")
        await m.wait_for_timeout(400)
        ow = await m.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
        check("live mobile: no overflow (product)", ow <= 0, ow)
        await m.screenshot(path=str(SHOTS / "live-mobile-product.png"))
        await m.click('[data-tab="label"]')
        await m.wait_for_timeout(300)
        ow = await m.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
        check("live mobile: no overflow (label)", ow <= 0, ow)
        box = await m.locator("#label-preview svg").bounding_box()
        check("live mobile: label preview fits 390px", box and box["width"] <= 390, box)
        await m.screenshot(path=str(SHOTS / "live-mobile-label.png"))
        d = await dl(m, "#download-label")
        mp = OUT / "live-mobile-label.pdf"
        await d.save_as(str(mp))
        md = fitz.open(str(mp))
        check("live mobile: label PDF valid", abs(md[0].rect.width - 288) < 1 and "Citrus Cleaner Degreaser" in md[0].get_text())
        check("live mobile: zero errors", len(merrs) == 0, merrs[:3])
        await mctx.close()
        await browser.close()

    passed = sum(1 for _, ok, _ in results if ok)
    total = len(results)
    print(f"\n===== LIVE E2E: {passed}/{total} passed =====")
    for n, ok, e in results:
        if not ok:
            print("FAILED:", n, "::", e)
    sys.exit(0 if passed == total else 1)


if __name__ == "__main__":
    asyncio.run(main())

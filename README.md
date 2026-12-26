# SDSOrbit — Local 16-Section SDS DRAFT Writer & GHS Label Maker

**Live:** https://sdsorbit.runlocaltools.com/ (GitHub Pages, `main` branch root — served under the RunLocalTools custom domain)

SDSOrbit is a free, static web tool that helps small chemical, cosmetics, soap, candle and cleaning-product makers draft a 16-section OSHA HazCom / GHS **safety data sheet (DRAFT)** and a printable **GHS label** — entirely in the browser. Ingredients, concentrations, CAS numbers and supplier details never leave the tab: there is no upload endpoint and no account; optional Google Analytics 4 runs only after you accept cookies.

> **DRAFT authoring helper — not legal/regulatory compliance certification. Always verify final SDS & GHS classifications with a qualified EHS/regulatory professional.**

## Features (free, live)

- **16-section SDS DRAFT editor** in the OSHA HazCom 2012 (29 CFR 1910.1200(g)) section order — 1 Identification … 16 Other information — with a structured form, auto-generated draft text, completion progress (sections ready) and per-section status.
- **Ingredient table** — chemical name, CAS, EC number, % w/w, optional ATE, CBI (trade secret) flag, and GHS hazard-class tags per component.
- **Conservative preliminary GHS screening** — simplified mixture cut-offs applied to the declared concentrations give a signal word, pictograms, hazard statements (H) and precautionary statements (P), with the basis of every result shown. Acute toxicity uses the ATE mixture formula.
- **GHS warning label generator** — 9 built-in vector pictograms (GHS01–GHS09), signal word (auto or override), toggleable H/P statements plus the full GHS statement library, lot/fill date/net contents, and live SVG preview for four presets: **4×6 in**, **2×4 in**, **4×2 in**, **Letter 4-up**.
- **Vector PDF export** with pdf-lib: US Letter 16-section SDS DRAFT (watermarked DRAFT, disclaimer on every page, page numbers) and the GHS label at exact preset size (Letter 4-up sheet with trim marks). No images/raster — vector text and vector pictograms.
- **Local JSON backup / restore** (`Save JSON` / `Load JSON`) and optional **browser autosave** (`localStorage` key `sdsorbit_draft_v1`).
- **Sample formulation** ("Citrus Cleaner Degreaser") to explore the tool in one click, plus clear/reset.
- **Long-tail guides** — `sds-generator-free.html`, `ghs-label-maker.html`, `osha-16-section-sds-template.html`, `chemical-safety-data-sheet-maker.html`, `sds-manager-alternative.html`, `msdsonline-alternative.html` (each with FAQPage + BreadcrumbList JSON-LD and a CTA back to the tool).
- **SEO & legal pages** — `index.html`, `faq.html`, `about.html`, `privacy.html`, `404.html`, `sitemap.xml`, `robots.txt`, canonical/OG/Twitter tags, JSON-LD (WebSite, WebApplication, FAQPage), footer links to the RunLocalTools hub and sibling tools.

## SDSOrbit Pro — $19 one-time (live)

Gumroad: https://2chil.gumroad.com/l/sdsorbit-pro · License API product ID `JnQXCXl95q9DmYbrD6t5Ng==` · `assets/pro.js` (`window.SDSPro`).

Included: local product library with multiple products (free: 1 saved product), batch ZIP export (SDS PDF + GHS label PDF + JSON per product), custom company logo on the SDS header and GHS label. Storage keys: `sdsorbit_pro_license`, `sdsorbit_products_v1`, `sdsorbit_brand_v1`. The DRAFT notice and 100% local processing remain in every tier.

## Privacy

- All processing is local (JavaScript + bundled pdf-lib 1.17.1). No ads, fonts or CDN requests. Optional Google Analytics 4 (`G-BE0RJ8F6ZD`) runs under Consent Mode v2 (denied by default; cookie banner + footer Cookie settings, `sdsorbit_consent`) and after Accept sends only anonymous page views and button events (`pdf_export`, `pro_gate_click`, `pro_buy_click`, `pro_activate`) — never formula, ingredient or product data.
- Optional autosave writes the draft to `localStorage` (`sdsorbit_draft_v1`) only; the Clear button removes it.
- See `privacy.html`.

## Files

```
index.html                App + landing page (product/ingredients, 16-section editor, GHS label)
faq.html / about.html / privacy.html / 404.html
sds-generator-free.html / ghs-label-maker.html / osha-16-section-sds-template.html / chemical-safety-data-sheet-maker.html / sds-manager-alternative.html / msdsonline-alternative.html
robots.txt / sitemap.xml (10 URLs) / .nojekyll
README.md / THIRD_PARTY_LICENSES.md
assets/app.js             UI, label layout engine, SVG preview, PDF builders, JSON, autosave
assets/ghs-data.js        9 GHS pictogram vector paths, H/P statement library, hazard tags, screening rules
assets/sds-engine.js      16-section schema, conservative screening, auto-fill defaults, completion status
assets/style.css          Dark theme, responsive layout, white label preview
assets/consent.js         Cookie consent banner (Consent Mode v2)
assets/pro.js             Pro license activation (Gumroad)
assets/favicon.svg, assets/og-image.png (1200×630)
assets/vendor/pdf-lib.min.js   pdf-lib 1.17.1 (MIT) — https://github.com/Hopding/pdf-lib
tests/e2e.py              Local E2E (Playwright + PyMuPDF)
tests/test_live.py        Live E2E against https://sdsorbit.runlocaltools.com/
```

## Run locally

```bash
cd site
python3 -m http.server 8000
# open http://127.0.0.1:8000/index.html
```

## Tests

```bash
cd site
FONTCONFIG_FILE=/workspace/work/ocr-tool/tests_dev/fonts.conf \
LD_LIBRARY_PATH=/workspace/.tmp/sysroot/usr/lib/x86_64-linux-gnu \
python3 tests/e2e.py         # local E2E
FONTCONFIG_FILE=/workspace/work/ocr-tool/tests_dev/fonts.conf \
LD_LIBRARY_PATH=/workspace/.tmp/sysroot/usr/lib/x86_64-linux-gnu \
python3 tests/test_live.py   # live E2E against sdsorbit.runlocaltools.com/
```

## Notes

- GHS pictogram shapes and H/P statement wording follow public reference material (UN GHS Rev. 9/10, OSHA HazCom 2012 Appendix C, CLP Annex I). SDSOrbit is not affiliated with or endorsed by the UN, OSHA or ECHA.
- The screening is a conservative simplification — flash point, measured physical data and the full regulatory mixture algorithm take precedence.

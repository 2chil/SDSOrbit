/* SDSOrbit — app UI: product form, ingredient editor, 16-section DRAFT editor,
 * GHS label preview/PDF, local JSON backup and autosave. Everything runs in this tab. */
(function () {
  'use strict';

  var D = window.GHS_DATA;
  var E = window.SDS_ENGINE;

  /* GA4 event helper — Consent Mode v2 default is set in <head>; gtag drops
   * storage (cookieless) until the visitor accepts in the consent banner. */
  function track(name, params) {
    try {
      if (typeof window.rltTrack === 'function') window.rltTrack(name, params || {});
      else if (typeof window.gtag === 'function') window.gtag('event', name, params || {});
    } catch (e) { /* analytics must never break the tool */ }
  }

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  var STORE_KEY = 'sdsorbit_draft_v1';
  var PRO_PRODUCTS_KEY = 'sdsorbit_products_v1';
  var PRO_BRAND_KEY = 'sdsorbit_brand_v1';
  var state = E.newState();
  var cls = E.classify(state);
  var autosaveOn = true;
  var autosaveTimer = null;
  var lastClsSig = '';
  var activeTab = 'product';

  /* ------------------------------------------------------------------ *
   * Small helpers                                                       *
   * ------------------------------------------------------------------ */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === 'text') node.textContent = attrs[k];
      else if (k === 'html') node.innerHTML = attrs[k];
      else if (k === 'class') node.className = attrs[k];
      else if (k === 'dataset') Object.keys(attrs[k]).forEach(function (d) { node.dataset[d] = attrs[k][d]; });
      else if (attrs[k] === true) node.setAttribute(k, '');
      else if (attrs[k] !== false && attrs[k] != null) node.setAttribute(k, attrs[k]);
    });
    (children || []).forEach(function (c) { if (c) node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return node;
  }

  var toastTimer = null;
  function toast(msg) {
    var t = $('#toast');
    if (!t) return;
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.hidden = true; }, 2600);
  }

  function downloadBytes(bytes, filename, mime) {
    var blob = new Blob([bytes], { type: mime || 'application/octet-stream' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 400);
  }

  function slug(s) {
    return String(s || 'product').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'product';
  }

  function hasStarted(st) {
    if ((st.product.productName || '').trim()) return true;
    return (st.ingredients || []).some(function (i) { return (i.name || '').trim() || E.num(i.pct) > 0; });
  }

  /* ------------------------------------------------------------------ *
   * Recompute + refresh                                                 *
   * ------------------------------------------------------------------ */
  function recompute() {
    cls = E.classify(state);
    E.syncLabel(state, cls);
    if (hasStarted(state)) E.applyAutoFill(state, cls);
    refreshLive();
    scheduleAutosave();
  }

  function refreshLive() {
    syncAutoFieldsToDom();
    renderScreening();
    updateProgress();
    var sig = JSON.stringify([cls.signalWord, cls.pictograms, cls.hList.map(function (h) { return h.code; }), cls.pList.map(function (p) { return p.code; })]);
    if (sig !== lastClsSig) {
      lastClsSig = sig;
      renderLabelOptions();
    }
    renderLabelPreview();
  }

  function syncAutoFieldsToDom() {
    $$('[data-auto-field]').forEach(function (inp) {
      var sec = inp.dataset.sec, key = inp.dataset.autoField;
      var v = (state.sections[sec] || {})[key];
      if (v == null) return;
      if (document.activeElement !== inp && inp.value !== v) inp.value = v;
    });
    if ($('#signal-label')) $('#signal-label').textContent = cls.signalWord || '—';
  }

  /* ------------------------------------------------------------------ *
   * Autosave (localStorage, this browser only)                          *
   * ------------------------------------------------------------------ */
  function scheduleAutosave() {
    if (!autosaveOn) return;
    clearTimeout(autosaveTimer);
    autosaveTimer = setTimeout(function () {
      try {
        if (!hasStarted(state)) localStorage.removeItem(STORE_KEY);
        else localStorage.setItem(STORE_KEY, JSON.stringify(state));
      } catch (e) { /* storage may be unavailable */ }
    }, 350);
  }

  function saveNow() {
    if (!autosaveOn) return;
    try {
      if (!hasStarted(state)) localStorage.removeItem(STORE_KEY);
      else localStorage.setItem(STORE_KEY, JSON.stringify(state));
    } catch (e) {}
  }

  function loadFromStore() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (!raw) return false;
      var obj = JSON.parse(raw);
      state = E.normalizeLoaded(obj);
      return true;
    } catch (e) { return false; }
  }

  /* ------------------------------------------------------------------ *
   * Step 1 — product form                                               *
   * ------------------------------------------------------------------ */
  function renderProductForm() {
    var host = $('#product-form');
    host.innerHTML = '';
    var s1 = E.SECTION_BY_ID[1];
    var groups = [
      { title: 'Product identification', keys: ['productName', 'productCode', 'synonyms', 'recommendedUse', 'usesAdvisedAgainst'] },
      { title: 'Supplier information', keys: ['supplierName', 'supplierAddress', 'supplierPhone', 'supplierEmail', 'supplierWebsite'] },
      { title: 'Emergency telephone & document control', keys: ['emergencyPhone', 'emergencyContact', 'revisionDate', 'sdsVersion'] }
    ];
    groups.forEach(function (g) {
      host.appendChild(el('h3', { class: 'form-subhead', text: g.title }));
      var grid = el('div', { class: 'form-grid' });
      g.keys.forEach(function (k) {
        var f = s1.fields.filter(function (x) { return x.k === k; })[0];
        if (!f) return;
        var id = 'pf-' + k;
        var wrap = el('div', { class: f.type === 'text' ? 'field' : 'field field-wide' });
        wrap.appendChild(el('label', { for: id, html: esc(f.label) + (f.req ? ' <span class="req">*</span>' : '') }));
        var inp = el('input', { id: id, type: 'text', autocomplete: 'off', dataset: { productField: k } });
        inp.value = state.product[k] || '';
        inp.addEventListener('input', function () {
          state.product[k] = inp.value;
          recompute();
        });
        wrap.appendChild(inp);
        grid.appendChild(wrap);
      });
      host.appendChild(grid);
    });
    var emailEl = $('#pf-supplierEmail'); if (emailEl) emailEl.setAttribute('type', 'email');
    var webEl = $('#pf-supplierWebsite'); if (webEl) webEl.setAttribute('type', 'url');
    var dateEl = $('#pf-revisionDate'); if (dateEl) dateEl.setAttribute('type', 'date');
  }

  /* ------------------------------------------------------------------ *
   * Step 1 — ingredients                                                *
   * ------------------------------------------------------------------ */
  var openHaz = {}; // ingredient index -> hazard panel open?

  function renderIngredients() {
    var host = $('#ingredients');
    host.innerHTML = '';
    state.ingredients.forEach(function (ing, idx) {
      var row = el('div', { class: 'ing-row', dataset: { idx: String(idx) } });
      var main = el('div', { class: 'ing-main' });
      main.appendChild(el('div', { class: 'ing-num', text: String(idx + 1) }));

      function mkInput(field, ph, cls, type) {
        var inp = el('input', { type: type || 'text', placeholder: ph, 'aria-label': ph, class: cls || '', dataset: { ingField: field } });
        inp.value = ing[field] == null ? '' : ing[field];
        if (field === 'pct') { inp.min = '0'; inp.max = '100'; inp.step = '0.1'; }
        inp.addEventListener('input', function () {
          ing[field] = inp.value;
          recompute();
        });
        return inp;
      }

      main.appendChild(mkInput('name', 'Chemical name', 'ing-name'));
      main.appendChild(mkInput('cas', 'CAS No.', 'ing-cas'));
      main.appendChild(mkInput('ec', 'EC No.', 'ing-ec'));
      main.appendChild(mkInput('pct', '% w/w', 'ing-pct', 'number'));
      main.appendChild(mkInput('ate', 'ATE (opt.)', 'ing-ate'));

      var cbi = el('label', { class: 'ing-cbi', title: 'Trade secret (CBI) — withheld under 29 CFR 1910.1200(i)' }, [
        el('input', { type: 'checkbox', dataset: { ingField: 'cbi' } }),
        document.createTextNode(' CBI')
      ]);
      var cbiBox = cbi.querySelector('input');
      cbiBox.checked = !!ing.cbi;
      cbiBox.addEventListener('change', function () { ing.cbi = cbiBox.checked; recompute(); renderIngredients(); });
      main.appendChild(cbi);

      var hazBtn = el('button', { type: 'button', class: 'btn-mini', dataset: { act: 'toggle-hazards' }, text: 'Hazards (' + ing.hazards.length + ')' });
      main.appendChild(hazBtn);
      var rmBtn = el('button', { type: 'button', class: 'btn-mini btn-icon', title: 'Remove ingredient', dataset: { act: 'remove' }, text: '✕' });
      main.appendChild(rmBtn);
      row.appendChild(main);

      if (ing.hazards.length) {
        var chips = el('div', { class: 'ing-chips' });
        ing.hazards.forEach(function (id) {
          var t = D.TAG_BY_ID[id];
          if (!t) return;
          chips.appendChild(el('span', { class: 'hchip', text: t.label + ' (' + t.h + ')' }));
        });
        row.appendChild(chips);
      }

      var panel = el('div', { class: 'ing-hazards', hidden: !openHaz[idx] });
      panel.appendChild(el('div', { class: 'haz-note', text: 'Tick the GHS hazard classes/categories declared for this component. The screening engine adds them up conservatively.' }));
      var grid = el('div', { class: 'haz-grid' });
      D.HAZARD_TAGS.forEach(function (t) {
        var lab = el('label', { class: 'haz-opt' }, [
          el('input', { type: 'checkbox', value: t.id }),
          el('span', { html: esc(t.label) + ' <em>' + t.h + '</em>' })
        ]);
        var box = lab.querySelector('input');
        box.checked = ing.hazards.indexOf(t.id) !== -1;
        box.addEventListener('change', function () {
          var i = ing.hazards.indexOf(t.id);
          if (box.checked && i === -1) ing.hazards.push(t.id);
          if (!box.checked && i !== -1) ing.hazards.splice(i, 1);
          recompute();
          renderIngredients();
        });
        grid.appendChild(lab);
      });
      panel.appendChild(grid);
      row.appendChild(panel);

      rmBtn.addEventListener('click', function () {
        state.ingredients.splice(idx, 1);
        openHaz = {};
        if (!state.ingredients.length) state.ingredients.push({ name: '', cas: '', ec: '', pct: '', cbi: false, ate: '', hazards: [] });
        recompute();
        renderIngredients();
      });
      hazBtn.addEventListener('click', function () {
        openHaz[idx] = !openHaz[idx];
        panel.hidden = !openHaz[idx];
      });

      host.appendChild(row);
    });
  }

  function addIngredient() {
    state.ingredients.push({ name: '', cas: '', ec: '', pct: '', cbi: false, ate: '', hazards: [] });
    openHaz = {};
    renderIngredients();
    recompute();
  }

  /* ------------------------------------------------------------------ *
   * Screening summary                                                   *
   * ------------------------------------------------------------------ */
  function renderScreening() {
    var host = $('#screening');
    if (!host) return;
    host.innerHTML = '';
    var head = el('div', { class: 'screen-head' });
    head.appendChild(el('div', { class: 'screen-stat' }, [
      el('span', { class: 'screen-stat-k', text: 'Signal word' }),
      el('strong', { id: 'screening-signal', text: cls.signalWord || 'None' })
    ]));
    head.appendChild(el('div', { class: 'screen-stat' }, [
      el('span', { class: 'screen-stat-k', text: 'Pictograms' }),
      el('strong', { text: cls.pictograms.length ? cls.pictograms.join(' ') : 'None' })
    ]));
    head.appendChild(el('div', { class: 'screen-stat' }, [
      el('span', { class: 'screen-stat-k', text: 'H statements' }),
      el('strong', { text: String(cls.hList.length) })
    ]));
    head.appendChild(el('div', { class: 'screen-stat' }, [
      el('span', { class: 'screen-stat-k', text: 'Declared total' }),
      el('strong', { text: E.fmtPct(cls.totalPct) + '%' })
    ]));
    host.appendChild(head);

    if (cls.pictograms.length) {
      var row = el('div', { class: 'screen-pictos' });
      cls.pictograms.forEach(function (id) {
        var box = el('div', { class: 'picto-mini', title: id + ' — ' + D.PICTOGRAM_BY_ID[id].name });
        box.appendChild(pictogramSvg(id, 46));
        box.appendChild(el('span', { text: id }));
        row.appendChild(box);
      });
      host.appendChild(row);
    }

    if (cls.items.length) {
      var list = el('ul', { class: 'cls-list' });
      cls.items.forEach(function (it) {
        list.appendChild(el('li', {}, [
          el('strong', { text: it.name + ' — ' + it.catLabel }),
          document.createTextNode(' '),
          el('span', { class: 'cls-h', text: it.h + ' ' + it.hText }),
          el('div', { class: 'cls-basis', text: it.basis })
        ]));
      });
      host.appendChild(list);
    } else {
      host.appendChild(el('p', { class: 'muted small', text: 'No hazard class has been screened yet. Add ingredient rows with a concentration and at least one hazard tag.' }));
    }

    if (cls.warnings.length) {
      var wl = el('ul', { class: 'warn-list' });
      cls.warnings.forEach(function (w) { wl.appendChild(el('li', { text: w })); });
      host.appendChild(wl);
    }
    host.appendChild(el('p', { class: 'screen-foot', text: 'Conservative screening — simplified GHS mixture cut-offs (flammable: Cat 1 ≥95%, Cat 2 ≥60%, Cat 3 ≥25%, Cat 4 ≥10%; skin corrosion ≥5%, skin/eye irritation ≥10%, eye damage ≥3%, carcinogen/mutagen/reproductive ≥0.1%/≥1%, STOT/aspiration ≥10%, aquatic ≥25%, ATE mixture formula). Not the full regulatory algorithm — always verify.' }));
  }

  function pictogramSvg(id, size) {
    var p = D.PICTOGRAM_BY_ID[id];
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 100 100');
    svg.setAttribute('width', size); svg.setAttribute('height', size);
    svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', p.name + ' (' + id + ')');
    var border = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    border.setAttribute('d', D.BORDER_PATH);
    border.setAttribute('fill', '#ffffff');
    border.setAttribute('stroke', '#d0021b');
    border.setAttribute('stroke-width', '6');
    border.setAttribute('stroke-linejoin', 'round');
    svg.appendChild(border);
    p.paths.forEach(function (pp) {
      var path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', pp.d);
      path.setAttribute('fill', pp.fill === '#fff' ? '#ffffff' : '#111111');
      svg.appendChild(path);
    });
    return svg;
  }

  /* ------------------------------------------------------------------ *
   * Step 2 — 16-section form                                            *
   * ------------------------------------------------------------------ */
  function renderSections() {
    var host = $('#sections');
    host.innerHTML = '';
    E.SECTION_DEFS.forEach(function (def) {
      var card = el('section', { class: 'sec-card', dataset: { sec: String(def.id) }, id: 'sec-' + def.id });
      var head = el('button', { type: 'button', class: 'sec-head', 'aria-expanded': def.id === 2 ? 'true' : 'false' }, [
        el('span', { class: 'sec-num', text: 'SECTION ' + def.id }),
        el('span', { class: 'sec-title', text: def.title }),
        el('span', { class: 'sec-status', dataset: { secStatus: String(def.id) }, text: '—' })
      ]);
      card.appendChild(head);
      var body = el('div', { class: 'sec-body' });
      if (def.id !== 2) body.hidden = true;

      if (def.id === 1) {
        body.appendChild(el('p', { class: 'sec-note', html: 'Section 1 is filled from <a href="#product-form-anchor" data-goto-tab="product">Step 1 · Product &amp; ingredients</a> — edit the product and supplier fields there.' }));
        var mirror = el('div', { class: 'sec-mirror', id: 'sec1-mirror' });
        body.appendChild(mirror);
      } else {
        if (def.id === 2) {
          body.appendChild(el('p', { class: 'sec-note', text: 'Auto-filled by the screening engine as you edit ingredients. Hazard statements and other-hazard text stay editable.' }));
        }
        if (def.id === 3) {
          body.appendChild(el('p', { class: 'sec-note', html: 'The composition table is built from the ingredient rows in <a href="#ingredients" data-goto-tab="product">Step 1</a>.' }));
          body.appendChild(el('div', { class: 'sec-mirror', id: 'sec3-mirror' }));
        }
        if (def.id === 9) {
          body.appendChild(el('p', { class: 'sec-note', text: 'Replace “Not determined” with measured or supplier data. Enter units (e.g., °C, hPa, g/cm³).' }));
        }
        var grid = el('div', { class: 'form-grid sec-grid' });
        def.fields.forEach(function (f) {
          var id = 'sf-' + def.id + '-' + f.k;
          var wrap = el('div', { class: 'field' + (f.type === 'area' || f.type === 'lines' ? ' field-wide' : '') });
          var ro = def.id === 2 && (f.k === 'classification' || f.k === 'signalWord' || f.k === 'pictograms');
          wrap.appendChild(el('label', { for: id, html: esc(f.label) + (f.req && !ro ? ' <span class="req">*</span>' : '') }));
          var ctl;
          if (f.type === 'area' || f.type === 'lines') {
            ctl = el('textarea', { id: id, rows: f.type === 'lines' ? 3 : 2, spellcheck: 'false', placeholder: f.auto ? 'Auto-filled from your formulation — or type your own text.' : '' });
            if (ro) ctl.setAttribute('readonly', '');
            ctl.dataset.autoField = f.k;
            ctl.dataset.sec = String(def.id);
            if (ro) ctl.classList.add('ro');
            ctl.value = state.sections[def.id][f.k] || '';
            ctl.addEventListener('input', function () {
              state.sections[def.id][f.k] = ctl.value;
              if (!ro) state.touched[def.id + '.' + f.k] = true;
              recompute();
            });
          } else {
            ctl = el('input', { id: id, type: 'text', autocomplete: 'off' });
            ctl.dataset.autoField = f.k;
            ctl.dataset.sec = String(def.id);
            if (ro) { ctl.setAttribute('readonly', ''); ctl.classList.add('ro'); }
            ctl.value = state.sections[def.id][f.k] || '';
            ctl.addEventListener('input', function () {
              state.sections[def.id][f.k] = ctl.value;
              if (!ro) state.touched[def.id + '.' + f.k] = true;
              recompute();
            });
          }
          wrap.appendChild(ctl);
          grid.appendChild(wrap);
        });
        body.appendChild(grid);
      }
      card.appendChild(body);
      head.addEventListener('click', function () {
        var open = body.hidden;
        body.hidden = !open;
        head.setAttribute('aria-expanded', open ? 'true' : 'false');
        card.classList.toggle('open', open);
      });
      if (def.id === 2) card.classList.add('open');
      host.appendChild(card);
    });
    updateSecMirrors();
  }

  function updateSecMirrors() {
    var m1 = $('#sec1-mirror');
    if (m1) {
      m1.innerHTML = '';
      var keys = ['productName', 'productCode', 'recommendedUse', 'supplierName', 'supplierAddress', 'emergencyPhone', 'revisionDate', 'sdsVersion'];
      keys.forEach(function (k) {
        var f = E.SECTION_BY_ID[1].fields.filter(function (x) { return x.k === k; })[0];
        var v = (state.product[k] || '').trim();
        m1.appendChild(el('div', { class: 'mirror-row' }, [
          el('span', { class: 'mirror-k', text: f ? f.label : k }),
          el('span', { class: 'mirror-v', text: v || '—' })
        ]));
      });
    }
    var m3 = $('#sec3-mirror');
    if (m3) {
      m3.innerHTML = '';
      var rows = (state.ingredients || []).filter(function (i) { return (i.name || '').trim() || E.num(i.pct) > 0; });
      if (!rows.length) {
        m3.appendChild(el('p', { class: 'muted small', text: 'No ingredients yet — add them in Step 1.' }));
      } else {
        var tbl = el('table', { class: 'comp-table' });
        tbl.innerHTML = '<thead><tr><th>Chemical name</th><th>CAS No.</th><th>EC No.</th><th>% w/w</th><th>Declared hazard classification</th></tr></thead>';
        var tb = el('tbody');
        rows.forEach(function (ing) {
          var haz = (ing.hazards || []).map(function (id) { return D.TAG_BY_ID[id]; }).filter(Boolean)
            .map(function (t) { return t.label + ' (' + t.h + ')'; }).join('; ') || 'Not classified (no hazard tags)';
          var name = ing.cbi ? 'Trade secret — withheld (CBI)' : (ing.name || '—');
          tb.appendChild(el('tr', {}, [
            el('td', { text: name }),
            el('td', { text: ing.cbi ? '—' : (ing.cas || '—') }),
            el('td', { text: ing.cbi ? '—' : (ing.ec || '—') }),
            el('td', { text: (ing.pct === '' ? '—' : ing.pct + '%') }),
            el('td', { text: ing.cbi ? 'Trade secret — withheld (CBI)' : haz })
          ]));
        });
        tbl.appendChild(tb);
        m3.appendChild(tbl);
      }
    }
  }

  function updateProgress() {
    var st = E.sectionStatus(state, cls);
    var done = st.filter(function (s) { return s.done; }).length;
    if ($('#progress-bar')) $('#progress-bar').style.width = Math.round(done / 16 * 100) + '%';
    if ($('#progress-text')) $('#progress-text').textContent = done + ' of 16 sections ready';
    st.forEach(function (s) {
      var badge = document.querySelector('[data-sec-status="' + s.id + '"]');
      if (!badge) return;
      badge.textContent = s.done ? '✓ ready' : s.filled + '/' + s.total;
      badge.classList.toggle('ok', s.done);
    });
    // mirror sync when product/ingredients change
    updateSecMirrors();
  }

  /* ------------------------------------------------------------------ *
   * Step 3 — GHS label options & preview                                *
   * ------------------------------------------------------------------ */
  var labelPreviewHost = null;

  function renderLabelOptions() {
    var host = $('#label-options');
    if (!host) return;
    var L = state.label;
    host.innerHTML = '';

    var presetWrap = el('div', { class: 'field' });
    presetWrap.appendChild(el('label', { for: 'label-preset', text: 'Label size' }));
    var sel = el('select', { id: 'label-preset' });
    Object.keys(D.LABEL_PRESETS).forEach(function (id) {
      var o = el('option', { value: id, text: D.LABEL_PRESETS[id].name });
      if (L.preset === id) o.selected = true;
      sel.appendChild(o);
    });
    sel.addEventListener('change', function () {
      state.label.preset = sel.value;
      recompute();
      renderLabelPreview();
    });
    presetWrap.appendChild(sel);
    host.appendChild(presetWrap);

    var swWrap = el('div', { class: 'field' });
    swWrap.appendChild(el('label', { for: 'label-signal', text: 'Signal word' }));
    var sw = el('select', { id: 'label-signal' });
    [['', 'Auto — from screening (' + (cls.signalWord || 'none') + ')'], ['Danger', 'Danger'], ['Warning', 'Warning'], ['none', 'None']].forEach(function (o) {
      var opt = el('option', { value: o[0], text: o[1] });
      if ((L.signalWordOverride || '') === o[0]) opt.selected = true;
      sw.appendChild(opt);
    });
    sw.addEventListener('change', function () {
      state.label.signalWordOverride = sw.value;
      recompute();
      renderLabelPreview();
    });
    swWrap.appendChild(sw);
    host.appendChild(swWrap);

    // pictograms toggle
    var pWrap = el('div', { class: 'field field-wide' });
    pWrap.appendChild(el('label', { text: 'Pictograms (click to toggle)' }));
    var pRow = el('div', { class: 'picto-toggles' });
    D.GHS_PICTOGRAMS.forEach(function (p) {
      var on = L.pictograms.indexOf(p.id) !== -1;
      var b = el('button', { type: 'button', class: 'picto-toggle' + (on ? ' on' : ''), title: p.id + ' — ' + p.name, 'aria-pressed': on ? 'true' : 'false', dataset: { picto: p.id } }, [pictogramSvg(p.id, 40), el('span', { text: p.id })]);
      b.addEventListener('click', function () {
        var i = state.label.pictograms.indexOf(p.id);
        if (i === -1) state.label.pictograms.push(p.id);
        else state.label.pictograms.splice(i, 1);
        state.label.pictogramsTouched = true;
        recompute();
        renderLabelOptions();
      });
      pRow.appendChild(b);
    });
    pWrap.appendChild(pRow);
    host.appendChild(pWrap);

    // H statements checklist
    host.appendChild(statementList('H', 'Hazard statements', cls.hList.map(function (h) { return h.code; }), L.hCodes, D.H_STATEMENTS, 'hTouched', 'hCodes'));
    // P statements checklist
    host.appendChild(statementList('P', 'Precautionary statements', cls.pList.map(function (p) { return p.code; }), L.pCodes, D.P_STATEMENTS, 'pTouched', 'pCodes'));

    // extra text fields
    var extra = el('div', { class: 'form-grid label-extra' });
    [['lot', 'Lot / batch number', 'e.g., LOT-2026-014'], ['fillDate', 'Fill date', 'e.g., 2026-12-23'], ['netContents', 'Net contents / volume', 'e.g., 1 L (33.8 fl oz)']].forEach(function (x) {
      var f = el('div', { class: 'field' });
      f.appendChild(el('label', { for: 'label-' + x[0], text: x[1] }));
      var inp = el('input', { id: 'label-' + x[0], type: 'text', placeholder: x[2], autocomplete: 'off' });
      inp.value = state.label[x[0]] || '';
      inp.addEventListener('input', function () {
        state.label[x[0]] = inp.value;
        scheduleAutosave();
        renderLabelPreview();
      });
      f.appendChild(inp);
      extra.appendChild(f);
    });
    host.appendChild(extra);

    var reset = el('button', { type: 'button', class: 'btn-secondary btn-sm', id: 'label-reset', text: 'Reset label to screening suggestion' });
    reset.addEventListener('click', function () {
      E.syncLabel(state, cls, true);
      recompute();
      renderLabelOptions();
      toast('Label statements reset to the screening suggestion.');
    });
    host.appendChild(reset);

    var note = el('p', { class: 'muted small', text: 'Pictograms, hazard statements and precautionary statements start from the screening result — untick or add any statement as needed for the final label.' });
    host.appendChild(note);
  }

  function statementList(kind, title, suggested, current, dict, touchKey, listKey) {
    var wrap = el('div', { class: 'field field-wide' });
    wrap.appendChild(el('label', { text: title }));
    var list = el('div', { class: 'stmt-list', dataset: { stmtKind: kind } });
    var codes = [];
    suggested.forEach(function (c) { if (codes.indexOf(c) === -1) codes.push(c); });
    (current || []).forEach(function (c) { if (codes.indexOf(c) === -1) codes.push(c); });
    if (!codes.length) {
      list.appendChild(el('p', { class: 'muted small', text: 'No ' + title.toLowerCase() + ' yet — add from the screening or pick one below.' }));
    }
    codes.forEach(function (code) {
      var checked = current.indexOf(code) !== -1;
      var lab = el('label', { class: 'stmt-opt' }, [
        el('input', { type: 'checkbox', value: code }),
        el('span', { html: '<strong>' + esc(code) + '</strong> ' + esc(dict[code] || '') })
      ]);
      var box = lab.querySelector('input');
      box.checked = checked;
      box.dataset.code = code;
      box.addEventListener('change', function () {
        var i = state.label[listKey].indexOf(code);
        if (box.checked && i === -1) state.label[listKey].push(code);
        if (!box.checked && i !== -1) state.label[listKey].splice(i, 1);
        state.label[touchKey] = true;
        recompute();
        renderLabelPreview();
      });
      list.appendChild(lab);
    });
    wrap.appendChild(list);

    var addSel = el('select', { class: 'stmt-add', 'aria-label': 'Add ' + kind + ' statement' });
    addSel.appendChild(el('option', { value: '', text: 'Add ' + kind + ' statement…' }));
    Object.keys(dict).forEach(function (code) {
      if (codes.indexOf(code) !== -1) return;
      addSel.appendChild(el('option', { value: code, text: code + ' — ' + dict[code] }));
    });
    addSel.addEventListener('change', function () {
      if (!addSel.value) return;
      state.label[listKey].push(addSel.value);
      state.label[touchKey] = true;
      recompute();
      renderLabelOptions();
    });
    wrap.appendChild(addSel);
    return wrap;
  }

  /* ---------------------- label layout engine ----------------------- */
  var LABEL_TYPO = {
    '4x6': { name: 17, sub: 8.2, signal: 14.5, picto: 56, h: 8.6, p: 7.6, supplier: 7.2, draft: 6.2, lot: 6.8 },
    '2x4': { name: 10.5, sub: 5.8, signal: 9.5, picto: 30, h: 5.9, p: 5.5, supplier: 5.2, draft: 4.6, lot: 5.2 },
    '4x2': { name: 12.5, sub: 6.3, signal: 10.5, picto: 38, h: 6.9, p: 6.3, supplier: 6.0, draft: 5.0, lot: 5.8 }
  };

  var measureCtx = document.createElement('canvas').getContext('2d');
  function measureText(text, size, bold) {
    // Measure at 100px and scale linearly: canvas measurement at tiny font sizes
    // (e.g. 4px on a 2×4 in label) is quantised and under-reads the real width.
    measureCtx.font = (bold ? '700 ' : '400 ') + '100px Helvetica, Arial, sans-serif';
    return measureCtx.measureText(String(text == null ? '' : text)).width * (size / 100);
  }

  function wrapWords(text, maxWidth, size, bold) {
    // 5% safety margin: canvas measurement at tiny font sizes can under-read the
    // PDF Helvetica advance widths by a few percent.
    var lim = maxWidth * 0.95;
    var out = [];
    String(text == null ? '' : text).split('\n').forEach(function (para) {
      var words = para.split(/\s+/).filter(function (w) { return w.length > 0; });
      if (!words.length) { out.push(''); return; }
      var line = '';
      words.forEach(function (w) {
        var test = line ? line + ' ' + w : w;
        if (measureText(test, size, bold) <= lim || !line) {
          if (measureText(test, size, bold) > lim && !line) {
            // break a single very long word by characters
            var chunk = '';
            for (var i = 0; i < w.length; i++) {
              if (measureText(chunk + w[i], size, bold) > lim && chunk) { out.push(chunk); chunk = w[i]; }
              else chunk += w[i];
            }
            line = chunk;
          } else line = test;
        } else {
          out.push(line);
          line = w;
        }
      });
      if (line) out.push(line);
    });
    return out;
  }

  function computeLabelOps(content, w, h, scale, typoKey) {
    var ty = LABEL_TYPO[typoKey];
    var ops = [];
    var pad = Math.max(5, w * 0.035);
    var maxW = w - pad * 2;
    var y = pad;
    var gap = Math.max(1.5, 2.4 * scale);
    var lineH = 1.25;

    ops.push({ t: 'rect', x: 1.2, y: 1.2, w: w - 2.4, h: h - 2.4, lw: 1.1 });

    if (content.logo && content.logo.dataUrl) {
      var lw = Math.min(maxW * 0.30, 84 * scale);
      var lh = lw / (content.logo.aspect || 2);
      if (lh > h * 0.16) { lh = h * 0.16; lw = lh * (content.logo.aspect || 2); }
      ops.push({ t: 'image', x: w - pad - lw, y: pad, w: lw, h: lh, src: content.logo.dataUrl });
      y = Math.max(y, pad + lh + gap);
    }

    function textBlock(str, size, bold, color, opts) {
      opts = opts || {};
      var lines = wrapWords(str, opts.width || maxW, size, bold);
      if (opts.maxLines && lines.length > opts.maxLines) lines = lines.slice(0, opts.maxLines);
      lines.forEach(function (ln) {
        var lh = size * (opts.lineH || lineH);
        ops.push({ t: 'text', x: pad, y: y + size * 0.8, text: ln, size: size, bold: !!bold, color: color || '#111111' });
        y += lh;
      });
    }

    // product name
    textBlock(content.productName, ty.name * scale, true, '#111111', { maxLines: 3 });
    // code / synonym line
    var sub = [content.productCode ? 'Code ' + content.productCode : '', content.synonym].filter(Boolean).join('  ·  ');
    if (sub) textBlock(sub, ty.sub * scale, false, '#374151', { lineH: 1.2 });
    y += gap;

    // pictograms
    if (content.pictograms.length) {
      var ps = ty.picto * scale;
      var pgap = Math.max(2.5, 5 * scale);
      var perRow = Math.max(1, Math.floor((maxW + pgap) / (ps + pgap)));
      var idx = 0;
      while (idx < content.pictograms.length) {
        var n = Math.min(perRow, content.pictograms.length - idx);
        var rowW = n * ps + (n - 1) * pgap;
        var x0 = pad + (maxW - rowW) / 2;
        for (var i = 0; i < n; i++) {
          ops.push({ t: 'picto', x: x0 + i * (ps + pgap), y: y, size: ps, id: content.pictograms[idx + i] });
        }
        y += ps + Math.max(2, 4 * scale);
        idx += n;
      }
      y += gap * 0.4;
    }

    // signal word
    if (content.signalWord) {
      textBlock(content.signalWord, ty.signal * scale, true, '#9b1c1c', { lineH: 1.18 });
      y += gap * 0.3;
    }

    // hazard statements
    content.hLines.forEach(function (hl) {
      textBlock(hl.code + '  ' + hl.text, ty.h * scale, false, '#111111', { lineH: 1.22 });
      y += Math.max(0.5, 0.8 * scale);
    });
    if (content.hLines.length) y += gap * 0.4;

    // precautionary statements
    content.pLines.forEach(function (pl) {
      textBlock(pl.code + '  ' + pl.text, ty.p * scale, false, '#1f2937', { lineH: 1.2 });
      y += Math.max(0.4, 0.6 * scale);
    });
    if (content.pLines.length) y += gap * 0.4;

    // supplier block
    content.supplier.forEach(function (s, i) {
      textBlock(s, ty.supplier * scale, i === 0, '#111111', { lineH: 1.18 });
    });
    y += gap * 0.3;

    // lot / date / net contents
    var extra = [];
    if (content.lot) extra.push('Lot: ' + content.lot);
    if (content.fillDate) extra.push('Filled: ' + content.fillDate);
    if (content.netContents) extra.push('Net: ' + content.netContents);
    if (extra.length) textBlock(extra.join('  ·  '), ty.lot * scale, false, '#111111', { lineH: 1.18 });

    // draft line
    textBlock(content.draftLine, ty.draft * scale, false, '#6b7280', { lineH: 1.15 });

    return { ops: ops, used: y + pad };
  }

  function fitLabel(content, w, h, typoKey) {
    for (var s = 1; s >= 0.6 - 1e-9; s -= 0.04) {
      var r = computeLabelOps(content, w, h, s, typoKey);
      if (r.used <= h + 0.5) return { scale: s, ops: r.ops };
    }
    // last resort: truncate precautionary statements until it fits
    for (var keep = content.pLines.length - 1; keep >= 0; keep--) {
      var c2 = Object.assign({}, content, { pLines: content.pLines.slice(0, keep).concat(keep < content.pLines.length ? [{ code: '', text: '+' + (content.pLines.length - keep) + ' more precautionary statements — see SDS' }] : []) });
      var r2 = computeLabelOps(c2, w, h, 0.6, typoKey);
      if (r2.used <= h + 0.5) return { scale: 0.6, ops: r2.ops };
    }
    var r3 = computeLabelOps(content, w, h, 0.55, typoKey);
    return { scale: 0.55, ops: r3.ops };
  }

  /* ---------------------- SVG preview ------------------------------- */
  var SVG_NS = 'http://www.w3.org/2000/svg';
  function svgEl(tag, attrs) {
    var n = document.createElementNS(SVG_NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    return n;
  }

  function appendOpsToSvg(g, ops, ox, oy) {
    ops.forEach(function (op) {
      if (op.t === 'rect') {
        g.appendChild(svgEl('rect', { x: ox + op.x, y: oy + op.y, width: op.w, height: op.h, fill: '#ffffff', stroke: '#111111', 'stroke-width': op.lw || 1 }));
      } else if (op.t === 'text') {
        var t = svgEl('text', {
          x: ox + op.x, y: oy + op.y, 'font-family': 'Helvetica, Arial, sans-serif',
          'font-size': op.size.toFixed(2), 'font-weight': op.bold ? '700' : '400', fill: op.color || '#111111'
        });
        t.textContent = op.text;
        g.appendChild(t);
      } else if (op.t === 'image') {
        g.appendChild(svgEl('image', { x: (ox + op.x).toFixed(2), y: (oy + op.y).toFixed(2), width: op.w.toFixed(2), height: op.h.toFixed(2), href: op.src, preserveAspectRatio: 'xMidYMid meet' }));
      } else if (op.t === 'picto') {
        var pg = svgEl('g', { transform: 'translate(' + (ox + op.x).toFixed(2) + ' ' + oy + op.y.toFixed(2) + ') scale(' + (op.size / 100).toFixed(4) + ')' });
        pg.appendChild(svgEl('path', { d: D.BORDER_PATH, fill: '#ffffff', stroke: '#d0021b', 'stroke-width': '6', 'stroke-linejoin': 'round' }));
        var p = D.PICTOGRAM_BY_ID[op.id];
        if (p) p.paths.forEach(function (pp) {
          pg.appendChild(svgEl('path', { d: pp.d, fill: pp.fill === '#fff' ? '#ffffff' : '#111111' }));
        });
        g.appendChild(pg);
      }
    });
  }

  function renderLabelPreview() {
    var host = $('#label-preview');
    if (!host) return;
    var preset = D.LABEL_PRESETS[state.label.preset] || D.LABEL_PRESETS['4x6'];
    var content = labelContentWithPro();
    var svg = svgEl('svg', { xmlns: SVG_NS, viewBox: '0 0 ' + preset.w + ' ' + preset.h, role: 'img', 'aria-label': 'GHS label preview' });
    svg.setAttribute('class', 'label-svg');
    var bg = svgEl('rect', { x: 0, y: 0, width: preset.w, height: preset.h, fill: '#ffffff' });
    svg.appendChild(bg);

    if (preset.kind === 'single') {
      var fit = fitLabel(content, preset.w, preset.h, state.label.preset);
      var g = svgEl('g', {});
      appendOpsToSvg(g, fit.ops, 0, 0);
      svg.appendChild(g);
      host.dataset.fit = fit.scale.toFixed(2);
    } else {
      // Letter 4-up — 4 cells of 4×2 in, 2×2 centred on a Letter page
      var cw = preset.cellW, ch = preset.cellH;
      var totalH = ch * 2 + 24;
      var topY = (preset.h - totalH) / 2;
      var positions = [
        [18, topY], [18 + cw + 18, topY],
        [18, topY + ch + 24], [18 + cw + 18, topY + ch + 24]
      ];
      var fit2 = fitLabel(content, cw, ch, '4x2');
      positions.forEach(function (pos) {
        var g = svgEl('g', {});
        appendOpsToSvg(g, fit2.ops, pos[0], pos[1]);
        svg.appendChild(g);
        // trim marks
        [[0, 0], [1, 0], [0, 1], [1, 1]].forEach(function (c) {
          var cx = pos[0] + c[0] * cw, cy = pos[1] + c[1] * ch;
          svg.appendChild(svgEl('line', { x1: cx - 4, y1: cy, x2: cx + 4, y2: cy, stroke: '#9ca3af', 'stroke-width': 0.5 }));
          svg.appendChild(svgEl('line', { x1: cx, y1: cy - 4, x2: cx, y2: cy + 4, stroke: '#9ca3af', 'stroke-width': 0.5 }));
        });
      });
      host.dataset.fit = fit2.scale.toFixed(2);
    }
    host.innerHTML = '';
    host.appendChild(svg);
    if ($('#label-meta')) {
      var mm = (preset.w / 72).toFixed(2) + ' × ' + (preset.h / 72).toFixed(2) + ' in · ' + preset.name + ' · ' +
        content.pictograms.length + ' pictogram(s) · ' + content.hLines.length + ' H · ' + content.pLines.length + ' P';
      $('#label-meta').textContent = mm;
    }
  }

  /* ------------------------------------------------------------------ *
   * PDF text helpers                                                    *
   * ------------------------------------------------------------------ */
  function safeText(str) {
    return String(str == null ? '' : str)
      .replace(/\u2264/g, '<=').replace(/\u2265/g, '>=').replace(/\u2192/g, '->')
      .replace(/[^\t\n\r\x20-\x7E\xA0-\xFF\u2018\u2019\u201C\u201D\u2013\u2014\u2026]/g, '?');
  }

  /* ------------------------- SDS PDF --------------------------------- */
  async function buildSdsPdf() {
    var PDFLib = window.PDFLib;
    var PDFDocument = PDFLib.PDFDocument, StandardFonts = PDFLib.StandardFonts, rgb = PDFLib.rgb, degrees = PDFLib.degrees;

    var doc = await PDFDocument.create();
    var font = await doc.embedFont(StandardFonts.Helvetica);
    var bold = await doc.embedFont(StandardFonts.HelveticaBold);
    var W = 612, H = 792, M = 48, TOP = 54, BOTTOM = 58;
    var contentW = W - 2 * M;
    var ink = rgb(0.07, 0.08, 0.11), muted = rgb(0.35, 0.38, 0.44), rule = rgb(0.80, 0.82, 0.86);
    var accent = rgb(0.72, 0.06, 0.10), barBg = rgb(0.10, 0.13, 0.20), softBg = rgb(0.97, 0.94, 0.94);
    var product = state.product;
    var pages = [];
    var page = null, y = 0;
    var sdsLogo = activeLogo();
    var sdsLogoImg = sdsLogo ? await embedLogoImage(doc, sdsLogo.dataUrl) : null;

    function watermark(pg) {
      pg.drawText('DRAFT', { x: 150, y: 250, size: 118, font: bold, color: rgb(0.72, 0.74, 0.80), opacity: 0.32, rotate: degrees(38) });
    }

    function newPage() {
      page = doc.addPage([W, H]);
      pages.push(page);
      watermark(page);
      if (pages.length > 1) {
        var hdr = safeText((product.productName || 'Safety Data Sheet') + ' — Safety Data Sheet (DRAFT)');
        page.drawText(hdr.slice(0, 90), { x: M, y: H - 34, size: 7.5, font, color: muted });
        page.drawText('OSHA HazCom 2012 · 29 CFR 1910.1200(g)', { x: W - M - font.widthOfTextAtSize('OSHA HazCom 2012 · 29 CFR 1910.1200(g)', 7.5), y: H - 34, size: 7.5, font, color: muted });
        page.drawLine({ start: { x: M, y: H - 40 }, end: { x: W - M, y: H - 40 }, thickness: 0.6, color: rule });
      }
      y = H - TOP;
    }

    function need(h) {
      if (y - h < BOTTOM) newPage();
    }

    function drawLines(lines, opt) {
      opt = opt || {};
      var size = opt.size || 8.8, lh = size * (opt.lineH || 1.34);
      lines.forEach(function (ln) {
        need(lh);
        page.drawText(safeText(ln), { x: opt.x != null ? opt.x : M, y: y - size * 0.8, size: size, font: opt.bold ? bold : font, color: opt.color || ink });
        y -= lh;
      });
    }

    function wrapFor(text, width, size, isBold) {
      var lim = width * 0.97;
      var lines = [];
      String(text == null ? '' : text).split('\n').forEach(function (para) {
        var words = para.split(/\s+/).filter(Boolean);
        if (!words.length) { lines.push(''); return; }
        var line = '';
        words.forEach(function (w) {
          var test = line ? line + ' ' + w : w;
          if (measureText(test, size, isBold) <= lim || !line) line = test;
          else { lines.push(line); line = w; }
        });
        if (line) lines.push(line);
      });
      return lines;
    }

    function para(text, opt) {
      opt = opt || {};
      var size = opt.size || 8.8;
      var lines = wrapFor(text, opt.width || contentW, size, !!opt.bold);
      drawLines(lines, { size: size, bold: opt.bold, color: opt.color, x: opt.x, lineH: opt.lineH });
      y -= (opt.after != null ? opt.after : 5);
    }

    function heading(num, title) {
      need(30);
      page.drawRectangle({ x: M, y: y - 17, width: contentW, height: 17, color: barBg });
      page.drawText(safeText('SECTION ' + num + ' — ' + title.toUpperCase()), { x: M + 6, y: y - 12.2, size: 8.6, font: bold, color: rgb(1, 1, 1) });
      y -= 23;
    }

    function drawPictoPdf(pg, id, x, top, size) {
      var s = size / 100;
      pg.drawSvgPath(D.BORDER_PATH, { x: x, y: top, scale: s, color: rgb(1, 1, 1), borderColor: rgb(0.816, 0.008, 0.106), borderWidth: 6 * s });
      var p = D.PICTOGRAM_BY_ID[id];
      if (p) p.paths.forEach(function (pp) {
        var fill = pp.fill === '#fff' ? rgb(1, 1, 1) : rgb(0.067, 0.067, 0.067);
        pg.drawSvgPath(pp.d, { x: x, y: top, scale: s, color: fill });
      });
    }

    function fieldRow(label, value, opt) {
      opt = opt || {};
      need(24);
      page.drawText(safeText(label.toUpperCase()), { x: M, y: y - 6.6, size: 6.6, font: bold, color: muted });
      y -= 10.5;
      var v = (value == null ? '' : String(value)).trim();
      para(v || '—', { size: opt.size || 8.6, after: opt.after != null ? opt.after : 6 });
    }

    /* ---- Page 1 title block ---- */
    newPage();
    if (sdsLogoImg) {
      var slsc = Math.min(110 / (sdsLogoImg.width || 200), 28 / (sdsLogoImg.height || 60));
      var slw = (sdsLogoImg.width || 200) * slsc, slh = (sdsLogoImg.height || 60) * slsc;
      page.drawImage(sdsLogoImg, { x: W - M - slw, y: H - 46 - slh + 2, width: slw, height: slh });
      y -= (slh + 4);
    }
    page.drawText('SAFETY DATA SHEET — DRAFT', { x: M, y: y - 12, size: 11, font: bold, color: accent });
    y -= 20;
    var titleLines = wrapFor(product.productName || 'Product name', contentW, 21, true);
    drawLines(titleLines.slice(0, 3), { size: 21, bold: true, lineH: 1.12 });
    y -= 4;
    para('16-section format · OSHA Hazard Communication Standard, 29 CFR 1910.1200(g)', { size: 8.6, color: muted, after: 2 });
    para('Revision date: ' + (product.revisionDate || '—') + '   ·   Version: ' + (product.sdsVersion || '1.0') + (product.productCode ? '   ·   Product code: ' + product.productCode : ''), { size: 8.6, color: muted, after: 8 });

    // DRAFT notice box
    need(46);
    var notice = 'DRAFT authoring helper — not legal/regulatory compliance certification. Always verify final SDS & GHS classifications with a qualified EHS/regulatory professional.';
    var nLines = wrapFor(notice, contentW - 16, 8, true);
    var boxH = nLines.length * 10.2 + 12;
    page.drawRectangle({ x: M, y: y - boxH, width: contentW, height: boxH, color: softBg, borderColor: accent, borderWidth: 0.9 });
    for (var i = 0; i < nLines.length; i++) {
      page.drawText(safeText(nLines[i]), { x: M + 8, y: y - 13 - i * 10.2, size: 8, font: bold, color: accent });
    }
    y -= boxH + 12;

    /* ---- Sections ---- */
    E.SECTION_DEFS.forEach(function (def) {
      heading(def.id, def.title);
      if (def.id === 1) {
        def.fields.forEach(function (f) {
          var v = state.product[f.k];
          if (!v && !f.req) return;
          fieldRow(f.label, v, { after: 4 });
        });
      } else if (def.id === 3) {
        var rows = (state.ingredients || []).filter(function (i) { return (i.name || '').trim() || E.num(i.pct) > 0; });
        // column x positions
        var cols = [
          { x: M, w: 178, label: 'Chemical name' },
          { x: M + 182, w: 60, label: 'CAS No.' },
          { x: M + 246, w: 60, label: 'EC No.' },
          { x: M + 310, w: 40, label: '% w/w' },
          { x: M + 354, w: contentW - 354, label: 'Hazard classification' }
        ];
        need(20);
        page.drawLine({ start: { x: M, y: y }, end: { x: W - M, y: y }, thickness: 0.6, color: rule });
        cols.forEach(function (c) {
          page.drawText(c.label, { x: c.x + 2, y: y - 9, size: 6.6, font: bold, color: muted });
        });
        y -= 12;
        page.drawLine({ start: { x: M, y: y }, end: { x: W - M, y: y }, thickness: 0.4, color: rule });
        y -= 3;
        rows.forEach(function (ing) {
          var haz = (ing.hazards || []).map(function (id) { return D.TAG_BY_ID[id]; }).filter(Boolean)
            .map(function (t) { return t.label + ' (' + t.h + ')'; }).join('; ');
          var name = ing.cbi ? 'Trade secret — withheld (CBI)' : (ing.name || '—');
          var cas = ing.cbi ? 'CBI' : (ing.cas || '—');
          var ec = ing.cbi ? 'CBI' : (ing.ec || '—');
          var pct = (ing.pct === '' ? '—' : ing.pct + '%');
          var hazText = ing.cbi ? 'Trade secret — withheld (CBI)' : (haz || 'Not classified (no hazard tags)');
          var size = 7.5, lh = size * 1.25;
          var cLines = cols.map(function (c, ci) {
            var raw = [name, cas, ec, pct, hazText][ci];
            return wrapFor(raw, c.w, size, false);
          });
          var maxLines = Math.max.apply(null, cLines.map(function (l) { return l.length; }));
          need(maxLines * lh + 4);
          for (var li = 0; li < maxLines; li++) {
            cols.forEach(function (c, ci) {
              if (cLines[ci][li] != null) {
                page.drawText(safeText(cLines[ci][li]), { x: c.x + 2, y: y - size * 0.8, size: size, font: ci === 0 ? bold : font, color: ink });
              }
            });
            y -= lh;
          }
          y -= 2.5;
          page.drawLine({ start: { x: M, y: y }, end: { x: W - M, y: y }, thickness: 0.3, color: rule });
          y -= 2;
        });
        y -= 6;
        fieldRow('Composition note', state.sections[3].compositionNote || '');
      } else {
        def.fields.forEach(function (f) {
          var v = (state.sections[def.id] || {})[f.k];
          if (v === '' || v == null) { if (f.req) fieldRow(f.label, ''); return; }
          if (f.type === 'text') fieldRow(f.label, v, { after: 4 });
          else {
            page.drawText(safeText(f.label.toUpperCase()), { x: M, y: y - 6.6, size: 6.6, font: bold, color: muted });
            y -= 10.5;
            para(v, { size: 8.6, after: 5 });
          }
        });
        if (def.id === 2 && cls.pictograms.length) {
          var ps = 36, pgap = 12;
          var rowW = cls.pictograms.length * ps + (cls.pictograms.length - 1) * pgap;
          need(ps + 14);
          page.drawText('PICTOGRAMS', { x: M, y: y - 6.6, size: 6.6, font: bold, color: muted });
          y -= 11;
          var px0 = M + Math.max(0, (contentW - rowW) / 2);
          cls.pictograms.forEach(function (id, i) {
            drawPictoPdf(page, id, px0 + i * (ps + pgap), H - y, ps);
          });
          y -= ps + 8;
        }
      }
      y -= 4;
    });

    need(26);
    page.drawLine({ start: { x: M, y: y }, end: { x: W - M, y: y }, thickness: 0.5, color: rule });
    y -= 10;
    para('— End of Safety Data Sheet (DRAFT) —', { size: 8, color: muted, after: 4 });
    para(E.DISCLAIMER_TEXT, { size: 8, color: muted });

    /* ---- footers ---- */
    var total = pages.length;
    pages.forEach(function (pg, i) {
      pg.drawLine({ start: { x: M, y: 42 }, end: { x: W - M, y: 42 }, thickness: 0.5, color: rule });
      var foot = 'DRAFT — verify before use. Not a legal/regulatory compliance certification. Always verify final SDS & GHS classifications with a qualified EHS/regulatory professional.';
      pg.drawText(safeText(foot), { x: M, y: 31, size: 5.9, font, color: muted });
      pg.drawText('Generated locally with SDSOrbit — no data uploaded', { x: M, y: 21, size: 5.9, font, color: muted });
      var pn = 'Page ' + (i + 1) + ' of ' + total;
      pg.drawText(pn, { x: W - M - font.widthOfTextAtSize(pn, 7.5), y: 31, size: 7.5, font, color: muted });
    });

    doc.setTitle(safeText((product.productName || 'Safety Data Sheet') + ' — SDS (DRAFT)'));
    doc.setAuthor(safeText(product.supplierName || 'SDSOrbit user'));
    doc.setSubject('Safety Data Sheet (DRAFT) — OSHA HazCom 2012 16-section format');
    doc.setCreator('SDSOrbit (local, client-side)');
    doc.setProducer('pdf-lib');

    return await doc.save();
  }

  /* ------------------------ Label PDF -------------------------------- */
  function rgbHex(hex) {
    var h = hex.replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    return [parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255];
  }

  function drawOpsOnPdf(PDFLib, page, pageH, ops, ox, oy, font, bold, logoImg) {
    var rgb = PDFLib.rgb;
    ops.forEach(function (op) {
      if (op.t === 'image') {
        if (logoImg) page.drawImage(logoImg, { x: ox + op.x, y: pageH - (oy + op.y) - op.h, width: op.w, height: op.h });
      } else if (op.t === 'rect') {
        page.drawRectangle({ x: ox + op.x, y: pageH - (oy + op.y) - op.h, width: op.w, height: op.h, borderColor: rgb(0.07, 0.07, 0.07), borderWidth: op.lw || 1, color: undefined });
      } else if (op.t === 'text') {
        var c = rgbHex(op.color || '#111111');
        page.drawText(safeText(op.text), { x: ox + op.x, y: pageH - (oy + op.y), size: op.size, font: op.bold ? bold : font, color: rgb(c[0], c[1], c[2]) });
      } else if (op.t === 'picto') {
        var s = op.size / 100;
        var top = pageH - (oy + op.y);
        page.drawSvgPath(D.BORDER_PATH, { x: ox + op.x, y: top, scale: s, color: rgb(1, 1, 1), borderColor: rgb(0.816, 0.008, 0.106), borderWidth: 6 * s });
        var p = D.PICTOGRAM_BY_ID[op.id];
        if (p) p.paths.forEach(function (pp) {
          var fill = pp.fill === '#fff' ? rgb(1, 1, 1) : rgb(0.067, 0.067, 0.067);
          page.drawSvgPath(pp.d, { x: ox + op.x, y: top, scale: s, color: fill });
        });
      }
    });
  }

  async function buildLabelPdf() {
    var PDFLib = window.PDFLib;
    var PDFDocument = PDFLib.PDFDocument, StandardFonts = PDFLib.StandardFonts, rgb = PDFLib.rgb;
    var preset = D.LABEL_PRESETS[state.label.preset] || D.LABEL_PRESETS['4x6'];
    var content = labelContentWithPro();

    var doc = await PDFDocument.create();
    var font = await doc.embedFont(StandardFonts.Helvetica);
    var bold = await doc.embedFont(StandardFonts.HelveticaBold);
    var logoImg = content.logo ? await embedLogoImage(doc, content.logo.dataUrl) : null;

    if (preset.kind === 'single') {
      var page = doc.addPage([preset.w, preset.h]);
      var fit = fitLabel(content, preset.w, preset.h, preset.id);
      drawOpsOnPdf(PDFLib, page, preset.h, fit.ops, 0, 0, font, bold, logoImg);
    } else {
      var pg = doc.addPage([preset.w, preset.h]);
      var cw = preset.cellW, ch = preset.cellH;
      var totalH = ch * 2 + 24;
      var topY = (preset.h - totalH) / 2;
      var positions = [
        [18, topY], [18 + cw + 18, topY],
        [18, topY + ch + 24], [18 + cw + 18, topY + ch + 24]
      ];
      var fit2 = fitLabel(content, cw, ch, '4x2');
      positions.forEach(function (pos) {
        drawOpsOnPdf(PDFLib, pg, preset.h, fit2.ops, pos[0], pos[1], font, bold, logoImg);
        // trim marks
        var marks = [[pos[0], pos[1]], [pos[0] + cw, pos[1]], [pos[0], pos[1] + ch], [pos[0] + cw, pos[1] + ch]];
        marks.forEach(function (m) {
          var py = preset.h - m[1];
          pg.drawLine({ start: { x: m[0] - 5, y: py }, end: { x: m[0] + 5, y: py }, thickness: 0.5, color: rgb(0.6, 0.62, 0.66) });
          pg.drawLine({ start: { x: m[0], y: py - 5 }, end: { x: m[0], y: py + 5 }, thickness: 0.5, color: rgb(0.6, 0.62, 0.66) });
        });
      });
    }

    doc.setTitle(safeText('GHS label (DRAFT) — ' + (state.product.productName || 'product')));
    doc.setAuthor(safeText(state.product.supplierName || 'SDSOrbit user'));
    doc.setSubject('GHS chemical label (DRAFT) — verify before printing');
    doc.setCreator('SDSOrbit (local, client-side)');
    doc.setProducer('pdf-lib');
    return await doc.save();
  }

  /* ------------------------------------------------------------------ *
   * Buttons: PDF, JSON, sample, clear                                   *
   * ------------------------------------------------------------------ */
  async function doDownloadSds() {
    var btn = $('#download-sds');
    if (btn) btn.disabled = true;
    try {
      var bytes = await buildSdsPdf();
      var fn = 'sdsorbit-sds-draft-' + slug(state.product.productName) + '.pdf';
      downloadBytes(bytes, fn, 'application/pdf');
      toast('SDS DRAFT PDF downloaded (' + Math.round(bytes.length / 1024) + ' KB) — generated in your browser.');
      track('pdf_export', { kind: 'sds', pro: isPro() });
      window.dispatchEvent(new CustomEvent('sdsorbit:pdf', { detail: { kind: 'sds', bytes: bytes.length } }));
    } catch (e) {
      console.error(e);
      toast('Could not build the SDS PDF: ' + e.message);
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  async function doDownloadLabel() {
    var btn = $('#download-label');
    if (btn) btn.disabled = true;
    try {
      var bytes = await buildLabelPdf();
      var fn = 'sdsorbit-ghs-label-' + slug(state.product.productName) + '-' + state.label.preset + '.pdf';
      downloadBytes(bytes, fn, 'application/pdf');
      toast('GHS label PDF downloaded — generated in your browser.');
      track('pdf_export', { kind: 'ghs_label', pro: isPro() });
      window.dispatchEvent(new CustomEvent('sdsorbit:pdf', { detail: { kind: 'label', bytes: bytes.length } }));
    } catch (e) {
      console.error(e);
      toast('Could not build the label PDF: ' + e.message);
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  function saveJson() {
    state.savedAt = new Date().toISOString();
    var payload = JSON.stringify(state, null, 2);
    var fn = 'sdsorbit-' + slug(state.product.productName) + '-' + E.newState().product.revisionDate + '.json';
    downloadBytes(new TextEncoder().encode(payload), fn, 'application/json');
    toast('JSON backup downloaded (' + Math.round(payload.length / 1024) + ' KB).');
  }

  function loadJsonFile(file) {
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var obj = JSON.parse(String(reader.result));
        state = E.normalizeLoaded(obj);
        afterStateReplaced('Loaded backup: ' + (state.product.productName || 'untitled product'));
      } catch (e) {
        toast('Could not load JSON: ' + e.message);
      }
    };
    reader.onerror = function () { toast('Could not read the file.'); };
    reader.readAsText(file);
  }

  function afterStateReplaced(msg) {
    openHaz = {};
    cls = E.classify(state);
    E.syncLabel(state, cls);
    if (hasStarted(state)) E.applyAutoFill(state, cls);
    rebuildAll();
    refreshLive();
    scheduleAutosave();
    if (msg) toast(msg);
  }

  function rebuildAll() {
    renderProductForm();
    renderIngredients();
    renderSections();
    lastClsSig = '';
    refreshLive();
  }

  function doLoadSample() {
    state = E.sampleState();
    afterStateReplaced('Sample formulation loaded — see Step 2 and Step 3.');
  }

  function doClear() {
    state = E.newState();
    try { localStorage.removeItem(STORE_KEY); } catch (e) {}
    afterStateReplaced('Cleared. Starting a new blank SDS.');
  }

  /* ------------------------------------------------------------------ *
   * Tabs                                                                *
   * ------------------------------------------------------------------ */
  function setTab(name) {
    activeTab = name;
    $$('.tab').forEach(function (b) {
      var on = b.dataset.tab === name;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    $$('.tab-panel').forEach(function (p) { p.hidden = p.id !== 'panel-' + name; });
  }

  /* ------------------------------------------------------------------ *
   * Init                                                                *
   * ------------------------------------------------------------------ */
  /* ------------------------------------------------------------------ *
   * Pro: product library, batch ZIP export, company logo               *
   * ------------------------------------------------------------------ */
  function isPro() {
    return !!(window.SDSPro && window.SDSPro.isActive());
  }
  function readJson(key, fallback) {
    try { var raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; } catch (e) { return fallback; }
  }
  function writeJson(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (e) { return false; }
  }

  /* ---------- local ZIP writer (Store/Deflate) ---------- */
  var CRC_TABLE = null;
  function crcTable() {
    if (CRC_TABLE) return CRC_TABLE;
    var table = new Uint32Array(256);
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      table[n] = c >>> 0;
    }
    CRC_TABLE = table;
    return table;
  }
  function crc32(bytes) {
    var table = crcTable();
    var crc = 0xFFFFFFFF;
    for (var i = 0; i < bytes.length; i++) crc = (crc >>> 8) ^ table[(crc ^ bytes[i]) & 0xFF];
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }
  function dosDateTime(d) {
    var time = ((d.getHours() & 31) << 11) | ((d.getMinutes() & 63) << 5) | ((Math.floor(d.getSeconds() / 2)) & 31);
    var date = (((d.getFullYear() - 1980) & 127) << 9) | (((d.getMonth() + 1) & 15) << 5) | (d.getDate() & 31);
    return { time: time, date: date };
  }
  async function deflateRaw(bytes) {
    if (typeof CompressionStream === 'undefined' || typeof Response === 'undefined') return null;
    try {
      var stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));
      return new Uint8Array(await new Response(stream).arrayBuffer());
    } catch (e) { return null; }
  }
  async function buildZip(entries) {
    var encoder = new TextEncoder();
    var stamp = dosDateTime(new Date());
    var parts = [], central = [], offset = 0;
    for (var i = 0; i < entries.length; i++) {
      var nameBytes = encoder.encode(entries[i].name);
      var raw = entries[i].data;
      var crc = crc32(raw);
      var method = 0, payload = raw;
      if (raw.length > 512) {
        var deflated = await deflateRaw(raw);
        if (deflated && deflated.length < raw.length) { method = 8; payload = deflated; }
      }
      var local = new Uint8Array(30 + nameBytes.length);
      var lv = new DataView(local.buffer);
      lv.setUint32(0, 0x04034b50, true); lv.setUint16(4, 20, true); lv.setUint16(6, 0x0800, true);
      lv.setUint16(8, method, true); lv.setUint16(10, stamp.time, true); lv.setUint16(12, stamp.date, true);
      lv.setUint32(14, crc, true); lv.setUint32(18, payload.length, true); lv.setUint32(22, raw.length, true);
      lv.setUint16(26, nameBytes.length, true); lv.setUint16(28, 0, true);
      local.set(nameBytes, 30);
      parts.push(local, payload);
      var cd = new Uint8Array(46 + nameBytes.length);
      var cv = new DataView(cd.buffer);
      cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true); cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, method, true); cv.setUint16(12, stamp.time, true); cv.setUint16(14, stamp.date, true);
      cv.setUint32(16, crc, true); cv.setUint32(20, payload.length, true); cv.setUint32(24, raw.length, true);
      cv.setUint16(28, nameBytes.length, true); cv.setUint16(30, 0, true); cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true); cv.setUint16(36, 0, true); cv.setUint32(38, 0, true); cv.setUint32(42, offset, true);
      cd.set(nameBytes, 46);
      central.push(cd);
      offset += local.length + payload.length;
    }
    var centralSize = 0;
    for (var j = 0; j < central.length; j++) centralSize += central[j].length;
    var eocd = new Uint8Array(22);
    var ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true); ev.setUint16(4, 0, true); ev.setUint16(6, 0, true);
    ev.setUint16(8, entries.length, true); ev.setUint16(10, entries.length, true);
    ev.setUint32(12, centralSize, true); ev.setUint32(16, offset, true); ev.setUint16(20, 0, true);
    var total = offset + centralSize + eocd.length;
    var out = new Uint8Array(total), pos = 0;
    for (var a = 0; a < parts.length; a++) { out.set(parts[a], pos); pos += parts[a].length; }
    for (var b = 0; b < central.length; b++) { out.set(central[b], pos); pos += central[b].length; }
    out.set(eocd, pos);
    return out;
  }

  /* ---------- company logo (Pro) ---------- */
  function proBrand() {
    var b = readJson(PRO_BRAND_KEY, null);
    if (b && typeof b.logo === 'string' && /^data:image\/(png|jpe?g);base64,/i.test(b.logo)) {
      return { logo: b.logo, w: Number(b.w) || 2, h: Number(b.h) || 1 };
    }
    return { logo: '', w: 2, h: 1 };
  }
  function activeLogo() {
    if (!isPro()) return null;
    var b = proBrand();
    if (!b.logo) return null;
    return { dataUrl: b.logo, aspect: (b.w && b.h) ? b.w / b.h : 2 };
  }
  function dataUrlToBytes(dataUrl) {
    var m = /^data:image\/[a-zA-Z0-9.+-]+;base64,(.+)$/.exec(String(dataUrl || ''));
    if (!m) return null;
    try {
      var bin = atob(m[1]);
      var out = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
      return out;
    } catch (e) { return null; }
  }
  async function embedLogoImage(pdfDoc, dataUrl) {
    var bytes = dataUrlToBytes(dataUrl);
    if (!bytes) return null;
    try {
      return /^data:image\/png/i.test(dataUrl) ? await pdfDoc.embedPng(bytes) : await pdfDoc.embedJpg(bytes);
    } catch (e) { return null; }
  }
  function labelContentWithPro() {
    var content = E.labelContent(state, cls);
    var logo = activeLogo();
    if (logo) content.logo = logo;
    return content;
  }
  function renderLogoPreview() {
    var img = $('#proLogoPreview');
    var hint = $('#proLogoHint');
    var b = proBrand();
    if (img) {
      if (b.logo) { img.src = b.logo; img.hidden = false; } else { img.removeAttribute('src'); img.hidden = true; }
    }
    if (hint) {
      hint.textContent = !isPro()
        ? 'Company logo is part of Pro — activate a license to upload a logo for your SDS and GHS label.'
        : (b.logo ? 'Logo saved in this browser. It is drawn on the SDS header and the GHS label.' : 'Upload a PNG or JPG logo (max 1 MB) to draw it on the SDS header and the GHS label.');
    }
  }
  function setProLogoFromFile(file) {
    if (!file) return;
    if (!isPro()) { toast('Company logo is a Pro feature. Activate a license to use it.'); track('pro_gate_click', { feature: 'logo' }); if (window.SDSPro) window.SDSPro.openModal(); return; }
    if (!/^image\/(png|jpeg)$/i.test(file.type) || file.size > 1024 * 1024) { toast('Use a PNG or JPG logo under 1 MB.'); return; }
    var reader = new FileReader();
    reader.onload = function () {
      var dataUrl = String(reader.result || '');
      var tmp = new Image();
      tmp.onload = function () {
        writeJson(PRO_BRAND_KEY, { logo: dataUrl, w: tmp.naturalWidth || 2, h: tmp.naturalHeight || 1 });
        renderLogoPreview();
        renderLabelPreview();
        toast('Company logo saved in this browser.');
      };
      tmp.onerror = function () { toast('Could not read that image.'); };
      tmp.src = dataUrl;
    };
    reader.onerror = function () { toast('Could not read that image.'); };
    reader.readAsDataURL(file);
  }
  function clearProLogo() {
    writeJson(PRO_BRAND_KEY, { logo: '', w: 2, h: 1 });
    renderLogoPreview();
    renderLabelPreview();
    toast('Company logo removed.');
  }

  /* ---------- product library (Pro) ---------- */
  function readProducts() {
    var arr = readJson(PRO_PRODUCTS_KEY, []);
    return Array.isArray(arr) ? arr.filter(function (e) { return e && e.id && e.state; }) : [];
  }
  function renderProductLibrary() {
    var host = $('#proProductList');
    var list = readProducts();
    if (host) {
      host.innerHTML = list.map(function (e) {
        return '<div class="pro-item" data-prod-id="' + esc(e.id) + '"><div><strong>' + esc(e.name || 'Untitled product') +
          '</strong><br><span class="muted small">saved ' + esc(String(e.savedAt || '').slice(0, 16).replace('T', ' ')) +
          '</span></div><div class="tool-actions"><button type="button" class="btn-secondary btn-sm" data-prod-load="' + esc(e.id) + '">Load</button>' +
          '<button type="button" class="btn-ghost btn-sm" data-prod-del="' + esc(e.id) + '">Delete</button></div></div>';
      }).join('');
    }
    var empty = $('#proProductEmpty');
    if (empty) empty.hidden = list.length > 0;
    var hint = $('#proLibraryHint');
    if (hint) {
      hint.textContent = isPro()
        ? 'Pro active — unlimited saved products (' + list.length + ' saved). Batch ZIP export is available.'
        : 'Free saves 1 product slot (' + list.length + ' of 1 used). Pro unlocks unlimited products, batch ZIP export and company logo.';
    }
  }
  function saveProductToLibrary() {
    var list = readProducts();
    if (!isPro() && list.length >= 1) {
      toast('Free saves 1 product slot. Unlock Pro for unlimited products and batch ZIP export.');
      track('pro_gate_click', { feature: 'product_library' });
      if (window.SDSPro) window.SDSPro.openModal();
      return;
    }
    if (!hasStarted(state)) { toast('Add a product name or ingredient first.'); return; }
    var name = ($('#proProductName') && $('#proProductName').value || '').trim() || state.product.productName || 'Untitled product';
    state.savedAt = new Date().toISOString();
    list.unshift({ id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: name, savedAt: new Date().toISOString(), state: JSON.parse(JSON.stringify(state)) });
    if (list.length > 100) list = list.slice(0, 100);
    writeJson(PRO_PRODUCTS_KEY, list);
    if ($('#proProductName')) $('#proProductName').value = '';
    renderProductLibrary();
    toast('Product saved to the local library: ' + name);
  }
  function loadProductFromLibrary(id) {
    var list = readProducts(), e = null;
    for (var i = 0; i < list.length; i++) { if (list[i].id === id) { e = list[i]; break; } }
    if (!e) return;
    if (hasStarted(state) && !window.confirm('Load the saved product "' + (e.name || 'Untitled') + '"? The current draft will be replaced.')) return;
    state = E.normalizeLoaded(JSON.parse(JSON.stringify(e.state)));
    rebuildAll();
    toast('Product loaded: ' + (e.name || 'Untitled') + '.');
  }
  function deleteProductFromLibrary(id) {
    var list = readProducts().filter(function (e) { return e.id !== id; });
    writeJson(PRO_PRODUCTS_KEY, list);
    renderProductLibrary();
    toast('Saved product removed from the library.');
  }
  async function buildProductBatchZip() {
    if (!isPro()) {
      toast('Batch ZIP export is a Pro feature. Activate a license to use it.');
      track('pro_gate_click', { feature: 'batch_zip' });
      if (window.SDSPro) window.SDSPro.openModal();
      return;
    }
    var list = readProducts();
    if (!list.length) { toast('Save at least one product in the library first.'); return; }
    var btn = $('#proBatchZipBtn');
    if (btn) btn.disabled = true;
    var origState = state, origCls = cls;
    try {
      var entries = [];
      for (var i = 0; i < list.length; i++) {
        var e = list[i];
        state = E.normalizeLoaded(JSON.parse(JSON.stringify(e.state)));
        cls = E.classify(state);
        E.syncLabel(state, cls);
        if (hasStarted(state)) E.applyAutoFill(state, cls);
        var base = slug(e.name || state.product.productName);
        var sdsBytes = await buildSdsPdf();
        var labelBytes = await buildLabelPdf();
        var jsonBytes = new TextEncoder().encode(JSON.stringify(state, null, 2));
        entries.push({ name: base + '-sds-draft.pdf', data: sdsBytes });
        entries.push({ name: base + '-ghs-label.pdf', data: labelBytes });
        entries.push({ name: base + '.json', data: jsonBytes });
      }
      var note = 'SDSOrbit product library export\nProducts: ' + list.map(function (x) { return x.name || 'Untitled'; }).join(', ') +
        '\nGenerated: ' + new Date().toISOString() +
        '\n\nEach product includes a 16-section SDS DRAFT PDF, a GHS label PDF and a JSON backup.\nDRAFT authoring helper — not legal/regulatory compliance certification. Verify final SDS & GHS classifications with a qualified EHS/regulatory professional.\n';
      entries.push({ name: 'manifest.txt', data: new TextEncoder().encode(note) });
      var zipBytes = await buildZip(entries);
      downloadBytes(zipBytes, 'sdsorbit-products.zip', 'application/zip');
      track('pdf_export', { kind: 'batch_zip', pro: true });
      toast('Product library ZIP downloaded — ' + list.length + ' ' + (list.length === 1 ? 'product' : 'products') + '.');
    } catch (err) {
      console.error(err);
      toast('Could not build the product ZIP: ' + err.message);
    } finally {
      state = origState; cls = origCls;
      try { refreshLive(); } catch (e) { /* noop */ }
      if (btn) btn.disabled = false;
    }
  }

  function applyProFeatures() {
    renderProductLibrary();
    renderLogoPreview();
    renderLabelPreview();
    var hint = $('#proBatchHint');
    if (hint) hint.textContent = isPro()
      ? 'Pro active — the batch ZIP contains every saved product\'s SDS PDF, GHS label PDF and JSON backup.'
      : 'Batch ZIP export is part of Pro — the free tool keeps single-product SDS, label and JSON downloads.';
  }

  function bindStatic() {
    $$('.tab').forEach(function (b) { b.addEventListener('click', function () { setTab(b.dataset.tab); }); });
    document.addEventListener('click', function (ev) {
      var a = ev.target.closest('[data-goto-tab]');
      if (a) {
        ev.preventDefault();
        setTab(a.dataset.gotoTab);
        var anchor = a.dataset.gotoTab === 'product' ? $('#tool') : null;
        if (anchor) anchor.scrollIntoView({ behavior: 'smooth' });
      }
    });
    $('#add-ingredient').addEventListener('click', addIngredient);
    $('#load-sample').addEventListener('click', doLoadSample);
    $('#save-json').addEventListener('click', saveJson);
    $('#load-json-btn').addEventListener('click', function () { $('#load-json-file').click(); });
    $('#load-json-file').addEventListener('change', function (ev) {
      var f = ev.target.files && ev.target.files[0];
      if (f) loadJsonFile(f);
      ev.target.value = '';
    });
    $('#clear-all').addEventListener('click', doClear);
    $('#download-sds').addEventListener('click', doDownloadSds);
    $('#download-label').addEventListener('click', doDownloadLabel);
    if ($('#proSaveProductBtn')) $('#proSaveProductBtn').addEventListener('click', saveProductToLibrary);
    if ($('#proProductList')) $('#proProductList').addEventListener('click', function (e) {
      var t = e.target && e.target.closest ? e.target.closest('[data-prod-load],[data-prod-del]') : null;
      if (!t) return;
      if (t.getAttribute('data-prod-load')) loadProductFromLibrary(t.getAttribute('data-prod-load'));
      else if (t.getAttribute('data-prod-del')) deleteProductFromLibrary(t.getAttribute('data-prod-del'));
    });
    if ($('#proBatchZipBtn')) $('#proBatchZipBtn').addEventListener('click', buildProductBatchZip);
    if ($('#proLogoBtn')) $('#proLogoBtn').addEventListener('click', function () {
      if (!isPro()) { toast('Company logo is a Pro feature. Activate a license to use it.'); track('pro_gate_click', { feature: 'logo' }); if (window.SDSPro) window.SDSPro.openModal(); return; }
      $('#proLogoInput').click();
    });
    if ($('#proLogoInput')) $('#proLogoInput').addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0];
      setProLogoFromFile(f);
      e.target.value = '';
    });
    if ($('#proLogoClearBtn')) $('#proLogoClearBtn').addEventListener('click', clearProLogo);
    $('#autofill-empty').addEventListener('click', function () {
      // fills only empty auto fields (does not overwrite user edits)
      var auto = E.computeAuto(state, cls);
      Object.keys(auto).forEach(function (key) {
        var p = key.split('.'), sid = parseInt(p[0], 10), k = p[1];
        if (state.sections[sid] && !state.touched[key] && !String(state.sections[sid][k] || '').trim()) state.sections[sid][k] = auto[key];
      });
      E.applyAutoFill(state, cls);
      rebuildSectionsValues();
      refreshLive();
      toast('Empty draft fields auto-filled from the screening result.');
    });
    $('#autofill-reset').addEventListener('click', function () {
      state.touched = {};
      E.applyAutoFill(state, cls, { force: true });
      rebuildSectionsValues();
      refreshLive();
      toast('Draft text reset to the auto-generated screening text.');
    });
    var auto = $('#autosave');
    if (auto) {
      auto.checked = true;
      auto.addEventListener('change', function () {
        autosaveOn = auto.checked;
        if (autosaveOn) saveNow();
        else { try { localStorage.removeItem(STORE_KEY); } catch (e) {} }
      });
    }
  }

  function rebuildSectionsValues() {
    $$('[data-auto-field]').forEach(function (inp) {
      var sec = inp.dataset.sec, k = inp.dataset.autoField;
      var v = (state.sections[sec] || {})[k];
      if (v != null) inp.value = v;
    });
  }

  function init() {
    window.__toast = toast;
    labelPreviewHost = $('#label-preview');
    bindStatic();
    if (window.SDSPro) window.SDSPro.onChange(applyProFeatures);

    var restored = false;
    try { restored = loadFromStore(); } catch (e) { restored = false; }
    if (restored) {
      cls = E.classify(state);
      E.syncLabel(state, cls);
      if (hasStarted(state)) E.applyAutoFill(state, cls);
      rebuildAll();
      refreshLive();
      setTimeout(function () { toast('Restored your last draft from this browser.'); }, 400);
    } else {
      rebuildAll();
    }

    // expose read-only hooks for automated tests
    window.__SDSORBIT__ = {
      isPro: isPro,
      getState: function () { return JSON.parse(JSON.stringify(state)); },
      getCls: function () { return JSON.parse(JSON.stringify(cls)); },
      loadSample: doLoadSample
    };

    // Deep link a tab (e.g. /#label from the "GHS label maker" links on sub-pages)
    function applyHashTab() {
      var h = (location.hash || '').replace('#', '');
      if (!h || document.getElementById(h)) return;
      var btn = document.querySelector('.tab[data-tab="' + h + '"]');
      if (!btn) return;
      setTab(h);
      var shell = document.getElementById('tool');
      if (shell) shell.scrollIntoView();
    }
    applyHashTab();
    window.addEventListener('hashchange', applyHashTab);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { init(); applyProFeatures(); });
  else { init(); applyProFeatures(); }
})();

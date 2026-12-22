/* SDSOrbit — local screening engine, 16-section schema and auto-fill defaults.
 * Pure functions only (no DOM access) so the logic can be reasoned about and tested in isolation.
 * All processing happens in the browser tab; nothing is uploaded.
 */
(function (global) {
  'use strict';

  var D = global.GHS_DATA;

  /* ====================================================================== *
   * 16-section SDS schema (OSHA HazCom 2012, 29 CFR 1910.1200(g) / App. D)  *
   * ====================================================================== */
  var SECTION_DEFS = [
    {
      id: 1, title: 'Identification',
      fields: [
        { k: 'productName', label: 'Product identifier (product name)', type: 'text', req: true },
        { k: 'productCode', label: 'Product code / catalog number', type: 'text' },
        { k: 'synonyms', label: 'Synonyms / trade names', type: 'text' },
        { k: 'recommendedUse', label: 'Recommended use', type: 'text', req: true },
        { k: 'usesAdvisedAgainst', label: 'Uses advised against', type: 'text' },
        { k: 'supplierName', label: 'Supplier / manufacturer name', type: 'text', req: true },
        { k: 'supplierAddress', label: 'Address', type: 'text', req: true },
        { k: 'supplierPhone', label: 'Phone', type: 'text' },
        { k: 'supplierEmail', label: 'Email', type: 'text' },
        { k: 'supplierWebsite', label: 'Website', type: 'text' },
        { k: 'emergencyPhone', label: 'Emergency telephone (24 h)', type: 'text', req: true },
        { k: 'emergencyContact', label: 'Emergency contact / poison centre', type: 'text' },
        { k: 'revisionDate', label: 'Revision date', type: 'text' },
        { k: 'sdsVersion', label: 'Version', type: 'text' }
      ]
    },
    {
      id: 2, title: 'Hazard(s) identification',
      fields: [
        { k: 'classification', label: 'GHS classification (screening result)', type: 'lines', auto: true, req: true },
        { k: 'signalWord', label: 'Signal word', type: 'text', auto: true },
        { k: 'pictograms', label: 'Pictogram codes', type: 'text', auto: true },
        { k: 'hazardStatements', label: 'Hazard statement(s)', type: 'lines', auto: true, req: true },
        { k: 'otherHazards', label: 'Other hazards', type: 'area', auto: true },
        { k: 'unknownAcuteToxicity', label: 'Unknown acute toxicity', type: 'area', auto: true }
      ]
    },
    {
      id: 3, title: 'Composition / information on ingredients',
      fields: [
        { k: 'compositionNote', label: 'Composition note', type: 'area', auto: true }
      ]
    },
    {
      id: 4, title: 'First-aid measures',
      fields: [
        { k: 'inhalation', label: 'If inhaled', type: 'area', auto: true, req: true },
        { k: 'skin', label: 'If on skin (or hair)', type: 'area', auto: true, req: true },
        { k: 'eye', label: 'If in eyes', type: 'area', auto: true, req: true },
        { k: 'ingestion', label: 'If swallowed', type: 'area', auto: true, req: true },
        { k: 'symptoms', label: 'Most important symptoms and effects (acute and delayed)', type: 'area', auto: true },
        { k: 'immediateMedical', label: 'Indication of immediate medical attention and special treatment', type: 'area', auto: true }
      ]
    },
    {
      id: 5, title: 'Fire-fighting measures',
      fields: [
        { k: 'suitableMedia', label: 'Suitable extinguishing media', type: 'area', auto: true, req: true },
        { k: 'unsuitableMedia', label: 'Unsuitable extinguishing media', type: 'area', auto: true },
        { k: 'specificHazards', label: 'Specific hazards arising from the chemical', type: 'area', auto: true, req: true },
        { k: 'protectiveEquipment', label: 'Special protective equipment for fire-fighters', type: 'area', auto: true, req: true }
      ]
    },
    {
      id: 6, title: 'Accidental release measures',
      fields: [
        { k: 'personalPrecautions', label: 'Personal precautions, protective equipment and emergency procedures', type: 'area', auto: true, req: true },
        { k: 'environmentalPrecautions', label: 'Environmental precautions', type: 'area', auto: true },
        { k: 'containmentCleanup', label: 'Methods and materials for containment and cleaning up', type: 'area', auto: true, req: true },
        { k: 'additionalNotes', label: 'Additional spill notes', type: 'area', auto: true }
      ]
    },
    {
      id: 7, title: 'Handling and storage',
      fields: [
        { k: 'handling', label: 'Precautions for safe handling', type: 'area', auto: true, req: true },
        { k: 'storage', label: 'Conditions for safe storage (including incompatibilities)', type: 'area', auto: true, req: true },
        { k: 'incompatibilities', label: 'Storage incompatibilities', type: 'area', auto: true }
      ]
    },
    {
      id: 8, title: 'Exposure controls / personal protection',
      fields: [
        { k: 'exposureLimits', label: 'Occupational exposure limits', type: 'area', auto: true, req: true },
        { k: 'engineeringControls', label: 'Engineering controls', type: 'area', auto: true, req: true },
        { k: 'eyeFace', label: 'Eye / face protection', type: 'area', auto: true, req: true },
        { k: 'skin', label: 'Skin protection', type: 'area', auto: true, req: true },
        { k: 'respiratory', label: 'Respiratory protection', type: 'area', auto: true, req: true },
        { k: 'thermal', label: 'Thermal hazards', type: 'area', auto: true }
      ]
    },
    {
      id: 9, title: 'Physical and chemical properties',
      fields: [
        { k: 'appearance', label: 'Appearance (physical state, colour)', type: 'text', auto: true, req: true },
        { k: 'odor', label: 'Odour', type: 'text', auto: true, req: true },
        { k: 'odorThreshold', label: 'Odour threshold', type: 'text', auto: true },
        { k: 'pH', label: 'pH', type: 'text', auto: true },
        { k: 'meltingPoint', label: 'Melting / freezing point', type: 'text', auto: true },
        { k: 'boilingPoint', label: 'Boiling point / boiling range', type: 'text', auto: true },
        { k: 'flashPoint', label: 'Flash point', type: 'text', auto: true },
        { k: 'evaporationRate', label: 'Evaporation rate', type: 'text', auto: true },
        { k: 'flammabilityLimits', label: 'Flammability (upper / lower limits)', type: 'text', auto: true },
        { k: 'vaporPressure', label: 'Vapour pressure', type: 'text', auto: true },
        { k: 'vaporDensity', label: 'Vapour density', type: 'text', auto: true },
        { k: 'relativeDensity', label: 'Relative density', type: 'text', auto: true },
        { k: 'solubility', label: 'Solubility', type: 'text', auto: true },
        { k: 'partitionCoefficient', label: 'Partition coefficient (n-octanol/water)', type: 'text', auto: true },
        { k: 'autoIgnitionTemperature', label: 'Auto-ignition temperature', type: 'text', auto: true },
        { k: 'decompositionTemperature', label: 'Decomposition temperature', type: 'text', auto: true },
        { k: 'viscosity', label: 'Viscosity', type: 'text', auto: true }
      ]
    },
    {
      id: 10, title: 'Stability and reactivity',
      fields: [
        { k: 'reactivity', label: 'Reactivity', type: 'area', auto: true, req: true },
        { k: 'chemicalStability', label: 'Chemical stability', type: 'area', auto: true, req: true },
        { k: 'hazardousReactions', label: 'Possibility of hazardous reactions', type: 'area', auto: true, req: true },
        { k: 'conditionsToAvoid', label: 'Conditions to avoid', type: 'area', auto: true, req: true },
        { k: 'incompatibleMaterials', label: 'Incompatible materials', type: 'area', auto: true, req: true },
        { k: 'hazardousDecomposition', label: 'Hazardous decomposition products', type: 'area', auto: true, req: true }
      ]
    },
    {
      id: 11, title: 'Toxicological information',
      fields: [
        { k: 'toxicologicalSummary', label: 'Toxicological summary (screening)', type: 'area', auto: true, req: true },
        { k: 'routesOfExposure', label: 'Routes of exposure', type: 'area', auto: true },
        { k: 'symptoms', label: 'Symptoms and effects', type: 'area', auto: true },
        { k: 'additionalInformation', label: 'Additional toxicological information', type: 'area', auto: true }
      ]
    },
    {
      id: 12, title: 'Ecological information',
      fields: [
        { k: 'ecotoxicity', label: 'Ecotoxicity (screening)', type: 'area', auto: true, req: true },
        { k: 'persistenceDegradability', label: 'Persistence and degradability', type: 'area', auto: true },
        { k: 'bioaccumulative', label: 'Bioaccumulative potential', type: 'area', auto: true },
        { k: 'mobilitySoil', label: 'Mobility in soil', type: 'area', auto: true },
        { k: 'otherAdverse', label: 'Other adverse effects', type: 'area', auto: true }
      ]
    },
    {
      id: 13, title: 'Disposal considerations',
      fields: [
        { k: 'disposalMethods', label: 'Disposal methods', type: 'area', auto: true, req: true },
        { k: 'contaminatedPackaging', label: 'Contaminated packaging', type: 'area', auto: true }
      ]
    },
    {
      id: 14, title: 'Transport information',
      fields: [
        { k: 'transportSummary', label: 'DOT / IMDG / IATA summary', type: 'area', auto: true, req: true },
        { k: 'unNumber', label: 'UN number', type: 'text', auto: true },
        { k: 'properShippingName', label: 'UN proper shipping name', type: 'text', auto: true },
        { k: 'transportHazardClass', label: 'Transport hazard class(es)', type: 'text', auto: true },
        { k: 'packingGroup', label: 'Packing group', type: 'text', auto: true },
        { k: 'environmentalHazard', label: 'Environmental hazards', type: 'text', auto: true },
        { k: 'specialPrecautions', label: 'Special precautions for the user', type: 'area', auto: true }
      ]
    },
    {
      id: 15, title: 'Regulatory information',
      fields: [
        { k: 'regulatorySummary', label: 'Safety, health and environmental regulations', type: 'area', auto: true, req: true },
        { k: 'tscaStatus', label: 'TSCA inventory status', type: 'text', auto: true },
        { k: 'otherRegulations', label: 'Other regulations (state Right-to-Know, Prop 65, etc.)', type: 'area', auto: true }
      ]
    },
    {
      id: 16, title: 'Other information',
      fields: [
        { k: 'revisionNote', label: 'Revision note', type: 'area', auto: true, req: true },
        { k: 'preparedBy', label: 'Prepared by (name / department)', type: 'text' },
        { k: 'nfpa', label: 'NFPA 704 rating (optional, e.g., 2-1-0)', type: 'text' },
        { k: 'hmis', label: 'HMIS rating (optional)', type: 'text' },
        { k: 'disclaimer', label: 'Disclaimer and revision information', type: 'area', auto: true, req: true }
      ]
    }
  ];

  var SECTION_BY_ID = {};
  SECTION_DEFS.forEach(function (s) { SECTION_BY_ID[s.id] = s; });

  var PRODUCT_FIELDS = SECTION_DEFS[0].fields.map(function (f) { return f.k; });

  var DISCLAIMER_TEXT =
    'DRAFT authoring helper — not legal/regulatory compliance certification. Always verify final SDS ' +
    'classifications with a qualified EHS/regulatory professional. Prepared locally in the user\'s browser; ' +
    'no data was uploaded.';

  /* ====================================================================== *
   * State factory                                                           *
   * ====================================================================== */
  function todayISO() {
    var d = new Date();
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + m + '-' + day;
  }

  function blankProduct() {
    var p = {};
    PRODUCT_FIELDS.forEach(function (k) { p[k] = ''; });
    p.revisionDate = todayISO();
    p.sdsVersion = '1.0';
    return p;
  }

  function blankIngredient() {
    return { name: '', cas: '', ec: '', pct: '', cbi: false, ate: '', hazards: [] };
  }

  function newState() {
    var sections = {};
    SECTION_DEFS.forEach(function (s) {
      if (s.id === 1) return; // section 1 reads from state.product
      var o = {};
      s.fields.forEach(function (f) { o[f.k] = ''; });
      sections[s.id] = o;
    });
    return {
      app: 'SDSOrbit',
      schema: 1,
      savedAt: null,
      product: blankProduct(),
      ingredients: [blankIngredient(), blankIngredient(), blankIngredient()],
      sections: sections,
      label: {
        preset: '4x6',
        signalWordOverride: '',
        pictograms: [],
        pictogramsTouched: false,
        hCodes: [],
        hTouched: false,
        pCodes: [],
        pTouched: false,
        lot: '',
        fillDate: '',
        netContents: ''
      },
      touched: {}
    };
  }

  /* A realistic sample formulation used for "Load sample" and the first-run preview. */
  function sampleState() {
    var s = newState();
    s.product = {
      productName: 'Citrus Cleaner Degreaser',
      productCode: 'CCD-100',
      synonyms: 'Orange degreaser; Citrus solvent cleaner',
      recommendedUse: 'Industrial and institutional hard-surface cleaner / degreaser',
      usesAdvisedAgainst: 'Not for use on food-contact surfaces without rinsing. Do not mix with other cleaning products.',
      supplierName: 'Northwind Formulations LLC',
      supplierAddress: '4820 Industrial Parkway, Columbus, OH 43228, United States',
      supplierPhone: '+1 (614) 555-0142',
      supplierEmail: 'sds@example.com',
      supplierWebsite: 'https://example.com',
      emergencyPhone: '+1 (800) 424-9300 (CHEMTREC, 24 h)',
      emergencyContact: 'CHEMTREC (US)',
      revisionDate: todayISO(),
      sdsVersion: '1.0'
    };
    s.ingredients = [
      { name: 'd-Limonene', cas: '5989-27-5', ec: '227-813-5', pct: '40', cbi: false, ate: '',
        hazards: ['flam_liq_3', 'skin_irr_2', 'skin_sens_1', 'asp_1', 'aq_acute_1', 'aq_chronic_1'] },
      { name: 'Isopropyl alcohol', cas: '67-63-0', ec: '200-661-7', pct: '30', cbi: false, ate: '',
        hazards: ['flam_liq_2', 'eye_irr_2'] },
      { name: 'Fatty alcohol ethoxylate (C9-11, 6 EO)', cas: '68439-46-3', ec: '614-482-0', pct: '5', cbi: false, ate: '',
        hazards: ['eye_dam_1', 'skin_irr_2', 'aq_chronic_3'] },
      { name: 'Water', cas: '7732-18-5', ec: '231-791-2', pct: '25', cbi: false, ate: '', hazards: [] }
    ];
    return s;
  }

  /* ====================================================================== *
   * Classification (conservative screening)                                 *
   * ====================================================================== */
  function num(v) {
    var n = parseFloat(String(v).replace(',', '.'));
    return isFinite(n) ? n : 0;
  }

  function fmtPct(v) {
    var r = Math.round(v * 10) / 10;
    return String(r);
  }

  function sumByTags(ingredients, g, cats) {
    var sum = 0;
    ingredients.forEach(function (ing) {
      var pct = num(ing.pct);
      if (pct <= 0 || !Array.isArray(ing.hazards)) return;
      for (var i = 0; i < ing.hazards.length; i++) {
        var t = D.TAG_BY_ID[ing.hazards[i]];
        if (t && t.g === g && cats.indexOf(t.c) !== -1) { sum += pct; break; }
      }
    });
    return sum;
  }

  function classify(state) {
    var ings = (state.ingredients || []).filter(function (i) { return num(i.pct) > 0 || (i.name || '').trim(); });
    var totalPct = 0;
    ings.forEach(function (i) { totalPct += num(i.pct); });

    var items = [];
    var byGroup = {};
    var ate = {};
    var warnings = [];

    D.SCREEN_RULES.forEach(function (rule) {
      if (rule.ate) {
        // ATE (acute toxicity estimate) mixture formula — conservative: evaluated against 100% mixture
        var denom = 0;
        var sumC = 0;
        var drivers = [];
        ings.forEach(function (ing) {
          var pct = num(ing.pct);
          if (pct <= 0 || !Array.isArray(ing.hazards)) return;
          for (var i = 0; i < ing.hazards.length; i++) {
            var t = D.TAG_BY_ID[ing.hazards[i]];
            if (t && t.g === rule.g) {
              var custom = num(ing.ate);
              var ateVal = custom > 0 ? custom : rule.defaults[t.c];
              denom += pct / ateVal;
              sumC += pct;
              drivers.push({ name: ing.name || 'Ingredient', pct: pct, tag: t.label, ate: ateVal, custom: custom > 0 });
              break;
            }
          }
        });
        if (denom > 0) {
          var ateMix = 100 / denom;
          var chosen = null;
          for (var r = 0; r < rule.rows.length; r++) {
            if (ateMix <= rule.rows[r].max) { chosen = rule.rows[r]; break; }
          }
          if (chosen) {
            var tag = D.HAZARD_TAGS.find(function (x) { return x.g === rule.g && x.c === chosen.c; });
            if (tag) {
              var it = {
                g: rule.g, c: chosen.c, name: D.GROUP_META[rule.g].name, catLabel: D.CAT_LABEL[rule.g][chosen.c],
                h: tag.h, hText: D.H_STATEMENTS[tag.h] || '', pic: tag.pic, sig: tag.sig,
                basis: 'ATE mix ' + fmtPct(ateMix) + ' ' + rule.unit + ' (Category ' + chosen.c + ' cut-off ' + chosen.max + ')',
                sum: sumC
              };
              items.push(it);
              byGroup[rule.g] = it;
              ate[rule.g] = { value: ateMix, unit: rule.unit, cat: chosen.c };
            }
          }
        }
        return;
      }

      var picked = null;
      for (var ri = 0; ri < rule.rows.length; ri++) {
        var row = rule.rows[ri];
        var sum = sumByTags(ings, rule.g, row.cats);
        (row.also || []).forEach(function (spec) {
          var parts = spec.split(':');
          sum += sumByTags(ings, parts[0], [parseInt(parts[1], 10)]);
        });
        if (sum >= row.min) { picked = { row: row, sum: sum }; break; }
      }
      if (picked) {
        var tg = D.HAZARD_TAGS.find(function (x) { return x.g === rule.g && x.c === picked.row.c; });
        if (tg) {
          var item = {
            g: rule.g, c: picked.row.c, name: D.GROUP_META[rule.g].name, catLabel: D.CAT_LABEL[rule.g][picked.row.c],
            h: tg.h, hText: D.H_STATEMENTS[tg.h] || '', pic: tg.pic, sig: tg.sig,
            basis: 'Screened sum ' + fmtPct(picked.sum) + '% (cut-off ' + picked.row.min + '%)',
            sum: picked.sum
          };
          items.push(item);
          byGroup[rule.g] = item;
        }
      }
    });

    // Signal word
    var signalWord = '';
    if (items.some(function (it) { return it.sig === 'Danger'; })) signalWord = 'Danger';
    else if (items.some(function (it) { return it.sig === 'Warning'; })) signalWord = 'Warning';

    // Pictograms in GHS number order
    var pictSet = {};
    items.forEach(function (it) { if (it.pic) pictSet[it.pic] = true; });
    var pictograms = D.GHS_PICTOGRAMS.map(function (p) { return p.id; }).filter(function (id) { return pictSet[id]; });

    // Hazard statements (unique, in classification order)
    var hSeen = {};
    var hList = [];
    items.forEach(function (it) {
      if (!it.h || hSeen[it.h]) return;
      hSeen[it.h] = true;
      hList.push({ code: it.h, text: it.hText });
    });

    // Suggested precautionary statements (unique, grouped by type order)
    var pSeen = {};
    var pList = [];
    var order = ['Prevention', 'Response', 'Storage', 'Disposal'];
    items.forEach(function (it) {
      (D.P_SUGGEST[it.g] || []).forEach(function (code) {
        if (pSeen[code]) return;
        pSeen[code] = true;
        var text = D.P_STATEMENTS[code] || '';
        pList.push({ code: code, text: D.P_STATEMENTS[code] !== undefined ? text : text, type: pType(code) });
      });
    });
    pList.sort(function (a, b) { return order.indexOf(a.type) - order.indexOf(b.type); });

    // Warnings
    if (totalPct > 100.5) warnings.push('Declared concentrations total ' + fmtPct(totalPct) + '% — exceeds 100%. Check the ingredient percentages.');
    if (totalPct > 0 && totalPct < 99.5) warnings.push('Declared concentrations total ' + fmtPct(totalPct) + '% — the remaining ' + fmtPct(100 - totalPct) + '% is treated as unspecified (possible unknown hazard).');
    if (totalPct === 0) warnings.push('Add ingredient names and concentrations (% w/w) to run the screening.');
    var noTagPct = 0;
    ings.forEach(function (i) { if (!Array.isArray(i.hazards) || i.hazards.length === 0) noTagPct += num(i.pct); });
    if (totalPct > 0 && noTagPct > 0) warnings.push(fmtPct(noTagPct) + '% of the declared formulation has no hazard tags — those components were treated as non-hazardous for this screening.');

    var unknownPct = Math.max(0, 100 - totalPct);

    return {
      items: items,
      byGroup: byGroup,
      signalWord: signalWord,
      pictograms: pictograms,
      hList: hList,
      pList: pList,
      ate: ate,
      warnings: warnings,
      totalPct: totalPct,
      unknownPct: unknownPct,
      classified: items.length > 0
    };
  }

  function pType(code) {
    var base = code.split('+')[0].replace('P', '');
    var n = parseInt(base, 10);
    if (n >= 200 && n < 300) return 'Prevention';
    if (n >= 300 && n < 400) return 'Response';
    if (n >= 400 && n < 500) return 'Storage';
    return 'Disposal';
  }

  /* ====================================================================== *
   * Auto-fill defaults for sections 2–16                                    *
   * ====================================================================== */
  function computeAuto(state, cls) {
    var out = {};
    var g = cls.byGroup;
    var has = function (id) { return !!g[id]; };
    var cat = function (id) { return g[id] ? g[id].c : 0; };
    var flammable = has('flam_liq');
    var corrosive = cat('skin_corr') === 1;
    var eyeDamage = cat('eye_damage') === 1;
    var skinAny = has('skin_corr') || has('skin_sens');
    var eyeAny = has('eye_damage');
    var acute = has('acute_oral') || has('acute_dermal') || has('acute_inhal');
    var aquatic = has('aq_acute') || has('aq_chronic');
    var sensitising = has('resp_sens') || has('skin_sens');
    var organ = has('stot_se') || has('stot_re') || has('asp');
    var cmr = has('carc') || has('muta') || has('repr');

    var lines2 = cls.items.map(function (it) { return it.name + ' — ' + it.catLabel + ' (' + it.h + ' ' + it.hText + ')'; });
    out['2.classification'] = lines2.length ? lines2.join('\n') : 'Not yet classified — add ingredients and hazard classifications in Step 1.';
    out['2.signalWord'] = cls.signalWord || 'None required by this screening';
    out['2.pictograms'] = cls.pictograms.length ? cls.pictograms.join(', ') : 'None';
    out['2.hazardStatements'] = cls.hList.length
      ? cls.hList.map(function (h) { return h.code + '  ' + h.text; }).join('\n')
      : 'No hazard statements identified from the declared ingredient hazard data.';
    out['2.otherHazards'] = 'No other hazards have been identified from the declared formulation. Review physical hazards that ingredient hazard tags do not capture (dust explosibility, oxygen displacement, hot-surface contact) before finalising.';
    out['2.unknownAcuteToxicity'] = unknownToxText(cls);

    out['3.compositionNote'] = 'The components below are listed in descending order of concentration. Hazard classifications shown are the declared component classifications used for the screening. Trade secret (CBI) components are withheld under 29 CFR 1910.1200(i).';

    out['4.inhalation'] = 'Move person to fresh air and keep comfortable for breathing. If breathing is difficult, give oxygen. If symptoms develop, call a POISON CENTER or doctor.';
    out['4.skin'] = corrosive
      ? 'Immediately wash with plenty of water for at least 15 minutes. Take off immediately all contaminated clothing. Immediately call a POISON CENTER or doctor.'
      : (skinAny
        ? 'Take off contaminated clothing. Wash with plenty of water and soap. If skin irritation or rash occurs: get medical advice/attention.'
        : 'Wash with plenty of water and soap. Get medical advice if you feel unwell.');
    out['4.eye'] = eyeDamage
      ? 'Rinse cautiously with water for several minutes. Remove contact lenses, if present and easy to do. Continue rinsing. Immediately call a POISON CENTER or doctor.'
      : (eyeAny
        ? 'Rinse cautiously with water for several minutes. Remove contact lenses, if present and easy to do. Continue rinsing. If eye irritation persists: get medical advice/attention.'
        : 'Rinse with water. Get medical advice if you feel unwell.');
    out['4.ingestion'] = (has('acute_oral') || has('asp'))
      ? 'If swallowed: rinse mouth. Do NOT induce vomiting. Immediately call a POISON CENTER or doctor.'
      : 'If swallowed: rinse mouth. Get medical advice if you feel unwell.';
    out['4.symptoms'] = 'No delayed symptoms have been identified from the screening data. Enter the most important symptoms and effects, both acute and delayed, from the component toxicological data.';
    out['4.immediateMedical'] = 'Provide general supportive measures and treat symptomatically. Show this safety data sheet to the attending medical personnel.';

    out['5.suitableMedia'] = flammable
      ? 'Dry chemical, alcohol-resistant foam, carbon dioxide or water spray (fog). Use the extinguishing medium appropriate to the surrounding fire.'
      : 'Use the extinguishing medium appropriate to the surrounding fire (water spray, foam, dry chemical or carbon dioxide).';
    out['5.unsuitableMedia'] = flammable
      ? 'Do not use a solid water jet — it can scatter and spread the burning liquid.'
      : 'No known unsuitable extinguishing media. Do not use a solid water jet on liquid fires.';
    out['5.specificHazards'] = flammable
      ? 'Flammable liquid and vapour. Vapours may form explosive mixtures with air and are heavier than air. Thermal decomposition can produce carbon oxides and other toxic fumes (see Section 10).'
      : 'Thermal decomposition may release toxic and irritating gases, including carbon oxides (see Section 10).';
    out['5.protectiveEquipment'] = 'Fire-fighters should wear a self-contained breathing apparatus (SCBA) and full protective clothing. Move containers from the fire area if it can be done without risk.';

    out['6.personalPrecautions'] = 'Evacuate the area and ventilate. Wear the personal protective equipment listed in Section 8. Avoid contact with eyes, skin and clothing. Do not breathe vapour or mist.';
    out['6.environmentalPrecautions'] = aquatic
      ? 'Avoid release to the environment — this product is classified as hazardous to the aquatic environment. Prevent entry into drains, sewers, waterways and soil.'
      : 'Avoid release to the environment. Prevent entry into drains, sewers, waterways and soil.';
    out['6.containmentCleanup'] = 'Stop the leak if safe to do so. Contain the spill and absorb with inert material (sand, vermiculite or diatomaceous earth). Collect in closed, labelled containers for disposal per Section 13. Clean the contaminated surface thoroughly.';
    out['6.additionalNotes'] = '';

    out['7.handling'] = (flammable ? 'Keep away from heat, hot surfaces, sparks, open flames and other ignition sources. No smoking. ' : '') +
      'Use only outdoors or in a well-ventilated area. Wear protective gloves, protective clothing, eye protection and face protection. Do not eat, drink or smoke when using this product. Wash hands thoroughly after handling.';
    out['7.storage'] = flammable
      ? 'Store in a cool, well-ventilated place away from heat and ignition sources. Keep container tightly closed and store locked up. Protect from sunlight. Ground and bond containers when transferring.'
      : 'Store in a cool, well-ventilated place. Keep container tightly closed and store locked up. Protect from sunlight and moisture.';
    out['7.incompatibilities'] = 'Keep away from strong oxidising agents, strong acids and strong bases. Refer to Section 10 for details.';

    out['8.exposureLimits'] = 'OSHA PEL / ACGIH TLV: no exposure limit has been established for this mixture as a whole. Verify the exposure limits of each component listed in Section 3 against the current OSHA Z-1/Z-2 tables and the ACGIH TLVs, and enter the values here.';
    out['8.engineeringControls'] = 'Use local exhaust ventilation or other engineering controls to keep airborne concentrations below the applicable exposure limits. Ensure eyewash stations and safety showers are available near the work area.';
    out['8.eyeFace'] = (corrosive || eyeDamage)
      ? 'Wear chemical safety goggles and a face shield if splashing is possible.'
      : 'Wear safety glasses with side shields or goggles.';
    out['8.skin'] = corrosive
      ? 'Wear chemical-resistant protective gloves (e.g., nitrile or butyl rubber) and protective clothing.'
      : 'Wear protective gloves and protective clothing.';
    out['8.respiratory'] = (has('acute_inhal') || has('resp_sens'))
      ? 'Wear an approved respirator with suitable cartridges if exposure limits are exceeded or ventilation is inadequate. In an emergency, use a self-contained breathing apparatus (SCBA).'
      : 'If exposure limits are exceeded or if ventilation is inadequate, wear an approved air-purifying respirator with suitable cartridges. In an emergency, use a self-contained breathing apparatus (SCBA).';
    out['8.thermal'] = 'Wear heat-resistant gloves if handling at elevated temperature.';

    ['9.appearance', '9.odor', '9.odorThreshold', '9.pH', '9.meltingPoint', '9.boilingPoint', '9.flashPoint',
      '9.evaporationRate', '9.flammabilityLimits', '9.vaporPressure', '9.vaporDensity', '9.relativeDensity',
      '9.solubility', '9.partitionCoefficient', '9.autoIgnitionTemperature', '9.decompositionTemperature', '9.viscosity'
    ].forEach(function (k) { out[k] = 'Not determined'; });

    out['10.reactivity'] = 'No hazardous reactivity is expected under normal conditions of use and storage.';
    out['10.chemicalStability'] = 'Stable under normal temperatures and pressures.';
    out['10.hazardousReactions'] = 'None known under normal conditions of use. Hazardous polymerisation is not expected.';
    out['10.conditionsToAvoid'] = flammable
      ? 'Heat, sparks, open flames, hot surfaces, and accumulation of static electricity.'
      : 'Extreme heat, direct sunlight, freezing and incompatible materials.';
    out['10.incompatibleMaterials'] = 'Strong oxidising agents, strong acids and strong bases. Refer to specific component data.';
    out['10.hazardousDecomposition'] = 'Carbon oxides and smoke; other toxic fumes may form in a fire (see Section 5).';

    // Section 11 — toxicological summary
    var tox = [];
    if (cls.items.length) {
      tox.push('Screening classification (conservative):');
      cls.items.forEach(function (it) { tox.push('- ' + it.name + ' — ' + it.catLabel + ' (' + it.h + ' ' + it.hText + ')'); });
    } else {
      tox.push('No hazard classification has been screened yet — add ingredients and hazard tags in Step 1.');
    }
    if (cls.ate.acute_oral) tox.push('- ATE mix (oral, screen): ' + fmtPct(cls.ate.acute_oral.value) + ' ' + cls.ate.acute_oral.unit + ' (Category ' + cls.ate.acute_oral.cat + ')');
    if (cls.ate.acute_dermal) tox.push('- ATE mix (dermal, screen): ' + fmtPct(cls.ate.acute_dermal.value) + ' ' + cls.ate.acute_dermal.unit + ' (Category ' + cls.ate.acute_dermal.cat + ')');
    if (cls.ate.acute_inhal) tox.push('- ATE mix (inhalation, screen): ' + fmtPct(cls.ate.acute_inhal.value) + ' ' + cls.ate.acute_inhal.unit + ' (Category ' + cls.ate.acute_inhal.cat + ')');
    tox.push('Detailed toxicological data for each component must be verified against the supplier SDS before release.');
    out['11.toxicologicalSummary'] = tox.join('\n');
    out['11.routesOfExposure'] = 'Routes of exposure: inhalation, skin contact, eye contact and ingestion.';
    out['11.symptoms'] = 'Central nervous system effects (drowsiness, dizziness, headache) may occur at high vapour concentrations. Skin and eye irritation may occur on contact.';
    out['11.additionalInformation'] = '';

    // Section 12 — ecological
    var eco = [];
    cls.items.filter(function (it) { return it.g === 'aq_acute' || it.g === 'aq_chronic'; }).forEach(function (it) {
      eco.push('- ' + it.name + ' — ' + it.catLabel + ' (' + it.h + ' ' + it.hText + ')');
    });
    out['12.ecotoxicity'] = eco.length
      ? 'Screening classification (conservative):\n' + eco.join('\n') + '\nEnter the measured ecotoxicological endpoints for the individual components here.'
      : 'No aquatic hazards have been identified from the declared component data. Verify the ecotoxicological data for the individual components before release.';
    out['12.persistenceDegradability'] = 'Not determined for the mixture. Enter the persistence and degradability data for the components of concern.';
    out['12.bioaccumulative'] = 'Not determined for the mixture. Enter the bioaccumulative potential (log Kow, BCF) for the components of concern.';
    out['12.mobilitySoil'] = 'Not determined. The mixture is a liquid; mobility depends on the soil partition coefficient of the individual components.';
    out['12.otherAdverse'] = 'No other adverse effects have been identified from the declared component data.';

    out['13.disposalMethods'] = 'Dispose of in accordance with local, state and federal regulations. Do not allow product or wash water to enter drains or watercourses. Incinerate or dispose of through a licensed hazardous-waste contractor.';
    out['13.contaminatedPackaging'] = 'Empty containers may retain product residue and should be handled with care. Take empty containers to an approved waste handling site for recycling or disposal. Do not reuse empty containers for other products.';

    out['14.transportSummary'] = 'Not regulated for transport under the declared component data — verify the classification (UN number, proper shipping name, class, packing group) with the carrier or a dangerous-goods specialist before shipment.';
    out['14.unNumber'] = 'Not assigned (verify)';
    out['14.properShippingName'] = 'Not assigned (verify)';
    out['14.transportHazardClass'] = 'Not assigned (verify)';
    out['14.packingGroup'] = 'Not assigned (verify)';
    out['14.environmentalHazard'] = aquatic ? 'Environmentally hazardous substance — verify transport marking.' : 'No';
    out['14.specialPrecautions'] = 'Read the safety data sheet before transport. Keep containers closed and secured.';

    out['15.regulatorySummary'] = 'This product has been screened against the OSHA Hazard Communication Standard (29 CFR 1910.1200) using the declared component hazard data. ' +
      (cls.items.length ? 'Screened classification: ' + cls.items.map(function (it) { return it.name + ' — ' + it.catLabel; }).join('; ') + '. ' : '') +
      'TSCA inventory status of each component must be confirmed. Verify all applicable federal, state and local regulations before release.';
    out['15.tscaStatus'] = 'Verify TSCA (40 CFR 710) inventory status for each component listed in Section 3.';
    out['15.otherRegulations'] = 'State Right-to-Know (e.g., Pennsylvania, New Jersey, Massachusetts), California Proposition 65 and other applicable regulations: verify for each component.';

    out['16.revisionNote'] = 'Initial draft — new safety data sheet (version ' + (state.product.sdsVersion || '1.0') + ').';
    out['16.disclaimer'] = DISCLAIMER_TEXT;

    return out;
  }

  function unknownToxText(cls) {
    if (cls.totalPct <= 0) return 'No ingredients declared yet.';
    if (cls.unknownPct >= 0.1) {
      return 'Up to ' + fmtPct(cls.unknownPct) + '% of the mixture consists of ingredient(s) of unknown acute toxicity (undeclared portion — fill in all components to remove this statement).';
    }
    return 'No ingredient of unknown acute toxicity is declared; 100% of the formulation is accounted for.';
  }

  /* Apply auto defaults to every auto field that the user has not edited. */
  function applyAutoFill(state, cls, opts) {
    opts = opts || {};
    if (opts.force) state.touched = {};
    var auto = computeAuto(state, cls);
    Object.keys(auto).forEach(function (key) {
      var parts = key.split('.');
      var sid = parseInt(parts[0], 10);
      var k = parts[1];
      if (!state.sections[sid]) return;
      if (state.touched[key] && !opts.force) return;
      state.sections[sid][k] = auto[key];
    });
    return auto;
  }

  /* ====================================================================== *
   * Completion status                                                       *
   * ====================================================================== */
  function isFilled(v) {
    return typeof v === 'string' ? v.trim().length > 0 : !!v;
  }

  function sectionStatus(state, cls) {
    var res = [];
    SECTION_DEFS.forEach(function (def) {
      var reqKeys = def.fields.filter(function (f) { return f.req; }).map(function (f) { return f.k; });
      var vals;
      if (def.id === 1) {
        vals = state.product;
      } else {
        vals = state.sections[def.id] || {};
      }
      var met = 0;
      var missing = [];
      if (def.id === 3) {
        var okIng = (state.ingredients || []).some(function (i) { return (i.name || '').trim() && num(i.pct) > 0; });
        met = okIng ? 1 : 0;
        if (!okIng) missing.push('ingredient rows');
        res.push({ id: 3, title: def.title, done: okIng, filled: met, total: 1, missing: missing });
        return;
      }
      reqKeys.forEach(function (k) {
        if (isFilled(vals[k])) met++;
        else missing.push(k);
      });
      res.push({ id: def.id, title: def.title, done: met === reqKeys.length && reqKeys.length > 0, filled: met, total: reqKeys.length, missing: missing });
    });
    return res;
  }

  /* ====================================================================== *
   * Label suggestion / sync                                                 *
   * ====================================================================== */
  function suggestLabel(cls) {
    // Default label statements: a readable subset of the suggested precautionary statements.
    // Priority order within each type (most important for a shipped label first).
    var PRI = {
      Prevention: ['P280', 'P210', 'P260', 'P261', 'P264', 'P273', 'P270', 'P271', 'P233', 'P240', 'P241', 'P242', 'P243', 'P272', 'P285', 'P201', 'P202', 'P220', 'P234', 'P235', 'P251'],
      Response: ['P305+P351+P338', 'P301+P310', 'P303+P361+P353', 'P310', 'P302+P352', 'P304+P340', 'P312', 'P308+P313', 'P337+P313', 'P333+P313', 'P342+P311', 'P332+P313', 'P370+P378', 'P391', 'P390', 'P331', 'P362+P364', 'P306+P360', 'P304+P341'],
      Storage: ['P405', 'P403+P235', 'P403+P233', 'P403', 'P410+P403', 'P406'],
      Disposal: ['P501']
    };
    var QUOTA = { Prevention: 6, Response: 4, Storage: 2, Disposal: 1 };
    var avail = {};
    cls.pList.forEach(function (p) { avail[p.code] = p; });
    var chosen = {};
    Object.keys(PRI).forEach(function (type) {
      var n = 0;
      PRI[type].forEach(function (code) {
        if (n >= QUOTA[type]) return;
        if (avail[code] && !chosen[code]) { chosen[code] = true; n++; }
      });
    });
    var pCodes = cls.pList.filter(function (p) { return chosen[p.code]; }).map(function (p) { return p.code; });
    return {
      signalWord: cls.signalWord,
      pictograms: cls.pictograms.slice(),
      hCodes: cls.hList.map(function (h) { return h.code; }),
      pCodes: pCodes
    };
  }

  function syncLabel(state, cls, force) {
    var sug = suggestLabel(cls);
    var L = state.label;
    if (force) {
      L.pictogramsTouched = false; L.hTouched = false; L.pTouched = false;
      L.signalWordOverride = '';
    }
    if (!L.pictogramsTouched) L.pictograms = sug.pictograms.slice();
    if (!L.hTouched) L.hCodes = sug.hCodes.slice();
    if (!L.pTouched) L.pCodes = sug.pCodes.slice();
    return sug;
  }

  function effectiveSignalWord(state, cls) {
    var ov = state.label.signalWordOverride;
    if (ov === 'none') return '';
    if (ov) return ov;
    return cls.signalWord;
  }

  /* Content used to render both the on-screen SVG label preview and the label PDF. */
  function labelContent(state, cls) {
    var p = state.product;
    var L = state.label;
    var hMap = {};
    cls.hList.forEach(function (h) { hMap[h.code] = h.text; });
    var pMap = {};
    cls.pList.forEach(function (x) { pMap[x.code] = x.text; });

    var hLines = (L.hCodes || []).map(function (code) {
      var text = D.H_STATEMENTS[code] || hMap[code] || '';
      return { code: code, text: text };
    });
    var pLines = (L.pCodes || []).map(function (code) {
      return { code: code, text: D.P_STATEMENTS[code] || pMap[code] || '' };
    });
    var supplier = [];
    if ((p.supplierName || '').trim()) supplier.push(p.supplierName.trim());
    if ((p.supplierAddress || '').trim()) supplier.push(p.supplierAddress.trim());
    var contact = [];
    if ((p.supplierPhone || '').trim()) contact.push('Tel: ' + p.supplierPhone.trim());
    if ((p.supplierEmail || '').trim()) contact.push(p.supplierEmail.trim());
    if ((p.supplierWebsite || '').trim()) contact.push(p.supplierWebsite.trim());
    if (contact.length) supplier.push(contact.join('  ·  '));
    if ((p.emergencyPhone || '').trim()) supplier.push('24 h emergency: ' + p.emergencyPhone.trim());

    return {
      preset: L.preset,
      productName: (p.productName || '').trim() || 'Product name',
      productCode: (p.productCode || '').trim(),
      synonym: (p.synonyms || '').trim(),
      signalWord: effectiveSignalWord(state, cls).toUpperCase(),
      pictograms: (L.pictograms || []).slice(),
      hLines: hLines,
      pLines: pLines,
      supplier: supplier,
      lot: (L.lot || '').trim(),
      fillDate: (L.fillDate || '').trim(),
      netContents: (L.netContents || '').trim(),
      draftLine: 'DRAFT — verify before use. Not a legal/regulatory compliance certification.'
    };
  }

  /* ====================================================================== *
   * JSON validation                                                         *
   * ====================================================================== */
  function normalizeLoaded(obj) {
    if (!obj || typeof obj !== 'object' || obj.app !== 'SDSOrbit') throw new Error('Not an SDSOrbit backup file (missing app: "SDSOrbit").');
    var base = newState();
    var out = base;
    if (obj.product && typeof obj.product === 'object') {
      PRODUCT_FIELDS.forEach(function (k) { if (typeof obj.product[k] === 'string') out.product[k] = obj.product[k]; });
    }
    if (Array.isArray(obj.ingredients)) {
      out.ingredients = obj.ingredients.slice(0, 200).map(function (i) {
        i = i && typeof i === 'object' ? i : {};
        return {
          name: String(i.name || '').slice(0, 300),
          cas: String(i.cas || '').slice(0, 60),
          ec: String(i.ec || '').slice(0, 60),
          pct: String(i.pct === 0 ? '0' : (i.pct || '')).slice(0, 12),
          cbi: !!i.cbi,
          ate: String(i.ate || '').slice(0, 20),
          hazards: Array.isArray(i.hazards) ? i.hazards.filter(function (h) { return !!D.TAG_BY_ID[h]; }) : []
        };
      });
      if (!out.ingredients.length) out.ingredients = [blankIngredient(), blankIngredient(), blankIngredient()];
    }
    if (obj.sections && typeof obj.sections === 'object') {
      SECTION_DEFS.forEach(function (def) {
        if (def.id === 1) return;
        var src = obj.sections[def.id];
        if (!src || typeof src !== 'object') return;
        def.fields.forEach(function (f) {
          if (typeof src[f.k] === 'string') out.sections[def.id][f.k] = src[f.k].slice(0, 8000);
        });
      });
    }
    if (obj.touched && typeof obj.touched === 'object') {
      Object.keys(obj.touched).forEach(function (k) { if (obj.touched[k]) out.touched[k] = true; });
    }
    if (obj.label && typeof obj.label === 'object') {
      var L = obj.label;
      if (L.preset && D.LABEL_PRESETS[L.preset]) out.label.preset = L.preset;
      if (typeof L.signalWordOverride === 'string') out.label.signalWordOverride = L.signalWordOverride;
      if (Array.isArray(L.pictograms)) out.label.pictograms = L.pictograms.filter(function (id) { return !!D.PICTOGRAM_BY_ID[id]; });
      out.label.pictogramsTouched = !!L.pictogramsTouched;
      if (Array.isArray(L.hCodes)) out.label.hCodes = L.hCodes.filter(function (c) { return typeof c === 'string' && D.H_STATEMENTS[c]; });
      out.label.hTouched = !!L.hTouched;
      if (Array.isArray(L.pCodes)) out.label.pCodes = L.pCodes.filter(function (c) { return typeof c === 'string' && D.P_STATEMENTS[c]; });
      out.label.pTouched = !!L.pTouched;
      ['lot', 'fillDate', 'netContents'].forEach(function (k) { if (typeof L[k] === 'string') out.label[k] = L[k].slice(0, 200); });
    }
    return out;
  }

  global.SDS_ENGINE = {
    SECTION_DEFS: SECTION_DEFS,
    SECTION_BY_ID: SECTION_BY_ID,
    PRODUCT_FIELDS: PRODUCT_FIELDS,
    DISCLAIMER_TEXT: DISCLAIMER_TEXT,
    newState: newState,
    sampleState: sampleState,
    classify: classify,
    computeAuto: computeAuto,
    applyAutoFill: applyAutoFill,
    sectionStatus: sectionStatus,
    suggestLabel: suggestLabel,
    syncLabel: syncLabel,
    effectiveSignalWord: effectiveSignalWord,
    labelContent: labelContent,
    normalizeLoaded: normalizeLoaded,
    fmtPct: fmtPct,
    num: num,
    pType: pType
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = global.SDS_ENGINE;
  }
})(typeof window !== 'undefined' ? window : globalThis);

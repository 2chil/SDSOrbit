/* SDSOrbit — built-in GHS reference data used by the local screening engine and GHS label generator.
 *
 * Sources (public reference material, wording follows the UN GHS / OSHA HazCom 2012 hazard &
 * precautionary statement lists):
 *   - UN Globally Harmonized System of Classification and Labelling of Chemicals (GHS), Rev. 9/10
 *   - OSHA Hazard Communication Standard, 29 CFR 1910.1200 (Appendix C: allocation of label elements)
 *   - CLP Regulation (EC) No 1272/2008, Annex I mixture rules (simplified, conservative screening)
 *
 * The 9 GHS pictograms are drawn here as simple vector paths (UN GHS pictogram shapes are public
 * reference symbols; this project is not affiliated with or endorsed by the UN, OSHA or ECHA).
 * Nothing in this file is legal advice; see the DRAFT disclaimer in the UI.
 */
(function (global) {
  'use strict';

  /* ------------------------------------------------------------------ *
   * 9 GHS pictograms — symbol paths in a 0..100 viewBox (y grows down).   *
   * The red diamond border is drawn by the renderer (borderPath below).   *
   * ------------------------------------------------------------------ */
  var BORDER_PATH = 'M50 3 L97 50 L50 97 L3 50 Z';

  var GHS_PICTOGRAMS = [
    {
      id: 'GHS01', name: 'Exploding bomb',
      paths: [
        { d: 'M55 62 a10 10 0 1 1 -20 0 a10 10 0 1 1 20 0 Z', fill: '#000' },
        { d: 'M46 44 L43 29 L50 43 Z', fill: '#000' },
        { d: 'M57 45 L67 34 L60 49 Z', fill: '#000' },
        { d: 'M62 57 L75 55 L63 63 Z', fill: '#000' },
        { d: 'M56 70 L66 80 L53 72 Z', fill: '#000' },
        { d: 'M38 70 L29 79 L41 67 Z', fill: '#000' },
        { d: 'M33 58 L21 55 L34 54 Z', fill: '#000' },
        { d: 'M36 46 L26 34 L41 43 Z', fill: '#000' },
        { d: 'M58 30 a2.2 2.2 0 1 1 4.4 0 a2.2 2.2 0 1 1 -4.4 0 Z', fill: '#000' },
        { d: 'M70 40 a1.8 1.8 0 1 1 3.6 0 a1.8 1.8 0 1 1 -3.6 0 Z', fill: '#000' }
      ]
    },
    {
      id: 'GHS02', name: 'Flame',
      paths: [
        { d: 'M52 19 C55 31 70 39 68 56 C67 68 59 77 50 79 C41 77 33 68 32 57 C31 48 38 44 41 33 C44 39 48 41 48 46 C51 38 50 28 52 19 Z', fill: '#000' },
        { d: 'M50 56 C53 62 57 65 55 71 C54 75 52 77 50 77 C48 77 46 75 45 71 C43 65 47 62 50 56 Z', fill: '#fff' }
      ]
    },
    {
      id: 'GHS03', name: 'Flame over circle',
      paths: [
        { d: 'M50 17 C51 24 60 28 59 39 C58 46 55 50 50 51 C45 50 42 46 41 39 C40 32 46 30 47 24 C49 28 50 29 50 32 C52 27 51 21 50 17 Z', fill: '#000' },
        { d: 'M65 67 a15 15 0 1 1 -30 0 a15 15 0 1 1 30 0 Z', fill: '#000' },
        { d: 'M60.5 67 a10.5 10.5 0 1 1 -21 0 a10.5 10.5 0 1 1 21 0 Z', fill: '#fff' }
      ]
    },
    {
      id: 'GHS04', name: 'Gas cylinder',
      paths: [
        { d: 'M45 21 H55 V25 H45 Z', fill: '#000' },
        { d: 'M47.5 25 H52.5 V36 H47.5 Z', fill: '#000' },
        { d: 'M40 38 C40 35 42 34 45 34 H55 C58 34 60 35 60 38 V74 C60 77 58 78 55 78 H45 C42 78 40 77 40 74 Z', fill: '#000' }
      ]
    },
    {
      id: 'GHS05', name: 'Corrosion',
      paths: [
        { d: 'M20 30 L29 21 L50 42 L41 51 Z', fill: '#000' },
        { d: 'M42 55 C45 60 45 65 42 68 C39 65 39 60 42 55 Z', fill: '#000' },
        { d: 'M49 57 C52 62 52 67 49 70 C46 67 46 62 49 57 Z', fill: '#000' },
        { d: 'M16 76 H40 L45 81 L49 76 H56 V83 H16 Z', fill: '#000' },
        { d: 'M62 83 V70 H84 V83 Z', fill: '#000' },
        { d: 'M63 70 V61 H67 V70 Z', fill: '#000' },
        { d: 'M68 70 V57 H72 V70 Z', fill: '#000' },
        { d: 'M73 70 V59 H77 V70 Z', fill: '#000' },
        { d: 'M78 70 V63 H82 V70 Z', fill: '#000' },
        { d: 'M62 72 L57 65 L62 64 Z', fill: '#000' }
      ]
    },
    {
      id: 'GHS06', name: 'Skull and crossbones',
      paths: [
        { d: 'M20 26 L72 78 L66 84 L14 32 Z', fill: '#000' },
        { d: 'M80 26 L28 78 L34 84 L86 32 Z', fill: '#000' },
        { d: 'M14 30 a4.5 4.5 0 1 1 9 0 a4.5 4.5 0 1 1 -9 0 Z', fill: '#000' },
        { d: 'M68 81 a4.5 4.5 0 1 1 9 0 a4.5 4.5 0 1 1 -9 0 Z', fill: '#000' },
        { d: 'M82 30 a4.5 4.5 0 1 1 9 0 a4.5 4.5 0 1 1 -9 0 Z', fill: '#000' },
        { d: 'M28 81 a4.5 4.5 0 1 1 9 0 a4.5 4.5 0 1 1 -9 0 Z', fill: '#000' },
        { d: 'M68 39 a18 18 0 1 1 -36 0 a18 18 0 1 1 36 0 Z', fill: '#fff' },
        { d: 'M39 50 H61 V60 Q61 68 50 68 Q39 68 39 60 Z', fill: '#fff' },
        { d: 'M68 39 a18 18 0 1 1 -36 0 a18 18 0 1 1 36 0 Z', fill: '#000' },
        { d: 'M39 50 H61 V60 Q61 68 50 68 Q39 68 39 60 Z', fill: '#000' },
        { d: 'M42 38 a5 5 0 1 1 10 0 a5 5 0 1 1 -10 0 Z', fill: '#fff' },
        { d: 'M48 38 a5 5 0 1 1 10 0 a5 5 0 1 1 -10 0 Z', fill: '#fff' },
        { d: 'M50 46 L54 53 H46 Z', fill: '#fff' },
        { d: 'M45.5 57 H47.1 V67 H45.5 Z', fill: '#fff' },
        { d: 'M49.4 57 H51 V67 H49.4 Z', fill: '#fff' },
        { d: 'M53.3 57 H54.9 V67 H53.3 Z', fill: '#fff' }
      ]
    },
    {
      id: 'GHS07', name: 'Exclamation mark',
      paths: [
        { d: 'M44 21 H56 L53.5 55 H46.5 Z', fill: '#000' },
        { d: 'M56.5 68 a6.5 6.5 0 1 1 -13 0 a6.5 6.5 0 1 1 13 0 Z', fill: '#000' }
      ]
    },
    {
      id: 'GHS08', name: 'Health hazard',
      paths: [
        { d: 'M58 29 a8 8 0 1 1 -16 0 a8 8 0 1 1 16 0 Z', fill: '#000' },
        { d: 'M50 36 C42 36 36 40 31 44 L31 78 H69 V44 C64 40 58 36 50 36 Z', fill: '#000' },
        { d: 'M50 41 L55.6 53.8 L63.9 49 L61.5 57 L63.9 65 L55.6 60.2 L50 73 L44.4 60.2 L36.1 65 L38.5 57 L36.1 49 L44.4 53.8 Z', fill: '#fff' }
      ]
    },
    {
      id: 'GHS09', name: 'Environment',
      paths: [
        { d: 'M32 80 V56 L24 46 L27 43 L33 50 V38 L38 25 L43 38 V50 L49 43 L52 46 L44 56 V80 Z', fill: '#000' },
        { d: 'M78 68 a14 7 0 1 1 -28 0 a14 7 0 1 1 28 0 Z', fill: '#000' },
        { d: 'M77 68 L89 59 V77 Z', fill: '#000' },
        { d: 'M59 66 a1.8 1.8 0 1 1 3.6 0 a1.8 1.8 0 1 1 -3.6 0 Z', fill: '#fff' }
      ]
    }
  ];

  var PICTOGRAM_BY_ID = {};
  GHS_PICTOGRAMS.forEach(function (p) { PICTOGRAM_BY_ID[p.id] = p; });

  /* ------------------------------------------------------------------ *
   * H statements (hazard statements)                                      *
   * ------------------------------------------------------------------ */
  var H_STATEMENTS = {
    H200: 'Unstable explosive',
    H201: 'Explosive; mass explosion hazard',
    H202: 'Explosive; severe projection hazard',
    H203: 'Explosive; fire, blast or projection hazard',
    H204: 'Fire or projection hazard',
    H205: 'May mass explode in fire',
    H220: 'Extremely flammable gas',
    H221: 'Flammable gas',
    H222: 'Extremely flammable aerosol',
    H223: 'Flammable aerosol',
    H224: 'Extremely flammable liquid and vapour',
    H225: 'Highly flammable liquid and vapour',
    H226: 'Flammable liquid and vapour',
    H227: 'Combustible liquid',
    H228: 'Flammable solid',
    H229: 'Pressurised container: May burst if heated',
    H240: 'Heating may cause an explosion',
    H241: 'Heating may cause a fire or explosion',
    H242: 'Heating may cause a fire',
    H250: 'Catches fire spontaneously if exposed to air',
    H251: 'Self-heating; may catch fire',
    H252: 'Self-heating in large quantities; may catch fire',
    H260: 'In contact with water releases flammable gases which may ignite spontaneously',
    H261: 'In contact with water releases flammable gases',
    H270: 'May cause or intensify fire; oxidiser',
    H271: 'May cause fire or explosion; strong oxidiser',
    H272: 'May intensify fire; oxidiser',
    H280: 'Contains gas under pressure; may explode if heated',
    H281: 'Contains refrigerated gas; may cause cryogenic burns or injury',
    H290: 'May be corrosive to metals',
    H300: 'Fatal if swallowed',
    H301: 'Toxic if swallowed',
    H302: 'Harmful if swallowed',
    H304: 'May be fatal if swallowed and enters airways',
    H310: 'Fatal in contact with skin',
    H311: 'Toxic in contact with skin',
    H312: 'Harmful in contact with skin',
    H314: 'Causes severe skin burns and eye damage',
    H315: 'Causes skin irritation',
    H317: 'May cause an allergic skin reaction',
    H318: 'Causes serious eye damage',
    H319: 'Causes serious eye irritation',
    H330: 'Fatal if inhaled',
    H331: 'Toxic if inhaled',
    H332: 'Harmful if inhaled',
    H334: 'May cause allergy or asthma symptoms or breathing difficulties if inhaled',
    H335: 'May cause respiratory irritation',
    H336: 'May cause drowsiness or dizziness',
    H340: 'May cause genetic defects',
    H341: 'Suspected of causing genetic defects',
    H350: 'May cause cancer',
    H351: 'Suspected of causing cancer',
    H360: 'May damage fertility or the unborn child',
    H361: 'Suspected of damaging fertility or the unborn child',
    H362: 'May cause harm to breast-fed children',
    H370: 'Causes damage to organs',
    H371: 'May cause damage to organs',
    H372: 'Causes damage to organs through prolonged or repeated exposure',
    H373: 'May cause damage to organs through prolonged or repeated exposure',
    H400: 'Very toxic to aquatic life',
    H401: 'Toxic to aquatic life',
    H402: 'Harmful to aquatic life',
    H410: 'Very toxic to aquatic life with long lasting effects',
    H411: 'Toxic to aquatic life with long lasting effects',
    H412: 'Harmful to aquatic life with long lasting effects',
    H413: 'May cause long lasting harmful effects to aquatic life',
    H420: 'Harms public health and the environment by destroying ozone in the upper atmosphere'
  };

  /* ------------------------------------------------------------------ *
   * P statements (precautionary statements)                              *
   * ------------------------------------------------------------------ */
  var P_STATEMENTS = {
    P201: 'Obtain special instructions before use.',
    P202: 'Do not handle until all safety precautions have been read and understood.',
    P210: 'Keep away from heat, hot surfaces, sparks, open flames and other ignition sources. No smoking.',
    P220: 'Keep away from clothing and other combustible materials.',
    P233: 'Keep container tightly closed.',
    P234: 'Keep only in original packaging.',
    P235: 'Keep cool.',
    P240: 'Ground and bond container and receiving equipment.',
    P241: 'Use explosion-proof electrical/ventilating/lighting equipment.',
    P242: 'Use only non-sparking tools.',
    P243: 'Take action to prevent static discharges.',
    P251: 'Pressurised container: Do not pierce or burn, even after use.',
    P260: 'Do not breathe dust/fume/gas/mist/vapours/spray.',
    P261: 'Avoid breathing dust/fume/gas/mist/vapours/spray.',
    P264: 'Wash hands thoroughly after handling.',
    P270: 'Do not eat, drink or smoke when using this product.',
    P271: 'Use only outdoors or in a well-ventilated area.',
    P272: 'Contaminated work clothing should not be allowed out of the workplace.',
    P273: 'Avoid release to the environment.',
    P280: 'Wear protective gloves/protective clothing/eye protection/face protection.',
    P285: 'In case of inadequate ventilation wear respiratory protection.',
    P301: 'IF SWALLOWED: ',
    P310: 'Immediately call a POISON CENTER or doctor.',
    P312: 'Call a POISON CENTER or doctor if you feel unwell.',
    P314: 'Get medical advice/attention if you feel unwell.',
    P321: 'Specific treatment (see first-aid instructions in the SDS).',
    P331: 'Do NOT induce vomiting.',
    P332: 'If skin irritation occurs: ',
    P337: 'If eye irritation persists: ',
    P342: 'If experiencing respiratory symptoms: ',
    P362: 'Take off contaminated clothing and ',
    P364: 'wash it before reuse.',
    P370: 'In case of fire: ',
    P390: 'Absorb spillage to prevent material damage.',
    P391: 'Collect spillage.',
    P403: 'Store in a well-ventilated place.',
    P405: 'Store locked up.',
    P406: 'Store in corrosive resistant container with a resistant inner liner.',
    P410: 'Protect from sunlight.',
    P501: 'Dispose of contents/container in accordance with local/regional/national/international regulations.',
    'P301+P310': 'IF SWALLOWED: Immediately call a POISON CENTER or doctor.',
    'P301+P330+P331': 'IF SWALLOWED: Rinse mouth. Do NOT induce vomiting.',
    'P302+P352': 'IF ON SKIN: Wash with plenty of water and soap.',
    'P303+P361+P353': 'IF ON SKIN (or hair): Take off immediately all contaminated clothing. Rinse skin with water [or shower].',
    'P304+P340': 'IF INHALED: Remove person to fresh air and keep comfortable for breathing.',
    'P304+P341': 'IF INHALED: If breathing is difficult, remove person to fresh air and keep comfortable for breathing.',
    'P305+P351+P338': 'IF IN EYES: Rinse cautiously with water for several minutes. Remove contact lenses, if present and easy to do. Continue rinsing.',
    'P306+P360': 'IF ON CLOTHING: Rinse immediately contaminated clothing and skin with plenty of water before removing clothes.',
    'P308+P313': 'IF exposed or concerned: Get medical advice/attention.',
    'P332+P313': 'If skin irritation occurs: Get medical advice/attention.',
    'P333+P313': 'If skin irritation or rash occurs: Get medical advice/attention.',
    'P337+P313': 'If eye irritation persists: Get medical advice/attention.',
    'P342+P311': 'If experiencing respiratory symptoms: Call a POISON CENTER or doctor.',
    'P362+P364': 'Take off contaminated clothing and wash it before reuse.',
    'P370+P378': 'In case of fire: Use dry chemical, CO2, water spray or alcohol-resistant foam to extinguish.',
    'P403+P233': 'Store in a well-ventilated place. Keep container tightly closed.',
    'P403+P235': 'Store in a well-ventilated place. Keep cool.',
    'P410+P403': 'Protect from sunlight. Store in a well-ventilated place.'
  };

  /* ------------------------------------------------------------------ *
   * Ingredient hazard tags (what an ingredient row can be tagged with)   *
   * g = screening group, c = category, h = H statement, pic = pictogram  *
   * ------------------------------------------------------------------ */
  var HAZARD_TAGS = [
    { id: 'flam_liq_1', g: 'flam_liq', c: 1, h: 'H224', pic: 'GHS02', sig: 'Danger', label: 'Flammable liquid — Cat. 1' },
    { id: 'flam_liq_2', g: 'flam_liq', c: 2, h: 'H225', pic: 'GHS02', sig: 'Danger', label: 'Flammable liquid — Cat. 2' },
    { id: 'flam_liq_3', g: 'flam_liq', c: 3, h: 'H226', pic: 'GHS02', sig: 'Warning', label: 'Flammable liquid — Cat. 3' },
    { id: 'flam_liq_4', g: 'flam_liq', c: 4, h: 'H227', pic: '', sig: 'Warning', label: 'Combustible liquid — Cat. 4' },

    { id: 'ox_liq_1', g: 'ox_liq', c: 1, h: 'H271', pic: 'GHS03', sig: 'Danger', label: 'Oxidising liquid — Cat. 1' },
    { id: 'ox_liq_2', g: 'ox_liq', c: 2, h: 'H272', pic: 'GHS03', sig: 'Danger', label: 'Oxidising liquid — Cat. 2' },
    { id: 'ox_liq_3', g: 'ox_liq', c: 3, h: 'H272', pic: 'GHS03', sig: 'Warning', label: 'Oxidising liquid — Cat. 3' },

    { id: 'met_corr_1', g: 'met_corr', c: 1, h: 'H290', pic: 'GHS05', sig: 'Warning', label: 'Corrosive to metals — Cat. 1' },

    { id: 'skin_corr_1', g: 'skin_corr', c: 1, h: 'H314', pic: 'GHS05', sig: 'Danger', label: 'Skin corrosion — Cat. 1' },
    { id: 'skin_irr_2', g: 'skin_corr', c: 2, h: 'H315', pic: 'GHS07', sig: 'Warning', label: 'Skin irritation — Cat. 2' },

    { id: 'eye_dam_1', g: 'eye_damage', c: 1, h: 'H318', pic: 'GHS05', sig: 'Danger', label: 'Serious eye damage — Cat. 1' },
    { id: 'eye_irr_2', g: 'eye_damage', c: 2, h: 'H319', pic: 'GHS07', sig: 'Warning', label: 'Eye irritation — Cat. 2' },

    { id: 'at_oral_1', g: 'acute_oral', c: 1, h: 'H300', pic: 'GHS06', sig: 'Danger', label: 'Acute toxicity, oral — Cat. 1' },
    { id: 'at_oral_2', g: 'acute_oral', c: 2, h: 'H300', pic: 'GHS06', sig: 'Danger', label: 'Acute toxicity, oral — Cat. 2' },
    { id: 'at_oral_3', g: 'acute_oral', c: 3, h: 'H301', pic: 'GHS06', sig: 'Danger', label: 'Acute toxicity, oral — Cat. 3' },
    { id: 'at_oral_4', g: 'acute_oral', c: 4, h: 'H302', pic: 'GHS07', sig: 'Warning', label: 'Acute toxicity, oral — Cat. 4' },

    { id: 'at_dermal_1', g: 'acute_dermal', c: 1, h: 'H310', pic: 'GHS06', sig: 'Danger', label: 'Acute toxicity, dermal — Cat. 1' },
    { id: 'at_dermal_2', g: 'acute_dermal', c: 2, h: 'H310', pic: 'GHS06', sig: 'Danger', label: 'Acute toxicity, dermal — Cat. 2' },
    { id: 'at_dermal_3', g: 'acute_dermal', c: 3, h: 'H311', pic: 'GHS06', sig: 'Danger', label: 'Acute toxicity, dermal — Cat. 3' },
    { id: 'at_dermal_4', g: 'acute_dermal', c: 4, h: 'H312', pic: 'GHS07', sig: 'Warning', label: 'Acute toxicity, dermal — Cat. 4' },

    { id: 'at_inhal_1', g: 'acute_inhal', c: 1, h: 'H330', pic: 'GHS06', sig: 'Danger', label: 'Acute toxicity, inhalation — Cat. 1' },
    { id: 'at_inhal_2', g: 'acute_inhal', c: 2, h: 'H330', pic: 'GHS06', sig: 'Danger', label: 'Acute toxicity, inhalation — Cat. 2' },
    { id: 'at_inhal_3', g: 'acute_inhal', c: 3, h: 'H331', pic: 'GHS06', sig: 'Danger', label: 'Acute toxicity, inhalation — Cat. 3' },
    { id: 'at_inhal_4', g: 'acute_inhal', c: 4, h: 'H332', pic: 'GHS07', sig: 'Warning', label: 'Acute toxicity, inhalation — Cat. 4' },

    { id: 'stot_se_1', g: 'stot_se', c: 1, h: 'H370', pic: 'GHS08', sig: 'Danger', label: 'STOT — single exposure, Cat. 1' },
    { id: 'stot_se_2', g: 'stot_se', c: 2, h: 'H371', pic: 'GHS08', sig: 'Warning', label: 'STOT — single exposure, Cat. 2' },
    { id: 'stot_se_3', g: 'stot_se', c: 3, h: 'H335', pic: 'GHS07', sig: 'Warning', label: 'STOT — single exposure, Cat. 3 (respiratory irritation)' },

    { id: 'stot_re_1', g: 'stot_re', c: 1, h: 'H372', pic: 'GHS08', sig: 'Danger', label: 'STOT — repeated exposure, Cat. 1' },
    { id: 'stot_re_2', g: 'stot_re', c: 2, h: 'H373', pic: 'GHS08', sig: 'Warning', label: 'STOT — repeated exposure, Cat. 2' },

    { id: 'asp_1', g: 'asp', c: 1, h: 'H304', pic: 'GHS08', sig: 'Danger', label: 'Aspiration hazard — Cat. 1' },

    { id: 'carc_1', g: 'carc', c: 1, h: 'H350', pic: 'GHS08', sig: 'Danger', label: 'Carcinogenicity — Cat. 1A/1B' },
    { id: 'carc_2', g: 'carc', c: 2, h: 'H351', pic: 'GHS08', sig: 'Warning', label: 'Carcinogenicity — Cat. 2' },

    { id: 'muta_1', g: 'muta', c: 1, h: 'H340', pic: 'GHS08', sig: 'Danger', label: 'Germ cell mutagenicity — Cat. 1A/1B' },
    { id: 'muta_2', g: 'muta', c: 2, h: 'H341', pic: 'GHS08', sig: 'Warning', label: 'Germ cell mutagenicity — Cat. 2' },

    { id: 'repr_1', g: 'repr', c: 1, h: 'H360', pic: 'GHS08', sig: 'Danger', label: 'Reproductive toxicity — Cat. 1A/1B' },
    { id: 'repr_2', g: 'repr', c: 2, h: 'H361', pic: 'GHS08', sig: 'Warning', label: 'Reproductive toxicity — Cat. 2' },

    { id: 'resp_sens_1', g: 'resp_sens', c: 1, h: 'H334', pic: 'GHS08', sig: 'Danger', label: 'Respiratory sensitiser — Cat. 1' },
    { id: 'skin_sens_1', g: 'skin_sens', c: 1, h: 'H317', pic: 'GHS07', sig: 'Warning', label: 'Skin sensitiser — Cat. 1' },

    { id: 'aq_acute_1', g: 'aq_acute', c: 1, h: 'H400', pic: 'GHS09', sig: '', label: 'Aquatic acute — Cat. 1' },

    { id: 'aq_chronic_1', g: 'aq_chronic', c: 1, h: 'H410', pic: 'GHS09', sig: '', label: 'Aquatic chronic — Cat. 1' },
    { id: 'aq_chronic_2', g: 'aq_chronic', c: 2, h: 'H411', pic: 'GHS09', sig: '', label: 'Aquatic chronic — Cat. 2' },
    { id: 'aq_chronic_3', g: 'aq_chronic', c: 3, h: 'H412', pic: '', sig: '', label: 'Aquatic chronic — Cat. 3' },
    { id: 'aq_chronic_4', g: 'aq_chronic', c: 4, h: 'H413', pic: '', sig: '', label: 'Aquatic chronic — Cat. 4' }
  ];

  var TAG_BY_ID = {};
  HAZARD_TAGS.forEach(function (t) { TAG_BY_ID[t.id] = t; });

  /* Display metadata per screening group */
  var GROUP_META = {
    flam_liq: { name: 'Flammable liquids', short: 'Flammable liquid' },
    ox_liq: { name: 'Oxidising liquids', short: 'Oxidising liquid' },
    met_corr: { name: 'Corrosive to metals', short: 'Corrosive to metals' },
    skin_corr: { name: 'Skin corrosion/irritation', short: 'Skin' },
    eye_damage: { name: 'Serious eye damage/eye irritation', short: 'Eye' },
    acute_oral: { name: 'Acute toxicity — oral', short: 'Acute oral' },
    acute_dermal: { name: 'Acute toxicity — dermal', short: 'Acute dermal' },
    acute_inhal: { name: 'Acute toxicity — inhalation', short: 'Acute inhalation' },
    stot_se: { name: 'STOT — single exposure', short: 'STOT SE' },
    stot_re: { name: 'STOT — repeated exposure', short: 'STOT RE' },
    asp: { name: 'Aspiration hazard', short: 'Aspiration' },
    carc: { name: 'Carcinogenicity', short: 'Carcinogenicity' },
    muta: { name: 'Germ cell mutagenicity', short: 'Mutagenicity' },
    repr: { name: 'Reproductive toxicity', short: 'Reproductive' },
    resp_sens: { name: 'Respiratory sensitisation', short: 'Resp. sensitiser' },
    skin_sens: { name: 'Skin sensitisation', short: 'Skin sensitiser' },
    aq_acute: { name: 'Hazardous to the aquatic environment — acute', short: 'Aquatic acute' },
    aq_chronic: { name: 'Hazardous to the aquatic environment — chronic', short: 'Aquatic chronic' }
  };

  /* ------------------------------------------------------------------ *
   * Conservative screening rules (simplified GHS mixture cut-offs).      *
   * Each row: category c is selected when the summed concentration of    *
   * the listed ingredient categories (cats) reaches `min` % w/w.         *
   * For acute toxicity the ATE mixture formula is used (see engine).     *
   * These are intentionally conservative screening cut-offs — not the    *
   * full regulatory mixture algorithm. Always verify with an EHS pro.    *
   * ------------------------------------------------------------------ */
  var SCREEN_RULES = [
    { g: 'flam_liq', rows: [
      { c: 1, min: 95, cats: [1] },
      { c: 2, min: 60, cats: [1, 2] },
      { c: 3, min: 25, cats: [1, 2, 3] },
      { c: 4, min: 10, cats: [1, 2, 3, 4] }
    ] },
    { g: 'ox_liq', rows: [
      { c: 1, min: 50, cats: [1] },
      { c: 2, min: 50, cats: [2] },
      { c: 3, min: 50, cats: [3] }
    ] },
    { g: 'met_corr', rows: [ { c: 1, min: 25, cats: [1] } ] },
    { g: 'skin_corr', rows: [
      { c: 1, min: 5, cats: [1] },
      { c: 2, min: 10, cats: [1, 2] }
    ] },
    { g: 'eye_damage', rows: [
      { c: 1, min: 3, cats: [1], also: ['skin_corr:1'] },
      { c: 2, min: 10, cats: [1, 2], also: ['skin_corr:1'] }
    ] },
    { g: 'acute_oral', ate: true, unit: 'mg/kg', defaults: { 1: 5, 2: 50, 3: 300, 4: 2000 },
      rows: [ { c: 1, max: 5 }, { c: 2, max: 50 }, { c: 3, max: 300 }, { c: 4, max: 2000 } ] },
    { g: 'acute_dermal', ate: true, unit: 'mg/kg', defaults: { 1: 50, 2: 200, 3: 1000, 4: 2000 },
      rows: [ { c: 1, max: 50 }, { c: 2, max: 200 }, { c: 3, max: 1000 }, { c: 4, max: 2000 } ] },
    { g: 'acute_inhal', ate: true, unit: 'mg/L (vapour)', defaults: { 1: 0.05, 2: 0.5, 3: 1.0, 4: 5.0 },
      rows: [ { c: 1, max: 0.05 }, { c: 2, max: 0.5 }, { c: 3, max: 1.0 }, { c: 4, max: 5.0 } ] },
    { g: 'stot_se', rows: [
      { c: 1, min: 10, cats: [1] },
      { c: 2, min: 10, cats: [2] },
      { c: 3, min: 20, cats: [3] }
    ] },
    { g: 'stot_re', rows: [
      { c: 1, min: 10, cats: [1] },
      { c: 2, min: 10, cats: [2] }
    ] },
    { g: 'asp', rows: [ { c: 1, min: 10, cats: [1] } ] },
    { g: 'carc', rows: [
      { c: 1, min: 0.1, cats: [1] },
      { c: 2, min: 1, cats: [2] }
    ] },
    { g: 'muta', rows: [
      { c: 1, min: 0.1, cats: [1] },
      { c: 2, min: 1, cats: [2] }
    ] },
    { g: 'repr', rows: [
      { c: 1, min: 0.1, cats: [1] },
      { c: 2, min: 1, cats: [2] }
    ] },
    { g: 'resp_sens', rows: [ { c: 1, min: 1, cats: [1] } ] },
    { g: 'skin_sens', rows: [ { c: 1, min: 1, cats: [1] } ] },
    { g: 'aq_acute', rows: [ { c: 1, min: 25, cats: [1] } ] },
    { g: 'aq_chronic', rows: [
      { c: 1, min: 25, cats: [1] },
      { c: 2, min: 25, cats: [1, 2] },
      { c: 3, min: 25, cats: [1, 2, 3] },
      { c: 4, min: 25, cats: [1, 2, 3, 4] }
    ] }
  ];

  /* Suggested precautionary statements per screening group */
  var P_SUGGEST = {
    flam_liq: ['P210', 'P233', 'P240', 'P241', 'P242', 'P243', 'P280', 'P303+P361+P353', 'P370+P378', 'P403+P235', 'P501'],
    ox_liq: ['P210', 'P220', 'P280', 'P306+P360', 'P370+P378', 'P403', 'P501'],
    met_corr: ['P234', 'P390', 'P406', 'P501'],
    skin_corr: ['P260', 'P264', 'P280', 'P301+P330+P331', 'P303+P361+P353', 'P305+P351+P338', 'P310', 'P405', 'P501'],
    eye_damage: ['P280', 'P305+P351+P338', 'P310', 'P501'],
    acute_oral: ['P264', 'P270', 'P280', 'P301+P310', 'P302+P352', 'P304+P340', 'P305+P351+P338', 'P310', 'P312', 'P405', 'P403+P233', 'P501'],
    acute_dermal: ['P264', 'P270', 'P280', 'P301+P310', 'P302+P352', 'P304+P340', 'P305+P351+P338', 'P310', 'P312', 'P405', 'P403+P233', 'P501'],
    acute_inhal: ['P264', 'P270', 'P280', 'P301+P310', 'P302+P352', 'P304+P340', 'P305+P351+P338', 'P310', 'P312', 'P405', 'P403+P233', 'P501'],
    stot_se: ['P260', 'P264', 'P270', 'P308+P313', 'P314', 'P405', 'P501'],
    stot_re: ['P260', 'P314', 'P501'],
    asp: ['P301+P310', 'P331', 'P405', 'P501'],
    carc: ['P201', 'P202', 'P280', 'P308+P313', 'P405', 'P501'],
    muta: ['P201', 'P202', 'P280', 'P308+P313', 'P405', 'P501'],
    repr: ['P201', 'P202', 'P280', 'P308+P313', 'P405', 'P501'],
    resp_sens: ['P261', 'P285', 'P304+P341', 'P342+P311', 'P403+P233', 'P501'],
    skin_sens: ['P261', 'P272', 'P280', 'P302+P352', 'P333+P313', 'P362+P364', 'P501'],
    aq_acute: ['P273', 'P391', 'P501'],
    aq_chronic: ['P273', 'P391', 'P501']
  };

  /* Category labels for each group (used in Section 2 classification names) */
  var CAT_LABEL = {
    flam_liq: { 1: 'Category 1', 2: 'Category 2', 3: 'Category 3', 4: 'Category 4' },
    ox_liq: { 1: 'Category 1', 2: 'Category 2', 3: 'Category 3' },
    met_corr: { 1: 'Category 1' },
    skin_corr: { 1: 'Category 1', 2: 'Category 2' },
    eye_damage: { 1: 'Category 1', 2: 'Category 2' },
    acute_oral: { 1: 'Category 1', 2: 'Category 2', 3: 'Category 3', 4: 'Category 4' },
    acute_dermal: { 1: 'Category 1', 2: 'Category 2', 3: 'Category 3', 4: 'Category 4' },
    acute_inhal: { 1: 'Category 1', 2: 'Category 2', 3: 'Category 3', 4: 'Category 4' },
    stot_se: { 1: 'Category 1', 2: 'Category 2', 3: 'Category 3' },
    stot_re: { 1: 'Category 1', 2: 'Category 2' },
    asp: { 1: 'Category 1' },
    carc: { 1: 'Category 1A/1B', 2: 'Category 2' },
    muta: { 1: 'Category 1A/1B', 2: 'Category 2' },
    repr: { 1: 'Category 1A/1B', 2: 'Category 2' },
    resp_sens: { 1: 'Category 1' },
    skin_sens: { 1: 'Category 1' },
    aq_acute: { 1: 'Category 1' },
    aq_chronic: { 1: 'Category 1', 2: 'Category 2', 3: 'Category 3', 4: 'Category 4' }
  };

  /* GHS label size presets — width × height in points (1 in = 72 pt) */
  var LABEL_PRESETS = {
    '4x6': { id: '4x6', name: '4 × 6 in (portrait)', w: 288, h: 432, kind: 'single' },
    '2x4': { id: '2x4', name: '2 × 4 in (small container)', w: 144, h: 288, kind: 'single' },
    '4x2': { id: '4x2', name: '4 × 2 in (wide)', w: 288, h: 144, kind: 'single' },
    'letter4up': { id: 'letter4up', name: 'Letter sheet — 4 labels (4 × 2 in)', w: 612, h: 792, kind: 'sheet', cellW: 288, cellH: 144 }
  };

  global.GHS_DATA = {
    BORDER_PATH: BORDER_PATH,
    GHS_PICTOGRAMS: GHS_PICTOGRAMS,
    PICTOGRAM_BY_ID: PICTOGRAM_BY_ID,
    H_STATEMENTS: H_STATEMENTS,
    P_STATEMENTS: P_STATEMENTS,
    HAZARD_TAGS: HAZARD_TAGS,
    TAG_BY_ID: TAG_BY_ID,
    GROUP_META: GROUP_META,
    SCREEN_RULES: SCREEN_RULES,
    P_SUGGEST: P_SUGGEST,
    CAT_LABEL: CAT_LABEL,
    LABEL_PRESETS: LABEL_PRESETS
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = global.GHS_DATA;
  }
})(typeof window !== 'undefined' ? window : globalThis);

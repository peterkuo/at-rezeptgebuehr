'use strict';

// Single-source-of-truth adapter delegating all Austria 2026 Rezeptgebühr (€7.55 frozen),
// REGO 2% annual cap (§ 136, § 809 ASVG, RBRS 2026 §§ 10–17), and Part 2 social-protection
// exemption (§ 293 ASVG, RBRS 2026 §§ 6–7, ÖGK 2026 schedule) exact BigInt calculations to
// calculator-kit v1.1.0 + calc-descriptor.js.
const AtRezeptgebuehrCalc = (() => {
const isNodeCjs = typeof module !== 'undefined' && typeof require === 'function';
const CK = isNodeCjs
  ? require('./calc-kit.js')
  : (typeof CalculatorKit !== 'undefined' ? CalculatorKit : null);
const DESCRIPTOR = isNodeCjs
  ? require('./calc-descriptor.js')
  : (typeof CalculatorDescriptor !== 'undefined' ? CalculatorDescriptor : null);

if (!CK || !DESCRIPTOR) {
  throw new Error('CalculatorKit runtime and CalculatorDescriptor must be loaded before calc.js');
}

const kitEngine = CK.createCalculatorEngine(DESCRIPTOR);
const AT_2026 = DESCRIPTOR.params.at2026;

const LAW_META = Object.freeze({
  region: 'AT',
  jurisdiction: DESCRIPTOR.LAW_META.jurisdiction,
  taxYear: Number(DESCRIPTOR.LAW_META.taxYear),
  effectiveFrom: DESCRIPTOR.LAW_META.effectiveFrom,
  effectiveTo: DESCRIPTOR.LAW_META.effectiveTo,
  reviewDue: DESCRIPTOR.LAW_META.reviewDue,
  timeZone: DESCRIPTOR.LAW_META.timeZone,
  authority: DESCRIPTOR.LAW_META.authority,
  officialUrl: DESCRIPTOR.LAW_META.officialUrl
});

function getViennaTodayIso(now = new Date()) {
  if (!(now instanceof Date) || Number.isNaN(now.getTime())) {
    throw new TypeError('getViennaTodayIso requires a valid Date');
  }
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: LAW_META.timeZone || 'Europe/Vienna',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).formatToParts(now).map(p => [p.type, p.value])
  );
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function isLawReviewDue(now = new Date()) {
  const iso = getViennaTodayIso(now);
  return Number(iso.replaceAll('-', '')) >= Number(LAW_META.reviewDue.replaceAll('-', ''));
}

const RX_FEE_2026_CENTS = Number(AT_2026.rxFeeCents); // 755 (€7.55)
const SINGLE_STANDARD_CENTS = Number(AT_2026.singleStandardCents); // 130839 (€1,308.39)
const SINGLE_ELEVATED_CENTS = Number(AT_2026.singleElevatedCents); // 150465 (€1,504.65)
const COUPLE_STANDARD_CENTS = Number(AT_2026.coupleStandardCents); // 206412 (€2,064.12)
const COUPLE_ELEVATED_CENTS = Number(AT_2026.coupleElevatedCents); // 237374 (€2,373.74)
const CHILD_ADDITION_CENTS = Number(AT_2026.childAdditionCents); // 20188 (€201.88)
const CHILD_INCOME_LIMIT_CENTS = Number(AT_2026.childIncomeLimitCents); // 48123 (€481.23)
const MIN_REGO_ANNUAL_NET_CENTS = Number(AT_2026.minRegoAnnualNetCents); // 1570068 (€15,700.68)
const MAX_ANNUAL_NET_CENTS = 200000000; // €2,000,000.00

const VALID_BOOL_FLAGS = Object.freeze(['0', '1']);

const DEFAULT_STATE = Object.freeze({
  isAutomaticallyExempt: '0',
  hasPartner: '0',
  hasElevatedMedNeed: '0',
  qualifyingChildren: 0,
  insuredMonthlyNetCents: 250000,
  partnerMonthlyNetCents: 0,
  otherHouseholdMonthlyNetCents: 0,
  annualNetIncomeCents: 3000000,
  standardRxCount: 20,
  subFeeRxTotalCents: 2450,
  priorYearCreditCents: 0
});

const SCENARIO_PRESETS = Object.freeze({
  singleStandardRego: Object.freeze({ ...DEFAULT_STATE }),
  regoFloorSubFee: Object.freeze({
    ...DEFAULT_STATE,
    insuredMonthlyNetCents: 135000,
    annualNetIncomeCents: 1440000,
    standardRxCount: 41,
    subFeeRxTotalCents: 1280
  }),
  singleElevatedEligible: Object.freeze({
    ...DEFAULT_STATE,
    hasElevatedMedNeed: '1',
    insuredMonthlyNetCents: 148000,
    annualNetIncomeCents: 1776000,
    standardRxCount: 10,
    subFeeRxTotalCents: 0
  }),
  coupleTwoKidsEligible: Object.freeze({
    ...DEFAULT_STATE,
    hasPartner: '1',
    qualifyingChildren: 2,
    insuredMonthlyNetCents: 150000,
    partnerMonthlyNetCents: 80000,
    otherHouseholdMonthlyNetCents: 120000,
    annualNetIncomeCents: 1800000,
    standardRxCount: 0,
    subFeeRxTotalCents: 0
  })
});

const RUNTIME_STATE_ALLOWED_KEYS = Object.freeze(Object.keys(DEFAULT_STATE));
const RUNTIME_STATE_KEY_SET = new Set(RUNTIME_STATE_ALLOWED_KEYS);

const RUNTIME_DRAFT_ALLOWED_KEYS = Object.freeze([
  'qualifyingChildren',
  'insuredMonthlyNetEur',
  'partnerMonthlyNetEur',
  'otherHouseholdMonthlyNetEur',
  'annualNetIncomeEur',
  'standardRxCount',
  'subFeeRxTotalEur',
  'priorYearCreditEur'
]);
const RUNTIME_DRAFT_KEY_SET = new Set(RUNTIME_DRAFT_ALLOWED_KEYS);

const MONEY_FIELDS = Object.freeze([
  { eurKey: 'insuredMonthlyNetEur', centsKey: 'insuredMonthlyNetCents', max: 10000000 },
  { eurKey: 'partnerMonthlyNetEur', centsKey: 'partnerMonthlyNetCents', max: 10000000 },
  { eurKey: 'otherHouseholdMonthlyNetEur', centsKey: 'otherHouseholdMonthlyNetCents', max: 10000000 },
  { eurKey: 'annualNetIncomeEur', centsKey: 'annualNetIncomeCents', max: MAX_ANNUAL_NET_CENTS },
  { eurKey: 'subFeeRxTotalEur', centsKey: 'subFeeRxTotalCents', max: 1000000 },
  { eurKey: 'priorYearCreditEur', centsKey: 'priorYearCreditCents', max: 1000000 }
]);

const INT_FIELDS = Object.freeze([
  { key: 'qualifyingChildren', min: 0, max: 15 },
  { key: 'standardRxCount', min: 0, max: 500 }
]);

const COMPUTE_INPUT_KEY_SET = new Set([
  ...RUNTIME_STATE_ALLOWED_KEYS,
  ...MONEY_FIELDS.map(f => f.eurKey),
  'evaluationDate'
]);

function formatCentsForInput(cents) {
  const n = typeof cents === 'bigint' ? Number(cents) : Number(cents);
  if (!Number.isSafeInteger(n) || n < 0) return '0.00';
  const whole = Math.floor(n / 100);
  const frac = String(n % 100).padStart(2, '0');
  return `${whole}.${frac}`;
}

function fmtEurCents(cents, lang = 'de') {
  const bi = typeof cents === 'bigint' ? cents : BigInt(Math.round(Number(cents || 0)));
  const neg = bi < 0n;
  const abs = neg ? -bi : bi;
  const whole = (abs / 100n).toString();
  const frac = (abs % 100n).toString().padStart(2, '0');
  const sep = lang === 'en' ? ',' : '.';
  const dec = lang === 'en' ? '.' : ',';
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, sep);
  const sign = neg ? '−' : '';
  return lang === 'en' ? `${sign}€${grouped}${dec}${frac}` : `${sign}${grouped}${dec}${frac} €`;
}

function fmtEur(cents, lang = 'de') {
  return fmtEurCents(cents, lang);
}

function parseEurCentsStrict(raw, maxCents = MAX_ANNUAL_NET_CENTS) {
  if (typeof raw !== 'string') return { ok: false, cents: null, reason: 'not-string' };
  const trimmed = raw.trim();
  if (!trimmed) return { ok: false, cents: null, reason: 'empty' };
  if (!/^\d+(?:\.\d{1,2})?$/.test(trimmed)) {
    return { ok: false, cents: null, reason: 'invalid-format' };
  }
  const parsed = CK.parseStrictInputNumber(trimmed, {
    digits: 2,
    decimal: '.',
    group: ',',
    allowGrouping: false,
    allowSpaceGrouping: false,
    signed: false,
    min: 0n,
    max: BigInt(maxCents)
  });
  if (parsed.status !== 'ok') return { ok: false, cents: null, reason: parsed.reason || 'out-of-range' };
  return { ok: true, cents: Number(parsed.value), reason: null };
}

function parseUiEurCents(raw, maxCents = MAX_ANNUAL_NET_CENTS) {
  if (typeof raw !== 'string') return { ok: false, cents: null, reason: 'not-string' };
  const trimmed = raw.trim();
  if (!trimmed) return { ok: false, cents: null, reason: 'empty' };
  if (trimmed.includes(',')) {
    // Allow unambiguous Austrian/German decimal comma with 1–2 decimal digits (no dot, no thousands separator)
    if (!/^\d+,\d{1,2}$/.test(trimmed)) {
      return { ok: false, cents: null, reason: 'invalid-format' };
    }
    return parseEurCentsStrict(trimmed.replace(',', '.'), maxCents);
  }
  return parseEurCentsStrict(trimmed, maxCents);
}

function parseIntStrict(raw, min, max) {
  if (typeof raw !== 'string') return { ok: false, value: null, reason: 'not-string' };
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return { ok: false, value: null, reason: 'invalid-integer' };
  const num = Number(trimmed);
  if (!Number.isSafeInteger(num) || num < min || num > max) {
    return { ok: false, value: null, reason: 'out-of-range' };
  }
  return { ok: true, value: num, reason: null };
}

function checkPlainKeysOnly(obj, allowedSet) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return { ok: false, errorField: null, reason: 'invalid-input-object' };
  }
  if (Object.getOwnPropertySymbols(obj).length > 0) {
    return { ok: false, errorField: null, reason: 'symbol-key-not-allowed' };
  }
  for (const k of Object.getOwnPropertyNames(obj)) {
    const desc = Object.getOwnPropertyDescriptor(obj, k);
    if (!desc || !desc.enumerable) {
      return { ok: false, errorField: k, reason: 'non-enumerable-key' };
    }
    if (!allowedSet.has(k)) {
      return { ok: false, errorField: k, reason: 'unknown-field' };
    }
    if (obj[k] === undefined) {
      return { ok: false, errorField: k, reason: 'undefined-field' };
    }
  }
  return { ok: true, errorField: null, reason: null };
}

function rejectResult(reason, errorField = null) {
  return {
    ok: false,
    actionsAllowed: false,
    reason,
    errorField,
    ruleSetId: null
  };
}

function validateCrossField(s) {
  if (s.partnerMonthlyNetCents > 0 && s.hasPartner !== '1') {
    return rejectResult('partner-income-requires-partner', 'partnerMonthlyNetEur');
  }
  return null;
}

function computeAtRezeptgebuehr(rawInput = {}, options = {}) {
  const keyCheck = checkPlainKeysOnly(rawInput, COMPUTE_INPUT_KEY_SET);
  if (!keyCheck.ok) return rejectResult(keyCheck.reason, keyCheck.errorField);

  if (options && typeof options !== 'object') {
    return rejectResult('invalid-options', null);
  }
  if (Object.prototype.hasOwnProperty.call(rawInput, 'evaluationDate') && options && options.evaluationDate !== undefined) {
    if (rawInput.evaluationDate !== options.evaluationDate) {
      return rejectResult('conflicting-evaluation-date', 'evaluationDate');
    }
  }
  const evalDate = options?.evaluationDate ?? rawInput.evaluationDate ?? getViennaTodayIso();
  if (typeof evalDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(evalDate)) {
    return rejectResult('invalid-evaluation-date', 'evaluationDate');
  }

  const s = { ...DEFAULT_STATE };

  for (const k of ['isAutomaticallyExempt', 'hasPartner', 'hasElevatedMedNeed']) {
    if (Object.prototype.hasOwnProperty.call(rawInput, k)) {
      const v = rawInput[k];
      if (typeof v !== 'string' || !VALID_BOOL_FLAGS.includes(v)) {
        return rejectResult('invalid-enum', k);
      }
      s[k] = v;
    }
  }

  for (const { key, min, max } of INT_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(rawInput, key)) {
      const v = rawInput[key];
      if (typeof v === 'number') {
        if (!Number.isSafeInteger(v) || v < min || v > max) {
          return rejectResult('invalid-integer', key);
        }
        s[key] = v;
      } else if (typeof v === 'string') {
        const p = parseIntStrict(v, min, max);
        if (!p.ok) return rejectResult(p.reason, key);
        s[key] = p.value;
      } else {
        return rejectResult('invalid-integer', key);
      }
    }
  }

  for (const { eurKey, centsKey, max } of MONEY_FIELDS) {
    const hasEur = Object.prototype.hasOwnProperty.call(rawInput, eurKey);
    const hasCents = Object.prototype.hasOwnProperty.call(rawInput, centsKey);
    if (hasEur && hasCents) {
      return rejectResult('conflicting-eur-and-cents', eurKey);
    }
    if (hasEur) {
      const p = parseEurCentsStrict(rawInput[eurKey], max);
      if (!p.ok) return rejectResult(p.reason, eurKey);
      s[centsKey] = p.cents;
    } else if (hasCents) {
      const v = rawInput[centsKey];
      if (typeof v !== 'number' || !Number.isSafeInteger(v) || v < 0 || v > max) {
        return rejectResult('invalid-cents', centsKey);
      }
      s[centsKey] = v;
    }
  }

  const crossErr = validateCrossField(s);
  if (crossErr) return crossErr;

  const kitInputs = {
    isAutomaticallyExempt: s.isAutomaticallyExempt,
    hasPartner: s.hasPartner,
    hasElevatedMedNeed: s.hasElevatedMedNeed,
    qualifyingChildren: String(s.qualifyingChildren),
    insuredMonthlyNetEur: formatCentsForInput(s.insuredMonthlyNetCents),
    partnerMonthlyNetEur: formatCentsForInput(s.partnerMonthlyNetCents),
    otherHouseholdMonthlyNetEur: formatCentsForInput(s.otherHouseholdMonthlyNetCents),
    annualNetIncomeEur: formatCentsForInput(s.annualNetIncomeCents),
    standardRxCount: String(s.standardRxCount),
    subFeeRxTotalEur: formatCentsForInput(s.subFeeRxTotalCents),
    priorYearCreditEur: formatCentsForInput(s.priorYearCreditCents)
  };

  const res = kitEngine.evaluate(kitInputs, { evaluationDate: evalDate });
  if (!res.actionsAllowed || !res.snapshot) {
    return rejectResult(res.reason || 'engine-retracted', res.errorField || null);
  }

  const out = res.snapshot.outputs;
  const toNum = v => (typeof v === 'bigint' ? Number(v) : v);

  return {
    ok: true,
    actionsAllowed: true,
    reason: null,
    errorField: null,
    ruleSetId: res.snapshot.ruleSetId,
    evaluationDate: evalDate,
    state: s,
    partnerWeightedCents: toNum(out.partnerWeightedCents),
    otherWeightedCents: toNum(out.otherWeightedCents),
    assessableMonthlyHouseholdNetCents: toNum(out.assessableMonthlyHouseholdNetCents),
    baseRichtsatzCents: toNum(out.baseRichtsatzCents),
    childRichtsatzAdditionCents: toNum(out.childRichtsatzAdditionCents),
    applicableRichtsatzCents: toNum(out.applicableRichtsatzCents),
    qualifiesForApplicationExemption: Boolean(out.qualifiesForApplicationExemption),
    richtsatzHeadroomCents: toNum(out.richtsatzHeadroomCents),
    richtsatzExcessCents: toNum(out.richtsatzExcessCents),
    serviceEntgeltExemptNow: Boolean(out.serviceEntgeltExemptNow),
    serviceEntgeltExemptIfApproved: Boolean(out.serviceEntgeltExemptIfApproved),
    regoFloorApplied: Boolean(out.regoFloorApplied),
    effectiveRegoAnnualNetCents: toNum(out.effectiveRegoAnnualNetCents),
    regoCapCents: toNum(out.regoCapCents),
    standardRxFeesCents: toNum(out.standardRxFeesCents),
    totalCreditedCents: toNum(out.totalCreditedCents),
    regoCapReached: Boolean(out.regoCapReached),
    regoExemptionTriggered: Boolean(out.regoExemptionTriggered),
    remainingToRegoCapCents: toNum(out.remainingToRegoCapCents),
    standardRxRemainingToExceed: toNum(out.standardRxRemainingToExceed),
    arithmeticExcessOverCapCents: toNum(out.arithmeticExcessOverCapCents),
    exemptionStatus: String(out.exemptionStatus)
  };
}

function evaluateRuntimeWithDrafts(stateObj, draftsObj = {}, options = {}) {
  const stCheck = checkPlainKeysOnly(stateObj, RUNTIME_STATE_KEY_SET);
  if (!stCheck.ok) return rejectResult(stCheck.reason, stCheck.errorField);
  const drCheck = checkPlainKeysOnly(draftsObj, RUNTIME_DRAFT_KEY_SET);
  if (!drCheck.ok) return rejectResult(drCheck.reason, drCheck.errorField);

  if (Object.keys(draftsObj).length > 0) {
    const firstKey = Object.keys(draftsObj)[0];
    return rejectResult('invalid-draft', firstKey);
  }
  const evalDate = options?.evaluationDate ?? getViennaTodayIso();
  return computeAtRezeptgebuehr(stateObj, { evaluationDate: evalDate });
}

function normalizeStateRuntime(candidate) {
  const r = computeAtRezeptgebuehr(candidate, { evaluationDate: '2026-06-15' });
  return r.ok ? { ...r.state } : { ...DEFAULT_STATE };
}

function encodeScenarioHash(s) {
  const p = new URLSearchParams();
  p.set('ae', s.isAutomaticallyExempt);
  p.set('pt', s.hasPartner);
  p.set('el', s.hasElevatedMedNeed);
  p.set('ch', String(s.qualifyingChildren));
  p.set('im', formatCentsForInput(s.insuredMonthlyNetCents));
  p.set('pm', formatCentsForInput(s.partnerMonthlyNetCents));
  p.set('om', formatCentsForInput(s.otherHouseholdMonthlyNetCents));
  p.set('an', formatCentsForInput(s.annualNetIncomeCents));
  p.set('rx', String(s.standardRxCount));
  p.set('sf', formatCentsForInput(s.subFeeRxTotalCents));
  p.set('pc', formatCentsForInput(s.priorYearCreditCents));
  return '#' + p.toString();
}

const HASH_KEY_MAP = Object.freeze({
  ae: 'isAutomaticallyExempt',
  pt: 'hasPartner',
  el: 'hasElevatedMedNeed',
  ch: 'qualifyingChildren',
  im: 'insuredMonthlyNetEur',
  pm: 'partnerMonthlyNetEur',
  om: 'otherHouseholdMonthlyNetEur',
  an: 'annualNetIncomeEur',
  rx: 'standardRxCount',
  sf: 'subFeeRxTotalEur',
  pc: 'priorYearCreditEur'
});

function parseScenarioHashStatus(hashStr) {
  if (!hashStr || hashStr === '#') return { status: 'empty', state: null, reason: null };
  const raw = hashStr.startsWith('#') ? hashStr.slice(1) : hashStr;
  if (!raw.trim()) return { status: 'empty', state: null, reason: null };
  const params = new URLSearchParams(raw);
  const input = {};
  const seen = new Set();
  for (const [k, v] of params.entries()) {
    if (!Object.prototype.hasOwnProperty.call(HASH_KEY_MAP, k) || seen.has(k)) {
      return { status: 'invalid', state: null, reason: 'unknown-or-duplicate-hash-param' };
    }
    seen.add(k);
    input[HASH_KEY_MAP[k]] = v;
  }
  const check = computeAtRezeptgebuehr(input, { evaluationDate: '2026-06-15' });
  if (!check.ok) {
    return { status: 'invalid', state: null, reason: check.reason || 'invalid-hash' };
  }
  return { status: 'valid', state: check.state, reason: null };
}

function parseScenarioHash(hashStr) {
  const r = parseScenarioHashStatus(hashStr);
  return r.status === 'valid' ? r.state : null;
}

const api = Object.freeze({
  LAW_META,
  getViennaTodayIso,
  isLawReviewDue,
  RX_FEE_2026_CENTS,
  SINGLE_STANDARD_CENTS,
  SINGLE_ELEVATED_CENTS,
  COUPLE_STANDARD_CENTS,
  COUPLE_ELEVATED_CENTS,
  CHILD_ADDITION_CENTS,
  CHILD_INCOME_LIMIT_CENTS,
  MIN_REGO_ANNUAL_NET_CENTS,
  MAX_ANNUAL_NET_CENTS,
  VALID_BOOL_FLAGS,
  DEFAULT_STATE,
  SCENARIO_PRESETS,
  fmtEur,
  fmtEurCents,
  formatCentsForInput,
  parseEurCentsStrict,
  parseUiEurCents,
  parseIntStrict,
  normalizeStateRuntime,
  encodeScenarioHash,
  parseScenarioHash,
  parseScenarioHashStatus,
  computeAtRezeptgebuehr,
  evaluateRuntimeWithDrafts
});

if (isNodeCjs) {
  module.exports = api;
}
return api;
})();

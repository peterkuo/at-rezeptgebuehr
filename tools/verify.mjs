import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { offlineHTML } from './offline.mjs';
import { validateDirectoryNames } from './directory-names.mjs';
import { loadProfile } from './test-profile.mjs';

const require = createRequire(import.meta.url);
const CK = require('../calc-kit.js');
const DESCRIPTOR = require('../calc-descriptor.js');
const { messages, detectLanguage, matchLanguage } = require('../locales.js');
const {
  LAW_META,
  getViennaTodayIso,
  isLawReviewDue,
  DEFAULT_STATE,
  fmtEurCents,
  formatCentsForInput,
  parseEurCentsStrict,
  parseUiEurCents,
  parseIntStrict,
  encodeScenarioHash,
  parseScenarioHash,
  parseScenarioHashStatus,
  evaluateRuntimeWithDrafts,
  computeAtRezeptgebuehr
} = require('../app.js');

const read = file => readFileSync(file, 'utf8').replaceAll('\r\n', '\n');

test('R219 test scope is versioned, linked and confirmed', () => {
  const plan = loadProfile(process.cwd());
  assert.ok(!plan.reasons.includes('missing'), 'Restore tools/test-profile.json');
  assert.match(read('docs/HANDOFF.md'), /\]\(\.\.\/tools\/test-profile\.json\)/);
});

test('HTML invariants, zero inline style attrs, static traceRuleVal = —, and offline SHA-256 CSP bundle', () => {
  const page = read('index.html');
  assert.match(page, /<html\b[^>]*\blang="de-AT"[^>]*\bdata-region="AT"/);
  assert.match(page, /<code id="traceRuleVal"[^>]*>—<\/code>/);
  assert.doesNotMatch(page, /\sstyle="/i, 'index.html must have zero inline style="..." attributes for strict CSP');
  assert.match(page, /id="update"[^>]*hidden[^>]*>[^<]*<\/button>\s*<p data-text="browserUpdates"/);
  assert.match(read('style.css'), /#update\[hidden\]\s*\{\s*display:\s*none/);
  assert.match(page, /id="offline"[\s\S]*?<\/a>\s*<p data-text="downloadHelp"/);

  const builtOffline = offlineHTML();
  assert.equal(read('offline.html'), builtOffline, 'offline.html must match tools/offline.mjs output');
  assert.doesNotMatch(builtOffline, /data-text="(?:updates|browserUpdates|downloadHelp)"/);
  assert.match(builtOffline, /http-equiv="Content-Security-Policy"/);
  assert.match(builtOffline, /script-src 'sha256-/);
  assert.match(builtOffline, /style-src 'sha256-/);
  assert.doesNotMatch(builtOffline, /unsafe-inline/i);
  assert.doesNotMatch(builtOffline, /script-src 'self'/i);
});

test('Bilingual de + en dictionary completeness and safe fallback', () => {
  assert.deepEqual(Object.keys(messages).sort(), ['de', 'en']);
  const deKeys = Object.keys(messages.de).sort();
  const enKeys = Object.keys(messages.en).sort();
  assert.deepEqual(enKeys, deKeys);
  for (const [lang, dict] of Object.entries(messages)) {
    assert.equal(detectLanguage([lang]), lang);
    for (const field of deKeys) assert.ok(dict[field]?.trim(), `${lang}.${field}`);
    for (const [, field] of read('index.html').matchAll(/data-text="([^"]+)"/g)) {
      assert.ok(dict[field], `Missing ${lang}.${field} referenced in index.html`);
    }
    for (const [, field] of read('index.html').matchAll(/data-aria-label="([^"]+)"/g)) {
      assert.ok(dict[field], `Missing ${lang}.${field} aria-label referenced in index.html`);
    }
  }
  assert.equal(matchLanguage('de-AT'), 'de');
  assert.equal(matchLanguage('en-GB'), 'en');
  assert.equal(detectLanguage(['fr-FR']), 'de');
});

test('All 32 independent-hand-calculation Oracles match BOTH computeAtRezeptgebuehr AND native descriptor engine', () => {
  const oracleDoc = JSON.parse(read('tools/oracles/index.json'));
  const nativeEngine = CK.createCalculatorEngine(DESCRIPTOR);
  assert.ok(oracleDoc.cases.length >= 30, 'Must have 30+ independent Oracles');
  for (const c of oracleDoc.cases) {
    assert.equal(c.origin, 'independent-hand-calculation', c.id);
    const res = computeAtRezeptgebuehr(c.input, { evaluationDate: c.evaluationDate });
    assert.equal(res.ok, true, `${c.id} computeAtRezeptgebuehr failed: ${res.reason}`);
    assert.equal(res.ruleSetId, c.ruleVersion, `${c.id}.ruleSetId`);

    const nat = nativeEngine.evaluate(c.input, { evaluationDate: c.evaluationDate });
    assert.equal(nat.actionsAllowed, true, `${c.id} native engine failed: ${nat.reason}`);
    for (const [k, exp] of Object.entries(c.expected)) {
      const actual = res[k];
      const natVal = nat.snapshot.outputs[k];
      if (typeof exp === 'boolean') {
        assert.equal(actual, exp, `${c.id}.${k}`);
        assert.equal(natVal, exp, `${c.id}.native.${k}`);
      } else {
        assert.equal(String(actual), String(exp), `${c.id}.${k}`);
        assert.equal(String(natVal), String(exp), `${c.id}.native.${k}`);
      }
    }
  }
});

test('Dual-layer cross-field contradiction rejection in BOTH calc.js AND native descriptor engine', () => {
  const nativeEngine = CK.createCalculatorEngine(DESCRIPTOR);
  const baseDefaults = Object.fromEntries(DESCRIPTOR.inputs.map(i => [i.id, i.default]));

  const r = computeAtRezeptgebuehr({ hasPartner: '0', partnerMonthlyNetEur: '500.00' }, { evaluationDate: '2026-06-15' });
  assert.equal(r.ok, false);
  assert.equal(r.actionsAllowed, false);
  assert.equal(r.errorField, 'partnerMonthlyNetEur');

  const nat = nativeEngine.evaluate({ ...baseDefaults, hasPartner: '0', partnerMonthlyNetEur: '500.00' }, { evaluationDate: '2026-06-15' });
  assert.equal(nat.actionsAllowed, false);

  // Out-of-window 2027-01-01 retracts immediately
  const oow = computeAtRezeptgebuehr({}, { evaluationDate: '2027-01-01' });
  assert.equal(oow.ok, false);
  assert.equal(oow.actionsAllowed, false);

  // Conflicting Eur + Cents rejected
  assert.equal(computeAtRezeptgebuehr({ annualNetIncomeEur: '30000.00', annualNetIncomeCents: 3000000 }, { evaluationDate: '2026-06-15' }).ok, false);

  // Unknown key, Symbol key, non-enumerable key rejected
  assert.equal(computeAtRezeptgebuehr({ unknownField: 1 }, { evaluationDate: '2026-06-15' }).ok, false);
  assert.equal(computeAtRezeptgebuehr({ [Symbol('x')]: 1 }, { evaluationDate: '2026-06-15' }).ok, false);
  const nonEnum = {};
  Object.defineProperty(nonEnum, 'qualifyingChildren', { value: 1, enumerable: false });
  assert.equal(computeAtRezeptgebuehr(nonEnum, { evaluationDate: '2026-06-15' }).ok, false);
});

test('Scenario hash round-trip, invalid hash rejection, formatters & directory names', () => {
  const hash = encodeScenarioHash(DEFAULT_STATE);
  const parsed = parseScenarioHash(hash);
  assert.deepEqual(parsed, DEFAULT_STATE);
  assert.equal(parseScenarioHashStatus('#bad=1').status, 'invalid');
  assert.equal(parseScenarioHashStatus('#pt=0&pm=100.00').status, 'invalid');

  assert.equal(fmtEurCents(31401, 'de'), '314,01 €');
  assert.equal(fmtEurCents(31401, 'en'), '€314.01');
  assert.equal(formatCentsForInput(31401), '314.01');
  assert.equal(parseEurCentsStrict('15700.68').cents, 1570068);
  assert.equal(parseEurCentsStrict('15,700.68').ok, false);
  // P1-05: Austrian German comma decimal UI normalization while rejecting ambiguous thousands separators
  assert.equal(parseUiEurCents('45678,12').cents, 4567812);
  assert.equal(parseUiEurCents('12,5').cents, 1250);
  assert.equal(parseUiEurCents('30,000').ok, false);
  assert.equal(parseUiEurCents('30,000.00').ok, false);
  assert.equal(parseUiEurCents('1.234,56').ok, false);
  assert.equal(parseIntStrict('15', 0, 15).value, 15);
  assert.equal(parseIntStrict('16', 0, 15).ok, false);

  assert.equal(typeof getViennaTodayIso(new Date('2026-06-15T12:00:00Z')), 'string');
  assert.equal(isLawReviewDue(new Date('2026-06-15T12:00:00Z')), false);
  assert.equal(isLawReviewDue(new Date('2027-01-01T12:00:00Z')), true);

  assert.equal(evaluateRuntimeWithDrafts(DEFAULT_STATE, { qualifyingChildren: 'abc' }, { evaluationDate: '2026-06-15' }).ok, false);
  validateDirectoryNames(JSON.parse(read('tools/directory-names.json')));
});

test('R1 P1-01..P1-04 & P2-01..P2-02 storage lifecycle, multi-tab conflict, rollback, transient getItem throw, and 2027 rollover', async () => {
  const vm = await import('node:vm');
  const bootCode = [
    read('locales.js'),
    read('calc-kit.js'),
    read('calc-descriptor.js'),
    read('calc.js'),
    read('app.js')
  ].join('\n;\n');

  function makeStorage(initial = {}) {
    const map = new Map(Object.entries(initial));
    let failGet = null;
    let failSet = null;
    let failRemove = null;
    return {
      map,
      setFailGet(fn) { failGet = fn; },
      setFailSet(fn) { failSet = fn; },
      setFailRemove(fn) { failRemove = fn; },
      getItem(k) { if (failGet && failGet(k)) throw new Error('get-fail'); return map.has(k) ? map.get(k) : null; },
      setItem(k, v) { if (failSet && failSet(k, v)) throw new Error('QuotaExceededError'); map.set(k, String(v)); },
      removeItem(k) { if (failRemove && failRemove(k)) throw new Error('remove-fail'); map.delete(k); }
    };
  }

  function bootTab(storage, nowMsRef) {
    const nodes = new Map();
    const winListeners = new Map();
    const docListeners = new Map();
    const makeEl = (id) => {
      const listeners = new Map();
      const attrs = new Map();
      const classes = new Set();
      return {
        id,
        value: '',
        textContent: '',
        hidden: false,
        disabled: false,
        dataset: {},
        style: {},
        classList: {
          add(c) { classes.add(c); },
          remove(c) { classes.delete(c); },
          toggle(c, f) { f ? classes.add(c) : classes.delete(c); }
        },
        setAttribute(k, v) { attrs.set(k, String(v)); },
        getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
        addEventListener(ev, fn) { if (!listeners.has(ev)) listeners.set(ev, []); listeners.get(ev).push(fn); },
        click() { for (const fn of (listeners.get('click') || [])) fn({ target: this }); },
        trigger(ev, e = {}) { for (const fn of (listeners.get(ev) || [])) fn({ target: this, ...e }); }
      };
    };
    const allIds = [
      'heroTotalOut', 'heroSubOut', 'barCapVal', 'barCreditedVal', 'barRemainVal', 'barExcessVal',
      'barCapFill', 'barCreditedFill', 'barRemainFill', 'barExcessFill',
      'creditedOut', 'creditedSub', 'remainOut', 'remainSub', 'richtsatzOut', 'richtsatzSub',
      'ecardOut', 'ecardSub', 'rowAnnualNetOut', 'rowRxStdOut', 'rowRxSubOut', 'rowHouseholdOut',
      'rowRichtsatzOut', 'traceRuleVal', 'statusPill', 'validationMsg', 'policyNotice',
      'lawReview', 'storageBanner', 'storageBannerText', 'recoverStorageBtn', 'errorBanner', 'errorReset',
      'isAutomaticallyExemptIn', 'hasPartnerIn', 'hasElevatedMedNeedIn', 'qualifyingChildrenIn',
      'annualNetIncomeIn', 'standardRxCountIn', 'subFeeRxTotalIn', 'priorYearCreditIn',
      'insuredMonthlyNetIn', 'partnerMonthlyNetIn', 'otherHouseholdMonthlyNetIn',
      'presetSingleBtn', 'presetFloorBtn', 'presetElevatedBtn', 'presetCoupleBtn',
      'resetBtn', 'undoBtn', 'undoStepBtn', 'redoStepBtn', 'langToggleBtn',
      'copySummaryBtn', 'exportCsvBtn', 'printBtn', 'shareBtn', 'share', 'shareIncludeScenarioBtn',
      'help', 'helpDialog', 'closeHelpBtn', 'saveLocalBtn', 'clearSavedBtn', 'toast', 'toastText'
    ];
    for (const id of allIds) nodes.set(id, makeEl(id));

    const RealDate = Date;
    class FakeDate extends RealDate {
      constructor(...a) { super(...(a.length ? a : [nowMsRef.ms])); }
      static now() { return nowMsRef.ms; }
    }

    const ctx = {
      console,
      Date: FakeDate,
      Intl,
      URLSearchParams,
      Set,
      Map,
      BigInt,
      crypto: globalThis.crypto,
      setTimeout: () => 1,
      clearTimeout: () => {},
      navigator: { languages: ['de-AT'], language: 'de-AT' },
      location: { origin: 'https://example.test', pathname: '/at-rezeptgebuehr/', search: '', hash: '' },
      history: { state: null, replaceState() {} },
      localStorage: storage,
      document: {
        documentElement: { lang: 'de-AT' },
        visibilityState: 'visible',
        getElementById: id => nodes.get(id) || null,
        querySelector: () => null,
        querySelectorAll: () => [],
        addEventListener(ev, fn) { if (!docListeners.has(ev)) docListeners.set(ev, []); docListeners.get(ev).push(fn); }
      },
      window: {
        print() {},
        addEventListener(ev, fn) { if (!winListeners.has(ev)) winListeners.set(ev, []); winListeners.get(ev).push(fn); }
      }
    };
    vm.runInNewContext(bootCode, ctx);
    return {
      el: id => nodes.get(id),
      fireWin: (ev, payload = {}) => { for (const fn of (winListeners.get(ev) || [])) fn(payload); }
    };
  }

  // P1-01: Same-generation concurrent modification in Tab A blocks Tab B from silently overwriting
  {
    const st = makeStorage();
    const now = { ms: Date.parse('2026-06-15T12:00:00Z') };
    const tabA = bootTab(st, now);
    tabA.el('saveLocalBtn').click();
    assert.equal(st.map.get('at-rezeptgebuehr.storageOptIn'), '1');

    const tabB = bootTab(st, now);
    tabA.el('annualNetIncomeIn').value = '50000.00';
    tabA.el('annualNetIncomeIn').trigger('input');
    assert.match(st.map.get('at-rezeptgebuehr.state.v2'), /"5000000"/);

    tabB.el('subFeeRxTotalIn').value = '99,00';
    tabB.el('subFeeRxTotalIn').trigger('input');
    // Tab B must NOT overwrite Tab A's €50,000.00 and must enter conflict state
    assert.match(st.map.get('at-rezeptgebuehr.state.v2'), /"5000000"/);
    assert.equal(tabB.el('storageBanner').hidden, false);
  }

  // R2 P1-01: Tab B hits QuotaExceededError (pausing auto-save), Tab A updates €50k, Tab B re-enables saveLocalBtn -> must NOT overwrite Tab A
  {
    const st = makeStorage();
    const now = { ms: Date.parse('2026-06-15T12:00:00Z') };
    const tabA = bootTab(st, now);
    tabA.el('saveLocalBtn').click();
    const tabB = bootTab(st, now);

    // Tab B hits QuotaExceededError while editing -> auto-save pauses, optInGen stays intact
    st.setFailSet(k => k === 'at-rezeptgebuehr.state.v2');
    tabB.el('subFeeRxTotalIn').value = '55.00';
    tabB.el('subFeeRxTotalIn').trigger('input');
    st.setFailSet(null);

    // Tab A updates annualNetIncome to €50,000
    tabA.el('annualNetIncomeIn').value = '50000.00';
    tabA.el('annualNetIncomeIn').trigger('input');
    assert.match(st.map.get('at-rezeptgebuehr.state.v2'), /"5000000"/);

    // Tab B clicks saveLocalBtn to re-enable (without even receiving storage event) -> must detect lastKnownV2Raw mismatch & enter conflict
    tabB.el('saveLocalBtn').click();
    assert.match(st.map.get('at-rezeptgebuehr.state.v2'), /"5000000"/, 'Tab B re-enable must NOT overwrite Tab A');
    assert.equal(tabB.el('storageBanner').hidden, false);

    // Also verify storage event revokes ownership while Tab B is quota-paused
    const st2 = makeStorage();
    const tabA2 = bootTab(st2, now);
    tabA2.el('saveLocalBtn').click();
    const tabB2 = bootTab(st2, now);
    st2.setFailSet(k => k === 'at-rezeptgebuehr.state.v2');
    tabB2.el('subFeeRxTotalIn').value = '44.00';
    tabB2.el('subFeeRxTotalIn').trigger('input');
    st2.setFailSet(null);
    tabA2.el('annualNetIncomeIn').value = '50000.00';
    tabA2.el('annualNetIncomeIn').trigger('input');
    tabB2.fireWin('storage', { key: 'at-rezeptgebuehr.state.v2' });
    assert.equal(tabB2.el('storageBanner').hidden, false);
  }

  // P1-02: QuotaExceededError on stage 4 + transient removeItem failure retains optInGen so Clear Saved succeeds on retry
  {
    const st = makeStorage();
    const now = { ms: Date.parse('2026-06-15T12:00:00Z') };
    const tab = bootTab(st, now);
    st.setFailSet(k => k === 'at-rezeptgebuehr.language');
    st.setFailRemove(k => k === 'at-rezeptgebuehr.state.v2');
    tab.el('saveLocalBtn').click();
    assert.equal(st.map.has('at-rezeptgebuehr.state.v2'), true, 'leftover v2 exists after transient removeItem failure');
    // Recover storage and retry Clear Saved -> must succeed and clean all keys
    st.setFailSet(null);
    st.setFailRemove(null);
    tab.el('clearSavedBtn').click();
    assert.equal(st.map.size, 0, 'retry Clear Saved must clean all leftover keys');
  }

  // P1-03: Transient getItem(OPTIN_GEN_KEY) throw on Clear Saved & corrupt recovery retains ownership & error state
  {
    const st = makeStorage();
    const now = { ms: Date.parse('2026-06-15T12:00:00Z') };
    const tab = bootTab(st, now);
    tab.el('saveLocalBtn').click();
    st.setFailGet(k => k === 'at-rezeptgebuehr.storageOptInGen');
    tab.el('clearSavedBtn').click();
    assert.equal(st.map.has('at-rezeptgebuehr.state.v2'), true);
    st.setFailGet(null);
    tab.el('clearSavedBtn').click();
    assert.equal(st.map.size, 0, 'retry Clear Saved after transient getItem failure must succeed');

    // Corrupt recovery with transient getItem failure must keep error banner & retracted UI, then recover on retry
    const stC = makeStorage({
      'at-rezeptgebuehr.storageOptIn': '1',
      'at-rezeptgebuehr.storageOptInGen': 'gen-corrupt-1',
      'at-rezeptgebuehr.state.v2': '{bad-json'
    });
    const tabC = bootTab(stC, now);
    assert.equal(tabC.el('heroTotalOut').textContent, '—');
    stC.setFailGet(k => k === 'at-rezeptgebuehr.storageOptInGen');
    tabC.el('recoverStorageBtn').click();
    assert.equal(tabC.el('storageBanner').hidden, false);
    assert.equal(tabC.el('heroTotalOut').textContent, '—');
    stC.setFailGet(null);
    // P2-02: Clear Saved from corrupt state must also re-render valid UI
    tabC.el('clearSavedBtn').click();
    assert.equal(stC.map.size, 0);
    assert.notEqual(tabC.el('heroTotalOut').textContent, '—');
  }

  // P1-04 & P2-01: 2027-01-01 Vienna rollover blocks initial Save Local with out-of-window error (not invalid-number), allows opt-out & Clear Saved, and retracts on beforeprint
  {
    const st = makeStorage();
    const now = { ms: Date.parse('2026-12-31T22:59:59Z') }; // 23:59:59 Vienna
    const tab = bootTab(st, now);
    assert.notEqual(tab.el('heroTotalOut').textContent, '—');
    now.ms = Date.parse('2026-12-31T23:00:01Z'); // 2027-01-01 00:00:01 Vienna
    tab.el('saveLocalBtn').click();
    assert.equal(st.map.size, 0, 'Must write 0 keys on 2027-01-01 Vienna rollover');
    assert.equal(tab.el('heroTotalOut').textContent, '—');
    assert.match(tab.el('validationMsg').textContent, /2026/);

    // beforeprint also retracts stale open tab
    const st2 = makeStorage();
    const now2 = { ms: Date.parse('2026-12-31T22:59:59Z') };
    const tab2 = bootTab(st2, now2);
    tab2.el('saveLocalBtn').click();
    assert.equal(st2.map.size, 4);
    now2.ms = Date.parse('2026-12-31T23:00:01Z');
    tab2.fireWin('beforeprint');
    assert.equal(tab2.el('heroTotalOut').textContent, '—');
    // Opt-out remains allowed after rollover
    tab2.el('saveLocalBtn').click();
    assert.equal(st2.map.size, 0);
  }
});

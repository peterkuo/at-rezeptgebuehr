'use strict';

(() => {
const isNodeCjs = typeof module !== 'undefined' && typeof require === 'function';
const calcMod = isNodeCjs
  ? require('./calc.js')
  : (typeof AtRezeptgebuehrCalc !== 'undefined' ? AtRezeptgebuehrCalc : null);
const CK = isNodeCjs
  ? require('./calc-kit.js')
  : (typeof CalculatorKit !== 'undefined' ? CalculatorKit : null);

if (!calcMod || !CK) {
  throw new Error('AtRezeptgebuehrCalc (calc.js) and CalculatorKit (calc-kit.js) must be loaded before app.js');
}

const {
  LAW_META,
  getViennaTodayIso,
  isLawReviewDue,
  VALID_BOOL_FLAGS,
  DEFAULT_STATE,
  SCENARIO_PRESETS,
  fmtEurCents,
  formatCentsForInput,
  parseEurCentsStrict,
  parseUiEurCents,
  parseIntStrict,
  encodeScenarioHash,
  parseScenarioHashStatus,
  computeAtRezeptgebuehr,
  evaluateRuntimeWithDrafts
} = calcMod;

if (typeof document !== 'undefined') {
  const el = id => document.getElementById(id);

  const OPTIN_KEY = 'at-rezeptgebuehr.storageOptIn';
  const OPTIN_GEN_KEY = 'at-rezeptgebuehr.storageOptInGen';
  const STORAGE_V2_KEY = 'at-rezeptgebuehr.state.v2';
  const STORAGE_V1_KEY = 'at-rezeptgebuehr.state.v1';
  const STORAGE_MIRROR_KEY = 'at-rezeptgebuehr.state.v2.mirror';
  const LANG_KEY = 'at-rezeptgebuehr.language';

  const DERIVED_OUTPUT_IDS = Object.freeze([
    'heroTotalOut', 'heroSubOut',
    'barCapVal', 'barCreditedVal', 'barRemainVal', 'barExcessVal',
    'creditedOut', 'creditedSub',
    'remainOut', 'remainSub',
    'richtsatzOut', 'richtsatzSub',
    'ecardOut', 'ecardSub',
    'rowAnnualNetOut', 'rowRxStdOut', 'rowRxSubOut', 'rowHouseholdOut', 'rowRichtsatzOut',
    'traceRuleVal'
  ]);

  const stateSchema = CK.createStrictStateSchema({
    isAutomaticallyExempt: { type: 'enum', options: [...VALID_BOOL_FLAGS], default: DEFAULT_STATE.isAutomaticallyExempt },
    hasPartner: { type: 'enum', options: [...VALID_BOOL_FLAGS], default: DEFAULT_STATE.hasPartner },
    hasElevatedMedNeed: { type: 'enum', options: [...VALID_BOOL_FLAGS], default: DEFAULT_STATE.hasElevatedMedNeed },
    qualifyingChildren: { type: 'int', min: 0, max: 15, default: DEFAULT_STATE.qualifyingChildren },
    insuredMonthlyNetCents: { type: 'int', min: 0, max: 10000000, default: DEFAULT_STATE.insuredMonthlyNetCents, v2String: true },
    partnerMonthlyNetCents: { type: 'int', min: 0, max: 10000000, default: DEFAULT_STATE.partnerMonthlyNetCents, v2String: true },
    otherHouseholdMonthlyNetCents: { type: 'int', min: 0, max: 10000000, default: DEFAULT_STATE.otherHouseholdMonthlyNetCents, v2String: true },
    annualNetIncomeCents: { type: 'int', min: 0, max: 200000000, default: DEFAULT_STATE.annualNetIncomeCents, v2String: true },
    standardRxCount: { type: 'int', min: 0, max: 500, default: DEFAULT_STATE.standardRxCount },
    subFeeRxTotalCents: { type: 'int', min: 0, max: 1000000, default: DEFAULT_STATE.subFeeRxTotalCents, v2String: true },
    priorYearCreditCents: { type: 'int', min: 0, max: 1000000, default: DEFAULT_STATE.priorYearCreditCents, v2String: true }
  });

  let currentLang = typeof detectLanguage === 'function'
    ? detectLanguage(typeof navigator !== 'undefined' ? (navigator.languages || [navigator.language]) : ['de'])
    : 'de';
  let storageOptIn = false;
  let optInGen = null;
  let lastKnownV2Raw = null;
  let storageCorruptError = false;
  let corruptSeenGen = null;
  let storageBannerMode = 'none'; // 'none' | 'corrupt' | 'conflict'
  let shareIncludeScenario = false;
  let state = { ...DEFAULT_STATE };
  let drafts = {};
  let editingDomId = null;
  let activeHashError = null;
  let lastValidResult = null;
  let toastUndoSnapshot = null;
  let toastTimer = null;

  function t(key) {
    const dict = (typeof messages !== 'undefined' && (messages[currentLang] || messages.de)) || {};
    return dict[key] ?? key;
  }

  function applyLocaleTexts() {
    document.documentElement.lang = currentLang === 'de' ? 'de-AT' : 'en';
    for (const node of document.querySelectorAll('[data-text]')) {
      const k = node.getAttribute('data-text');
      if (k) node.textContent = t(k);
    }
    for (const node of document.querySelectorAll('[data-aria-label]')) {
      const k = node.getAttribute('data-aria-label');
      if (k) node.setAttribute('aria-label', t(k));
    }
    if (storageBannerMode !== 'none') updateStorageBanner(storageBannerMode);
  }

  // Guardrail #3: safeGetStorageItem(key) returning { ok, value }
  function safeGetStorageItem(key) {
    try {
      return { ok: true, value: localStorage.getItem(key) };
    } catch {
      return { ok: false, value: null };
    }
  }

  function newGenToken() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      const b = new Uint8Array(16);
      crypto.getRandomValues(b);
      b[6] = (b[6] & 0x0f) | 0x40;
      b[8] = (b[8] & 0x3f) | 0x80;
      const hex = [...b].map(x => x.toString(16).padStart(2, '0')).join('');
      return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
    }
    return '00000000-0000-4000-8000-000000000000';
  }

  function updateStorageBanner(mode) {
    storageBannerMode = mode;
    const banner = el('storageBanner');
    const txt = el('storageBannerText');
    const btn = el('recoverStorageBtn');
    if (!banner) return;
    if (mode === 'none') {
      banner.hidden = true;
      return;
    }
    if (mode === 'corrupt') {
      if (txt) txt.textContent = t('storageRecoveryMsg');
      if (btn) btn.textContent = t('storageRecoverBtn');
      banner.hidden = false;
    } else if (mode === 'conflict') {
      if (txt) txt.textContent = t('storageConflictMsg');
      if (btn) btn.textContent = t('storageDismissBtn');
      banner.hidden = false;
    }
  }

  // Guardrail #4 & P1-02: Delete data keys FIRST, then opt-in & generation keys LAST; NEVER deletes .state.v2.lock
  function clearAllAppStorage() {
    let ok = true;
    for (const k of [STORAGE_V2_KEY, STORAGE_V1_KEY, STORAGE_MIRROR_KEY, LANG_KEY, OPTIN_KEY, OPTIN_GEN_KEY]) {
      try {
        localStorage.removeItem(k);
      } catch {
        ok = false;
      }
    }
    return ok;
  }

  function createGatedAdapter(ctrlGen) {
    return {
      writeV2(v2Obj) {
        if (!ctrlGen) return { ok: false, reason: 'no-gen' };
        const liveOptRes = safeGetStorageItem(OPTIN_KEY);
        const liveGenRes = safeGetStorageItem(OPTIN_GEN_KEY);
        const liveV2Res = safeGetStorageItem(STORAGE_V2_KEY);
        if (!liveOptRes.ok || !liveGenRes.ok || !liveV2Res.ok) {
          return { ok: false, reason: 'storage-read-error' };
        }
        if (liveOptRes.value !== '1' || liveGenRes.value !== ctrlGen) {
          return { ok: false, reason: 'stale-gen' };
        }
        // P1-01: Detect same-generation concurrent modification by another tab before writing
        if (lastKnownV2Raw !== null && liveV2Res.value !== null && liveV2Res.value !== lastKnownV2Raw) {
          return { ok: false, reason: 'stale-gen' };
        }
        const serialized = JSON.stringify(v2Obj);
        try {
          localStorage.setItem(STORAGE_V2_KEY, serialized);
          lastKnownV2Raw = serialized;
          return { ok: true, reason: null };
        } catch (err) {
          return { ok: false, reason: 'quota-error', err };
        }
      }
    };
  }

  let historyStack = null;

  function syncUndoButtons() {
    if (!historyStack) return;
    if (el('undoStepBtn')) el('undoStepBtn').disabled = !historyStack.canUndo();
    if (el('redoStepBtn')) el('redoStepBtn').disabled = !historyStack.canRedo();
  }

  function clearAllHistory(cleanState = state) {
    toastUndoSnapshot = null;
    if (el('undoBtn')) el('undoBtn').hidden = true;
    if (historyStack) historyStack.clear({ state: { ...cleanState }, drafts: {} });
    syncUndoButtons();
  }

  function handleCrossTabRevoke() {
    storageOptIn = false;
    optInGen = null;
    lastKnownV2Raw = null;
    if (el('saveLocalBtn')) el('saveLocalBtn').setAttribute('aria-pressed', 'false');
    clearAllHistory(state);
    updateStorageBanner('conflict');
  }

  // Guardrail #6: Subsequent save QuotaExceededError keeps optInGen intact, pauses storageOptIn, shows toastSaveFailed
  function saveStateIfOptIn() {
    if (!storageOptIn || !optInGen || !lastValidResult || !lastValidResult.ok || activeHashError || storageCorruptError || Object.keys(drafts).length > 0) return true;
    const adapter = createGatedAdapter(optInGen);
    const res = adapter.writeV2(stateSchema.runtimeToV2(state));
    if (!res.ok && res.reason === 'stale-gen') {
      handleCrossTabRevoke();
      return false;
    }
    if (!res.ok) {
      storageOptIn = false;
      if (el('saveLocalBtn')) el('saveLocalBtn').setAttribute('aria-pressed', 'false');
      showToast(t('toastSaveFailed'));
      return false;
    }
    return true;
  }

  function loadInitialStorageAndHash() {
    const optRes = safeGetStorageItem(OPTIN_KEY);
    if (!optRes.ok) {
      storageCorruptError = true;
      corruptSeenGen = null;
      updateStorageBanner('corrupt');
    } else if (optRes.value === '1') {
      // Guardrail #7: Capture corruptSeenGen BEFORE JSON.parse() on boot
      const genRes = safeGetStorageItem(OPTIN_GEN_KEY);
      const bootGen = genRes.ok ? genRes.value : null;
      storageOptIn = true;
      optInGen = bootGen || newGenToken();

      const langRes = safeGetStorageItem(LANG_KEY);
      if (langRes.ok && (langRes.value === 'de' || langRes.value === 'en')) {
        currentLang = langRes.value;
      }

      const rawRes = safeGetStorageItem(STORAGE_V2_KEY);
      if (!rawRes.ok) {
        storageCorruptError = true;
        corruptSeenGen = bootGen;
        updateStorageBanner('corrupt');
      } else if (rawRes.value !== null) {
        try {
          const parsed = JSON.parse(rawRes.value);
          if (stateSchema.isValidV2(parsed)) {
            const candidate = { ...stateSchema.v2ToRuntime(parsed) };
            if (computeAtRezeptgebuehr(candidate, { evaluationDate: '2026-06-15' }).ok) {
              state = candidate;
              lastKnownV2Raw = rawRes.value;
            } else {
              storageCorruptError = true;
              corruptSeenGen = bootGen;
              updateStorageBanner('corrupt');
            }
          } else {
            storageCorruptError = true;
            corruptSeenGen = bootGen;
            updateStorageBanner('corrupt');
          }
        } catch {
          storageCorruptError = true;
          corruptSeenGen = bootGen;
          updateStorageBanner('corrupt');
        }
      }
    }

    const initHash = parseScenarioHashStatus(location.hash);
    if (initHash.status === 'invalid') {
      activeHashError = initHash.reason || 'invalid-hash';
    } else if (initHash.status === 'valid' && initHash.state) {
      state = { ...initHash.state };
    }
  }

  loadInitialStorageAndHash();

  historyStack = CK.createHistoryStack({
    limit: 50,
    initial: { state: { ...state }, drafts: {} }
  });

  function showToast(msg, { withUndo = false } = {}) {
    const toast = el('toast');
    const txt = el('toastText');
    const uBtn = el('undoBtn');
    if (!toast || !txt) return;
    txt.textContent = String(msg ?? '');
    if (uBtn) uBtn.hidden = !withUndo;
    if (typeof toast.showPopover === 'function') {
      try { if (!toast.matches(':popover-open')) toast.showPopover(); } catch {}
    }
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.classList.remove('show');
      if (typeof toast.hidePopover === 'function') {
        try { if (toast.matches(':popover-open')) toast.hidePopover(); } catch {}
      }
    }, 3000);
  }

  function clearHashErrorOnUserAction() {
    if (activeHashError) {
      activeHashError = null;
      if (typeof history !== 'undefined' && typeof history.replaceState === 'function' && location.hash) {
        try { history.replaceState(history.state, '', location.pathname + location.search); } catch {}
      }
    }
  }

  const PRESET_BTN_MAP = [
    ['singleStandardRego', 'presetSingleBtn'],
    ['regoFloorSubFee', 'presetFloorBtn'],
    ['singleElevatedEligible', 'presetElevatedBtn'],
    ['coupleTwoKidsEligible', 'presetCoupleBtn']
  ];

  function statesMatch(a, b) {
    for (const k of Object.keys(DEFAULT_STATE)) {
      if (a[k] !== b[k]) return false;
    }
    return true;
  }

  function syncControlsFromState() {
    const setSel = (id, v) => { if (el(id)) el(id).value = String(v); };
    setSel('isAutomaticallyExemptIn', state.isAutomaticallyExempt);
    setSel('hasPartnerIn', state.hasPartner);
    setSel('hasElevatedMedNeedIn', state.hasElevatedMedNeed);

    const syncMoney = (domId, draftKey, valCents) => {
      const inp = el(domId);
      if (!inp) return;
      if (editingDomId !== domId && !Object.prototype.hasOwnProperty.call(drafts, draftKey)) {
        inp.value = formatCentsForInput(valCents);
      }
      inp.classList.toggle('is-invalid', Object.prototype.hasOwnProperty.call(drafts, draftKey));
    };
    const syncInt = (domId, draftKey, valInt) => {
      const inp = el(domId);
      if (!inp) return;
      if (editingDomId !== domId && !Object.prototype.hasOwnProperty.call(drafts, draftKey)) {
        inp.value = String(valInt);
      }
      inp.classList.toggle('is-invalid', Object.prototype.hasOwnProperty.call(drafts, draftKey));
    };

    syncInt('qualifyingChildrenIn', 'qualifyingChildren', state.qualifyingChildren);
    syncMoney('annualNetIncomeIn', 'annualNetIncomeEur', state.annualNetIncomeCents);
    syncInt('standardRxCountIn', 'standardRxCount', state.standardRxCount);
    syncMoney('subFeeRxTotalIn', 'subFeeRxTotalEur', state.subFeeRxTotalCents);
    syncMoney('priorYearCreditIn', 'priorYearCreditEur', state.priorYearCreditCents);
    syncMoney('insuredMonthlyNetIn', 'insuredMonthlyNetEur', state.insuredMonthlyNetCents);
    syncMoney('partnerMonthlyNetIn', 'partnerMonthlyNetEur', state.partnerMonthlyNetCents);
    syncMoney('otherHouseholdMonthlyNetIn', 'otherHouseholdMonthlyNetEur', state.otherHouseholdMonthlyNetCents);

    if (el('partnerMonthlyNetIn')) {
      el('partnerMonthlyNetIn').disabled = state.hasPartner !== '1' && state.partnerMonthlyNetCents === 0 && !Object.prototype.hasOwnProperty.call(drafts, 'partnerMonthlyNetEur');
    }

    if (el('saveLocalBtn')) el('saveLocalBtn').setAttribute('aria-pressed', storageOptIn ? 'true' : 'false');
    if (el('shareIncludeScenarioBtn')) el('shareIncludeScenarioBtn').setAttribute('aria-pressed', shareIncludeScenario ? 'true' : 'false');

    const hasDraft = Object.keys(drafts).length > 0;
    for (const [presetKey, btnId] of PRESET_BTN_MAP) {
      el(btnId)?.classList.toggle('is-active', !activeHashError && !hasDraft && statesMatch(state, SCENARIO_PRESETS[presetKey]));
    }
  }

  function setRetracted(message) {
    lastValidResult = null;
    for (const id of DERIVED_OUTPUT_IDS) {
      const node = el(id);
      if (node) node.textContent = '—';
    }
    const pill = el('statusPill');
    if (pill) {
      pill.textContent = t('statusInvalid');
      pill.dataset.status = 'error';
    }
    for (const id of ['barCapFill', 'barCreditedFill', 'barRemainFill', 'barExcessFill']) {
      const bar = el(id);
      if (bar) bar.style.width = '0%';
    }
    const msgEl = el('validationMsg');
    if (msgEl) {
      msgEl.textContent = message;
      msgEl.hidden = false;
    }
    if (el('policyNotice')) el('policyNotice').hidden = true;
    for (const id of ['copySummaryBtn', 'exportCsvBtn', 'printBtn', 'shareBtn']) {
      const btn = el(id);
      if (btn) btn.disabled = true;
    }
  }

  function errorMessageForReason(reason) {
    switch (reason) {
      case 'partner-income-requires-partner': return t('errPartnerNeedsFlag');
      case 'date-outside-all-rulesets':
      case 'out-of-effective-window':
      case 'no-matching-rule-set': return t('errOutOfWindow');
      default: return t('errInvalidInput');
    }
  }

  function render() {
    syncControlsFromState();

    try {
      if (el('lawReview')) el('lawReview').hidden = !isLawReviewDue(new Date());
    } catch { /* ignore */ }

    if (storageCorruptError) {
      setRetracted(t('errCorruptStorage'));
      return false;
    }
    if (activeHashError) {
      setRetracted(t('errInvalidHash'));
      return false;
    }

    // Guardrail #9: Always pass live Europe/Vienna evaluationDate into evaluateRuntimeWithDrafts
    const liveDate = getViennaTodayIso(new Date());
    const res = evaluateRuntimeWithDrafts(state, drafts, { evaluationDate: liveDate });
    if (!res.ok || !res.actionsAllowed) {
      setRetracted(errorMessageForReason(res.reason));
      return false;
    }

    lastValidResult = res;
    if (el('validationMsg')) el('validationMsg').hidden = true;
    for (const id of ['copySummaryBtn', 'exportCsvBtn', 'printBtn', 'shareBtn']) {
      const btn = el(id);
      if (btn) btn.disabled = false;
    }

    const f = c => fmtEurCents(c, currentLang);

    if (el('heroTotalOut')) el('heroTotalOut').textContent = f(res.regoCapCents);
    if (el('heroSubOut')) {
      el('heroSubOut').textContent = currentLang === 'de'
        ? `2 % von ${f(res.effectiveRegoAnnualNetCents)} Jahresnetto${res.regoFloorApplied ? ' (Mindestbasis)' : ' (ohne 13./14.)'}`
        : `2% of ${f(res.effectiveRegoAnnualNetCents)} annual net${res.regoFloorApplied ? ' (min floor)' : ' (excl. 13th/14th)'}`;
    }

    const pill = el('statusPill');
    if (pill) {
      if (res.exemptionStatus === 'automatic-social') {
        pill.textContent = t('statusAutoSocial');
        pill.dataset.status = 'ok';
      } else if (res.exemptionStatus === 'rego-cap-exceeded') {
        pill.textContent = t('statusRegoExceeded');
        pill.dataset.status = 'ok';
      } else if (res.exemptionStatus === 'eligible-application-social') {
        pill.textContent = t('statusAppEligible');
        pill.dataset.status = 'info';
      } else {
        pill.textContent = t('statusPaying');
        pill.dataset.status = 'info';
      }
    }

    const maxBar = Math.max(res.regoCapCents, res.totalCreditedCents, 1);
    const pct = v => `${Math.min(100, Math.round((v / maxBar) * 100))}%`;
    if (el('barCapFill')) el('barCapFill').style.width = pct(res.regoCapCents);
    if (el('barCreditedFill')) el('barCreditedFill').style.width = pct(res.totalCreditedCents);
    if (el('barRemainFill')) el('barRemainFill').style.width = pct(res.remainingToRegoCapCents);
    if (el('barExcessFill')) el('barExcessFill').style.width = pct(res.arithmeticExcessOverCapCents);

    if (el('barCapVal')) el('barCapVal').textContent = f(res.regoCapCents);
    if (el('barCreditedVal')) el('barCreditedVal').textContent = f(res.totalCreditedCents);
    if (el('barRemainVal')) el('barRemainVal').textContent = f(res.remainingToRegoCapCents);
    if (el('barExcessVal')) el('barExcessVal').textContent = f(res.arithmeticExcessOverCapCents);

    if (el('creditedOut')) el('creditedOut').textContent = f(res.totalCreditedCents);
    if (el('creditedSub')) {
      const subAndCred = state.subFeeRxTotalCents + state.priorYearCreditCents;
      el('creditedSub').textContent = currentLang === 'de'
        ? `${state.standardRxCount} × 7,55 € + ${f(subAndCred)}`
        : `${state.standardRxCount} × €7.55 + ${f(subAndCred)}`;
    }

    if (el('remainOut')) el('remainOut').textContent = f(res.remainingToRegoCapCents);
    if (el('remainSub')) {
      el('remainSub').textContent = res.regoExemptionTriggered
        ? (currentLang === 'de' ? '0 Packungen (REGO überschritten)' : '0 packs (REGO exceeded)')
        : (currentLang === 'de'
          ? `${res.standardRxRemainingToExceed} Standard-Rezepte bis Überschreitung`
          : `${res.standardRxRemainingToExceed} standard packs to exceed`);
    }

    if (el('richtsatzOut')) el('richtsatzOut').textContent = f(res.applicableRichtsatzCents);
    if (el('richtsatzSub')) {
      el('richtsatzSub').textContent = currentLang === 'de'
        ? `Haushalt: ${f(res.assessableMonthlyHouseholdNetCents)}`
        : `Household: ${f(res.assessableMonthlyHouseholdNetCents)}`;
    }

    if (el('ecardOut')) {
      if (res.serviceEntgeltExemptNow) {
        el('ecardOut').textContent = currentLang === 'de' ? 'Befreit (§ 6)' : 'Exempt (§ 6)';
      } else if (res.serviceEntgeltExemptIfApproved) {
        el('ecardOut').textContent = currentLang === 'de' ? 'Nach Bewilligung' : 'If Approved';
      } else {
        el('ecardOut').textContent = currentLang === 'de' ? 'Nicht befreit' : 'Not Exempt';
      }
    }
    if (el('ecardSub')) {
      if (res.serviceEntgeltExemptNow) {
        el('ecardSub').textContent = currentLang === 'de' ? 'Teil-2-Befreiung aktiv (§ 2 Abs. 1)' : 'Part 2 active (§ 2 Abs. 1)';
      } else if (res.serviceEntgeltExemptIfApproved) {
        el('ecardSub').textContent = currentLang === 'de' ? 'Antrag bei ÖGK/SVS/BVAEB nötig' : 'Requires carrier approval';
      } else {
        el('ecardSub').textContent = currentLang === 'de' ? 'REGO befreit nicht (§ 2 Abs. 1)' : 'REGO does not waive (§ 2 Abs. 1)';
      }
    }

    if (el('rowAnnualNetOut')) el('rowAnnualNetOut').textContent = f(res.effectiveRegoAnnualNetCents);
    if (el('rowRxStdOut')) el('rowRxStdOut').textContent = `${f(res.standardRxFeesCents)} (${state.standardRxCount})`;
    if (el('rowRxSubOut')) el('rowRxSubOut').textContent = f(state.subFeeRxTotalCents + state.priorYearCreditCents);
    if (el('rowHouseholdOut')) el('rowHouseholdOut').textContent = f(res.assessableMonthlyHouseholdNetCents);
    if (el('rowRichtsatzOut')) {
      const diffTxt = res.richtsatzExcessCents > 0
        ? (currentLang === 'de' ? ` (+${f(res.richtsatzExcessCents)} über Grenze)` : ` (+${f(res.richtsatzExcessCents)} over)`)
        : (currentLang === 'de' ? ` (${f(res.richtsatzHeadroomCents)} Spielraum)` : ` (${f(res.richtsatzHeadroomCents)} headroom)`);
      el('rowRichtsatzOut').textContent = `${f(res.applicableRichtsatzCents)}${diffTxt}`;
    }
    if (el('traceRuleVal')) el('traceRuleVal').textContent = `${res.ruleSetId} (${liveDate})`;

    const pNotice = el('policyNotice');
    if (pNotice) {
      if (res.exemptionStatus === 'automatic-social') {
        pNotice.textContent = t('autoSocialNotice');
        pNotice.hidden = false;
      } else if (res.regoExemptionTriggered) {
        pNotice.textContent = t('regoExceededNotice');
        pNotice.hidden = false;
      } else if (res.regoCapReached && !res.regoExemptionTriggered) {
        pNotice.textContent = t('regoEqualNotice');
        pNotice.hidden = false;
      } else if (res.qualifiesForApplicationExemption) {
        pNotice.textContent = t('appEligibleNotice');
        pNotice.hidden = false;
      } else if (res.regoFloorApplied) {
        pNotice.textContent = t('floorNotice');
        pNotice.hidden = false;
      } else {
        pNotice.hidden = true;
      }
    }
    return true;
  }

  function commitState(nextState, { pushHistory = true } = {}) {
    state = { ...nextState };
    if (pushHistory && historyStack) {
      historyStack.push({ state: { ...state }, drafts: { ...drafts } });
      syncUndoButtons();
    }
    const ok = render();
    if (ok) saveStateIfOptIn();
    return ok;
  }

  const bindSelect = (domId, key, onAfter) => {
    el(domId)?.addEventListener('change', e => {
      clearHashErrorOnUserAction();
      const next = { ...state, [key]: e.target.value };
      if (typeof onAfter === 'function') onAfter(next);
      commitState(next);
    });
  };
  bindSelect('isAutomaticallyExemptIn', 'isAutomaticallyExempt');
  bindSelect('hasElevatedMedNeedIn', 'hasElevatedMedNeed');
  bindSelect('hasPartnerIn', 'hasPartner', next => {
    if (next.hasPartner === '0') {
      next.partnerMonthlyNetCents = 0;
      delete drafts.partnerMonthlyNetEur;
    }
  });

  const bindMoney = (domId, draftKey, centsKey, maxCents) => {
    const inp = el(domId);
    if (!inp) return;
    inp.addEventListener('focus', () => { editingDomId = domId; });
    inp.addEventListener('blur', () => {
      editingDomId = null;
      if (!Object.prototype.hasOwnProperty.call(drafts, draftKey)) {
        inp.value = formatCentsForInput(state[centsKey]);
      }
    });
    inp.addEventListener('input', () => {
      clearHashErrorOnUserAction();
      const raw = inp.value;
      const parsed = parseUiEurCents(raw, maxCents);
      if (parsed.ok) {
        delete drafts[draftKey];
        commitState({ ...state, [centsKey]: parsed.cents });
      } else {
        drafts[draftKey] = raw;
        render();
      }
    });
  };
  bindMoney('annualNetIncomeIn', 'annualNetIncomeEur', 'annualNetIncomeCents', 200000000);
  bindMoney('subFeeRxTotalIn', 'subFeeRxTotalEur', 'subFeeRxTotalCents', 1000000);
  bindMoney('priorYearCreditIn', 'priorYearCreditEur', 'priorYearCreditCents', 1000000);
  bindMoney('insuredMonthlyNetIn', 'insuredMonthlyNetEur', 'insuredMonthlyNetCents', 10000000);
  bindMoney('partnerMonthlyNetIn', 'partnerMonthlyNetEur', 'partnerMonthlyNetCents', 10000000);
  bindMoney('otherHouseholdMonthlyNetIn', 'otherHouseholdMonthlyNetEur', 'otherHouseholdMonthlyNetCents', 10000000);

  const bindInt = (domId, key, min, max) => {
    const inp = el(domId);
    if (!inp) return;
    inp.addEventListener('focus', () => { editingDomId = domId; });
    inp.addEventListener('blur', () => {
      editingDomId = null;
      if (!Object.prototype.hasOwnProperty.call(drafts, key)) {
        inp.value = String(state[key]);
      }
    });
    inp.addEventListener('input', () => {
      clearHashErrorOnUserAction();
      const raw = inp.value;
      const parsed = parseIntStrict(raw, min, max);
      if (parsed.ok) {
        delete drafts[key];
        commitState({ ...state, [key]: parsed.value });
      } else {
        drafts[key] = raw;
        render();
      }
    });
  };
  bindInt('qualifyingChildrenIn', 'qualifyingChildren', 0, 15);
  bindInt('standardRxCountIn', 'standardRxCount', 0, 500);

  for (const [presetKey, btnId] of PRESET_BTN_MAP) {
    el(btnId)?.addEventListener('click', () => {
      clearHashErrorOnUserAction();
      drafts = {};
      editingDomId = null;
      commitState({ ...SCENARIO_PRESETS[presetKey] });
    });
  }

  // Guardrail #6: #resetBtn never overwrites toastSaveFailed with toastReset
  function performReset() {
    clearHashErrorOnUserAction();
    toastUndoSnapshot = { state: { ...state }, drafts: { ...drafts } };
    drafts = {};
    editingDomId = null;
    state = { ...DEFAULT_STATE };
    if (historyStack) {
      historyStack.push({ state: { ...state }, drafts: {} });
      syncUndoButtons();
    }
    const ok = render();
    const savedOk = ok ? saveStateIfOptIn() : true;
    if (savedOk) {
      showToast(t('toastReset'), { withUndo: true });
    }
  }
  el('resetBtn')?.addEventListener('click', performReset);
  el('errorReset')?.addEventListener('click', () => {
    if (el('errorBanner')) el('errorBanner').hidden = true;
    performReset();
  });

  el('undoBtn')?.addEventListener('click', () => {
    if (!toastUndoSnapshot) return;
    state = { ...toastUndoSnapshot.state };
    drafts = { ...toastUndoSnapshot.drafts };
    toastUndoSnapshot = null;
    if (el('undoBtn')) el('undoBtn').hidden = true;
    render();
    saveStateIfOptIn();
  });

  el('undoStepBtn')?.addEventListener('click', () => {
    if (!historyStack || !historyStack.canUndo()) return;
    const prev = historyStack.undo();
    if (prev) {
      state = { ...prev.state };
      drafts = { ...prev.drafts };
      syncUndoButtons();
      render();
      saveStateIfOptIn();
    }
  });

  el('redoStepBtn')?.addEventListener('click', () => {
    if (!historyStack || !historyStack.canRedo()) return;
    const next = historyStack.redo();
    if (next) {
      state = { ...next.state };
      drafts = { ...next.drafts };
      syncUndoButtons();
      render();
      saveStateIfOptIn();
    }
  });

  el('langToggleBtn')?.addEventListener('click', () => {
    currentLang = currentLang === 'de' ? 'en' : 'de';
    applyLocaleTexts();
    render();
    if (storageOptIn && optInGen) {
      const liveOptRes = safeGetStorageItem(OPTIN_KEY);
      const liveGenRes = safeGetStorageItem(OPTIN_GEN_KEY);
      if (liveOptRes.ok && liveGenRes.ok && liveOptRes.value === '1' && liveGenRes.value === optInGen) {
        try { localStorage.setItem(LANG_KEY, currentLang); } catch { /* ignore */ }
      }
    }
  });

  for (const btn of document.querySelectorAll('.tab-btn')) {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.tab || 'result';
      const grid = document.querySelector('.workbench-grid');
      if (grid) grid.dataset.activeTab = tab;
      for (const b of document.querySelectorAll('.tab-btn')) {
        b.classList.toggle('is-active', b === btn);
      }
    });
  }

  // Guardrail #9: Re-evaluate live Vienna date at the start of EVERY action handler
  function ensureFreshValidResult() {
    const ok = render();
    return ok && lastValidResult && lastValidResult.ok && lastValidResult.actionsAllowed ? lastValidResult : null;
  }

  function buildSummaryText(r) {
    const f = c => fmtEurCents(c, currentLang);
    return [
      `${t('appTitle')} (AT 2026 · § 136 ASVG / RBRS 2026)`,
      `Rule: ${r.ruleSetId} (${r.evaluationDate})`,
      `${t('heroLabel')}: ${f(r.regoCapCents)}`,
      `${t('rowAnnualNetLabel')}: ${f(r.effectiveRegoAnnualNetCents)}`,
      `${t('kpiCreditedLabel')}: ${f(r.totalCreditedCents)}`,
      `${t('kpiRemainLabel')}: ${f(r.remainingToRegoCapCents)} (${r.standardRxRemainingToExceed} packs)`,
      `${t('rowHouseholdLabel')}: ${f(r.assessableMonthlyHouseholdNetCents)}`,
      `${t('rowRichtsatzLabel')}: ${f(r.applicableRichtsatzCents)}`,
      `Status: ${r.exemptionStatus}`
    ].join('\n');
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch { /* fallback */ }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }

  el('copySummaryBtn')?.addEventListener('click', async () => {
    const r = ensureFreshValidResult();
    if (!r) return;
    const ok = await copyText(buildSummaryText(r));
    showToast(ok ? t('copied') : t('shareFailed'));
  });

  el('exportCsvBtn')?.addEventListener('click', () => {
    const r = ensureFreshValidResult();
    if (!r) return;
    const rows = [
      ['Metric', 'Value_EUR_or_Count', 'RuleSet', 'EvaluationDate'],
      ['REGO_Cap_2Pct', formatCentsForInput(r.regoCapCents), r.ruleSetId, r.evaluationDate],
      ['Effective_REGO_Annual_Net', formatCentsForInput(r.effectiveRegoAnnualNetCents), r.ruleSetId, r.evaluationDate],
      ['Standard_Rx_Fees_7_55', formatCentsForInput(r.standardRxFeesCents), r.ruleSetId, r.evaluationDate],
      ['Sub_Fee_Rx_Total', formatCentsForInput(state.subFeeRxTotalCents), r.ruleSetId, r.evaluationDate],
      ['Prior_Year_Credit', formatCentsForInput(state.priorYearCreditCents), r.ruleSetId, r.evaluationDate],
      ['Total_Credited', formatCentsForInput(r.totalCreditedCents), r.ruleSetId, r.evaluationDate],
      ['Remaining_To_REGO_Cap', formatCentsForInput(r.remainingToRegoCapCents), r.ruleSetId, r.evaluationDate],
      ['Standard_Rx_Packs_To_Exceed', String(r.standardRxRemainingToExceed), r.ruleSetId, r.evaluationDate],
      ['Arithmetic_Excess_Over_Cap', formatCentsForInput(r.arithmeticExcessOverCapCents), r.ruleSetId, r.evaluationDate],
      ['Part2_Monthly_Household_Net', formatCentsForInput(r.assessableMonthlyHouseholdNetCents), r.ruleSetId, r.evaluationDate],
      ['Part2_Applicable_Richtsatz', formatCentsForInput(r.applicableRichtsatzCents), r.ruleSetId, r.evaluationDate],
      ['Exemption_Status', r.exemptionStatus, r.ruleSetId, r.evaluationDate]
    ];
    const csv = CK.serializeCsvWithBom(rows);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `at-rezeptgebuehr-2026-${r.evaluationDate}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(t('csvDownloaded'));
  });

  el('printBtn')?.addEventListener('click', () => {
    const r = ensureFreshValidResult();
    if (!r) return;
    window.print();
  });

  el('shareIncludeScenarioBtn')?.addEventListener('click', () => {
    shareIncludeScenario = !shareIncludeScenario;
    el('shareIncludeScenarioBtn')?.setAttribute('aria-pressed', shareIncludeScenario ? 'true' : 'false');
  });

  async function handleShare(withScenario) {
    const r = ensureFreshValidResult();
    if (!r) return;
    const base = `${location.origin}${location.pathname}${location.search}`;
    const url = withScenario ? `${base}${encodeScenarioHash(state)}` : base;
    const ok = await copyText(url);
    showToast(ok ? t('shareCopied') : t('shareFailed'));
  }

  el('shareBtn')?.addEventListener('click', () => handleShare(shareIncludeScenario));
  el('share')?.addEventListener('click', () => handleShare(false));

  const helpDialog = el('helpDialog');
  el('help')?.addEventListener('click', () => {
    if (helpDialog && typeof helpDialog.showModal === 'function') helpDialog.showModal();
  });
  el('closeHelpBtn')?.addEventListener('click', () => helpDialog?.close());

  // Guardrail #4, #5, P1-02, P1-03, P1-04: Opt-in / opt-out with live Vienna date check, strict 4-stage write order, guarded rollback & ownership preservation
  el('saveLocalBtn')?.addEventListener('click', () => {
    if (storageOptIn) {
      const liveGenRes = safeGetStorageItem(OPTIN_GEN_KEY);
      if (!liveGenRes.ok) {
        showToast(t('toastClearFailed'));
        return;
      }
      const canDelete = !liveGenRes.value || (optInGen !== null && liveGenRes.value === optInGen);
      if (!canDelete) {
        handleCrossTabRevoke();
        return;
      }
      const deleted = clearAllAppStorage();
      if (!deleted) {
        showToast(t('toastClearFailed'));
        return;
      }
      storageOptIn = false;
      optInGen = null;
      lastKnownV2Raw = null;
      el('saveLocalBtn')?.setAttribute('aria-pressed', 'false');
      showToast(t('toastSavedClear'));
      return;
    }

    // P1-04: Re-evaluate live Europe/Vienna date & drafts BEFORE writing any storage key
    const fresh = ensureFreshValidResult();
    if (!fresh) {
      const msgText = el('validationMsg')?.textContent || t('errInvalidInput');
      showToast(msgText);
      return;
    }

    const liveOptRes = safeGetStorageItem(OPTIN_KEY);
    const liveGenRes = safeGetStorageItem(OPTIN_GEN_KEY);
    const liveV2Res = safeGetStorageItem(STORAGE_V2_KEY);
    if (!liveOptRes.ok || !liveGenRes.ok || !liveV2Res.ok) {
      showToast(t('toastQuotaFail'));
      return;
    }
    if (liveOptRes.value === '1' && liveGenRes.value && liveGenRes.value !== optInGen) {
      handleCrossTabRevoke();
      return;
    }
    if (liveOptRes.value === '1' && liveV2Res.value !== null && liveV2Res.value !== lastKnownV2Raw) {
      handleCrossTabRevoke();
      return;
    }

    const nextGen = newGenToken();
    const v2Json = JSON.stringify(stateSchema.runtimeToV2(state));
    try {
      localStorage.setItem(OPTIN_GEN_KEY, nextGen);
      localStorage.setItem(OPTIN_KEY, '1');
      localStorage.setItem(STORAGE_V2_KEY, v2Json);
      localStorage.setItem(LANG_KEY, currentLang);
      storageOptIn = true;
      optInGen = nextGen;
      lastKnownV2Raw = v2Json;
      el('saveLocalBtn')?.setAttribute('aria-pressed', 'true');
      updateStorageBanner('none');
    } catch {
      const rbGenRes = safeGetStorageItem(OPTIN_GEN_KEY);
      let rolledBack = false;
      if (rbGenRes.ok && (rbGenRes.value === nextGen || rbGenRes.value === null)) {
        rolledBack = clearAllAppStorage();
      }
      storageOptIn = false;
      // P1-02: Retain optInGen = nextGen if rollback failed so Clear Saved can retry once storage recovers
      optInGen = rolledBack ? null : nextGen;
      if (rolledBack) lastKnownV2Raw = null;
      el('saveLocalBtn')?.setAttribute('aria-pressed', 'false');
      showToast(rolledBack ? t('toastQuotaFail') : t('toastClearFailed'));
    }
  });

  // Guardrail #4, #7, P1-03, P2-02: Separate read-failure from conflict; keep ownership on failure; render() on success
  el('clearSavedBtn')?.addEventListener('click', () => {
    const liveGenRes = safeGetStorageItem(OPTIN_GEN_KEY);
    if (!liveGenRes.ok) {
      showToast(t('toastClearFailed'));
      return;
    }
    const canDelete = !liveGenRes.value || (optInGen !== null && liveGenRes.value === optInGen);
    if (!canDelete) {
      handleCrossTabRevoke();
      return;
    }
    const deleted = clearAllAppStorage();
    if (!deleted) {
      showToast(t('toastClearFailed'));
      return;
    }
    storageOptIn = false;
    optInGen = null;
    lastKnownV2Raw = null;
    storageCorruptError = false;
    corruptSeenGen = null;
    el('saveLocalBtn')?.setAttribute('aria-pressed', 'false');
    updateStorageBanner('none');
    render();
    showToast(t('toastSavedClear'));
  });

  el('recoverStorageBtn')?.addEventListener('click', () => {
    if (storageBannerMode === 'conflict') {
      updateStorageBanner('none');
      return;
    }
    const liveGenRes = safeGetStorageItem(OPTIN_GEN_KEY);
    if (!liveGenRes.ok) {
      showToast(t('toastClearFailed'));
      return;
    }
    const canDelete = !liveGenRes.value || (corruptSeenGen !== null && liveGenRes.value === corruptSeenGen);
    if (!canDelete) {
      handleCrossTabRevoke();
      return;
    }
    const deleted = clearAllAppStorage();
    if (!deleted) {
      showToast(t('toastClearFailed'));
      return;
    }
    storageCorruptError = false;
    corruptSeenGen = null;
    storageOptIn = false;
    optInGen = null;
    lastKnownV2Raw = null;
    updateStorageBanner('none');
    render();
  });

  window.addEventListener('storage', e => {
    if (!e.key || e.key === OPTIN_KEY || e.key === OPTIN_GEN_KEY || e.key === STORAGE_V2_KEY) {
      const liveOptRes = safeGetStorageItem(OPTIN_KEY);
      const liveGenRes = safeGetStorageItem(OPTIN_GEN_KEY);
      const liveV2Res = safeGetStorageItem(STORAGE_V2_KEY);
      if ((storageOptIn || optInGen !== null) && (
        !liveOptRes.ok || !liveGenRes.ok || !liveV2Res.ok ||
        liveOptRes.value !== '1' || liveGenRes.value !== optInGen ||
        (lastKnownV2Raw !== null && liveV2Res.value !== null && liveV2Res.value !== lastKnownV2Raw)
      )) {
        handleCrossTabRevoke();
      }
    }
  });

  // Guardrail #9 & P1-04: Re-evaluate live Vienna date on visibilitychange, focus, and beforeprint
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') render();
  });
  window.addEventListener('focus', () => render());
  window.addEventListener('beforeprint', () => render());

  window.addEventListener('hashchange', () => {
    const h = parseScenarioHashStatus(location.hash);
    if (h.status === 'invalid') {
      activeHashError = h.reason || 'invalid-hash';
    } else if (h.status === 'valid' && h.state) {
      activeHashError = null;
      drafts = {};
      state = { ...h.state };
    } else {
      activeHashError = null;
    }
    render();
  });

  applyLocaleTexts();
  render();
}

if (isNodeCjs) {
  module.exports = calcMod;
}
})();

;(() => {
  const b = typeof document !== 'undefined' && document.getElementById('helpShareApp');
  if (!b || b.dataset.boundShareApp) return;
  b.dataset.boundShareApp = '1';
  b.addEventListener('click', async () => {
    const u = (location.protocol === 'http:' || location.protocol === 'https:') ? (location.origin + location.pathname) : location.href;
    const title = document.title || '';
    try {
      if (navigator.share) { await navigator.share({ title, url: u }); return; }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(u); } catch { window.prompt('URL', u); }
  });
})();

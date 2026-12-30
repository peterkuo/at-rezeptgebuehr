'use strict';
// Auto-generated calculator-kit descriptor payload for classic script & CommonJS adapters.
(function (root) {
  const descriptor = Object.freeze({
  "schemaVersion": "1.0.0",
  "id": "at-rezeptgebuehr",
  "revision": "1.1.0",
  "mode": "production",
  "templates": [
    "A",
    "B",
    "D",
    "F"
  ],
  "crossPeriodPolicy": "eventDate",
  "LAW_META": {
    "region": "AT",
    "jurisdiction": "Austria",
    "taxYear": 2026,
    "effectiveFrom": "2026-01-01",
    "effectiveTo": "2026-12-31",
    "reviewDue": "2026-12-31",
    "authority": "RIS / Dachverband der Sozialversicherungsträger / ÖGK — §§ 136, 292, 293, 30a, 809 ASVG (BGBl. I Nr. 20/2025, BGBl. II Nr. 263/2025), RRZ 2008 14./15. Änderung (avsv Nr. 55/2025, 17/2026) & RBRS 2026 (avsv Nr. 66/2026)",
    "officialUrl": "https://ogd.ris.bka.gv.at/Dokumente/Avsv/AVSV_2026_0066/AVSV_2026_0066.html",
    "checkedAt": "2026-12-30",
    "timeZone": "Europe/Vienna",
    "sources": [
      "RIS OGD — ASVG § 136 (Heilmittel, BGBl. I Nr. 20/2025 eff. 2026-01-01: Rezeptgebühr & tägliche Apotheken-Meldung günstiger erstattungsfähiger Heilmittel unter €7,55) & § 809 (Abs. 3 Einfrieren 2026 bei €7,55; Abs. 4 REGO 2 % des Jahresnettoeinkommens ohne Sonderzahlungen).",
      "RIS OGD — ASVG § 293 & BGBl. II Nr. 263/2025 (2026 Richtsätze: Alleinstehend €1.308,39, Paar €2.064,12, Kind +€201,88, Kinder-Nettoeinkommensgrenze < €481,23) & ASVG § 292 (Nettoeinkommensbegriff inkl. Unterhalt & Abs. 4 lit. c Pensions-Sonderzahlungen).",
      "RIS AVSV — RRZ 2008 14. Änderung (avsv Nr. 55/2025, 2026-01-01–03-05), 15. Änderung (avsv Nr. 17/2026, 2026-03-06–11-06) & RBRS 2026 (avsv Nr. 66/2026, ab 2026-11-07): Teil 2 soziale Schutzbedürftigkeit (§§ 6–8) & Teil 3 REGO (§§ 10–17).",
      "ÖGK (gesundheitskasse.at) — Leistungen und Services 2026 (S. 22) & REGO 2026 (veröffentlichte Richtsätze €1.308,39 / €1.504,65, €2.064,12 / €2.373,74, +€201,88 pro Kind; Überschreitungskriterium)."
    ],
    "exclusions": [
      "Excludes future REGO step-downs (2027: 1.875%, 2028: 1.75%, 2029: 1.625%, 2030+: 1.5% per § 809 Abs. 4 ASVG), e-card Service-Entgelt billing (§ 31c ASVG), and provincial hospital daily co-payments (Kostenbeitrag Spital).",
      "Excludes disease-specific notifiable communicable-disease prescription waivers (§ 136 Abs. 4 ASVG), private/non-reimbursable prescriptions (Privatrezepte/OTC), § 12 prior-year contribution-base back-calculations, § 13 Abs. 1–3 & 5 special income bases (childcare benefit, military service, voluntary insurance, 6x Höchstbeitragsgrundlage fallback), § 16 redeterminations, § 8 discretionary hardship, and § 9 voluntarily insured Sozialhilfe recipients.",
      "Part 2 income eligibility indicates application eligibility only; exemption and e-card Service-Entgelt waiver require carrier approval (effective earliest upon application receipt per § 4 RBRS 2026). Arithmetic excess over REGO cap is not a guaranteed euro-for-euro § 15 carryforward of the crossing transaction."
    ],
    "assumptions": [
      "All monetary arithmetic uses exact BigInt integer euro cents (zero IEEE-754 floats); half-up cent rounding (kaufmännische Rundung) is statutorily mandated for the REGO cap (§ 10 Abs. 3 RBRS 2026) and applied as a modeling convention for § 7 Abs. 4 12.5% other-household income.",
      "Part 2 elevated child increments follow ÖGK's published 2026 operational schedule (+€201.88/child for both standard and elevated tiers); RBRS § 7 Abs. 1 Z 3 literal wording (115% of Z 2 Richtsatz = +€232.16/child) is disclosed for non-ÖGK carriers.",
      "REGO exemption trigger strictly follows RBRS 2026 § 10 Abs. 1 (totalCredited > regoCap) while also surfacing regoCapReached (totalCredited >= regoCap)."
    ]
  },
  "privacy": {
    "storage": "optIn",
    "share": "none",
    "shareFields": [],
    "allowSensitiveShare": false
  },
  "ruleSets": [
    {
      "id": "at-rezeptgebuehr-rego-2026",
      "from": "2026-01-01",
      "toExclusive": "2027-01-01",
      "paramsRef": "at2026"
    }
  ],
  "format": {
    "currency": "EUR",
    "moneyDigits": 2,
    "decimal": ".",
    "group": ",",
    "date": "YYYY-MM-DD",
    "rounding": "HALF_UP"
  },
  "inputs": [
    {
      "id": "isAutomaticallyExempt",
      "type": "enum",
      "options": [
        "0",
        "1"
      ],
      "default": "0",
      "privacy": "private",
      "required": true
    },
    {
      "id": "hasPartner",
      "type": "enum",
      "options": [
        "0",
        "1"
      ],
      "default": "0",
      "privacy": "private",
      "required": true
    },
    {
      "id": "hasElevatedMedNeed",
      "type": "enum",
      "options": [
        "0",
        "1"
      ],
      "default": "0",
      "privacy": "private",
      "required": true
    },
    {
      "id": "qualifyingChildren",
      "type": "integer",
      "min": "0",
      "max": "15",
      "default": "0",
      "allowGrouping": false,
      "privacy": "private",
      "required": true
    },
    {
      "id": "insuredMonthlyNetEur",
      "type": "money",
      "min": "0",
      "max": "10000000",
      "default": "2500.00",
      "allowGrouping": false,
      "privacy": "private",
      "required": true
    },
    {
      "id": "partnerMonthlyNetEur",
      "type": "money",
      "min": "0",
      "max": "10000000",
      "default": "0.00",
      "allowGrouping": false,
      "privacy": "private",
      "required": true
    },
    {
      "id": "otherHouseholdMonthlyNetEur",
      "type": "money",
      "min": "0",
      "max": "10000000",
      "default": "0.00",
      "allowGrouping": false,
      "privacy": "private",
      "required": true
    },
    {
      "id": "annualNetIncomeEur",
      "type": "money",
      "min": "0",
      "max": "200000000",
      "default": "30000.00",
      "allowGrouping": false,
      "privacy": "private",
      "required": true
    },
    {
      "id": "standardRxCount",
      "type": "integer",
      "min": "0",
      "max": "500",
      "default": "20",
      "allowGrouping": false,
      "privacy": "private",
      "required": true
    },
    {
      "id": "subFeeRxTotalEur",
      "type": "money",
      "min": "0",
      "max": "1000000",
      "default": "24.50",
      "allowGrouping": false,
      "privacy": "private",
      "required": true
    },
    {
      "id": "priorYearCreditEur",
      "type": "money",
      "min": "0",
      "max": "1000000",
      "default": "0.00",
      "allowGrouping": false,
      "privacy": "private",
      "required": true
    }
  ],
  "presets": [
    {
      "id": "singleStandardRego",
      "kind": "official",
      "values": {
        "isAutomaticallyExempt": "0",
        "hasPartner": "0",
        "hasElevatedMedNeed": "0",
        "qualifyingChildren": "0",
        "insuredMonthlyNetEur": "2500.00",
        "partnerMonthlyNetEur": "0.00",
        "otherHouseholdMonthlyNetEur": "0.00",
        "annualNetIncomeEur": "30000.00",
        "standardRxCount": "20",
        "subFeeRxTotalEur": "24.50",
        "priorYearCreditEur": "0.00"
      }
    },
    {
      "id": "regoFloorSubFee",
      "kind": "official",
      "values": {
        "isAutomaticallyExempt": "0",
        "hasPartner": "0",
        "hasElevatedMedNeed": "0",
        "qualifyingChildren": "0",
        "insuredMonthlyNetEur": "1350.00",
        "partnerMonthlyNetEur": "0.00",
        "otherHouseholdMonthlyNetEur": "0.00",
        "annualNetIncomeEur": "14400.00",
        "standardRxCount": "41",
        "subFeeRxTotalEur": "12.80",
        "priorYearCreditEur": "0.00"
      }
    },
    {
      "id": "singleElevatedEligible",
      "kind": "official",
      "values": {
        "isAutomaticallyExempt": "0",
        "hasPartner": "0",
        "hasElevatedMedNeed": "1",
        "qualifyingChildren": "0",
        "insuredMonthlyNetEur": "1480.00",
        "partnerMonthlyNetEur": "0.00",
        "otherHouseholdMonthlyNetEur": "0.00",
        "annualNetIncomeEur": "17760.00",
        "standardRxCount": "10",
        "subFeeRxTotalEur": "0.00",
        "priorYearCreditEur": "0.00"
      }
    },
    {
      "id": "coupleTwoKidsEligible",
      "kind": "official",
      "values": {
        "isAutomaticallyExempt": "0",
        "hasPartner": "1",
        "hasElevatedMedNeed": "0",
        "qualifyingChildren": "2",
        "insuredMonthlyNetEur": "1500.00",
        "partnerMonthlyNetEur": "800.00",
        "otherHouseholdMonthlyNetEur": "1200.00",
        "annualNetIncomeEur": "18000.00",
        "standardRxCount": "0",
        "subFeeRxTotalEur": "0.00",
        "priorYearCreditEur": "0.00"
      }
    }
  ],
  "params": {
    "at2026": {
      "rxFeeCents": "755",
      "regoRateNum": "2",
      "regoRateDen": "100",
      "singleStandardCents": "130839",
      "singleElevatedCents": "150465",
      "coupleStandardCents": "206412",
      "coupleElevatedCents": "237374",
      "childAdditionCents": "20188",
      "childIncomeLimitCents": "48123",
      "minRegoAnnualNetCents": "1570068",
      "otherHouseholdWeightNum": "125",
      "otherHouseholdWeightDen": "1000"
    }
  },
  "nodes": [
    {
      "id": "zero",
      "op": "const",
      "value": {
        "int": "0"
      }
    },
    {
      "id": "one",
      "op": "const",
      "value": {
        "int": "1"
      }
    },
    {
      "id": "isAutoExemptBool",
      "op": "logic.eq",
      "args": [
        "$in.isAutomaticallyExempt",
        "1"
      ]
    },
    {
      "id": "notAutoExempt",
      "op": "logic.not",
      "args": [
        "$n.isAutoExemptBool"
      ]
    },
    {
      "id": "hasPartnerBool",
      "op": "logic.eq",
      "args": [
        "$in.hasPartner",
        "1"
      ]
    },
    {
      "id": "hasElevatedBool",
      "op": "logic.eq",
      "args": [
        "$in.hasElevatedMedNeed",
        "1"
      ]
    },
    {
      "id": "noPartnerIncome",
      "op": "logic.eq",
      "args": [
        "$in.partnerMonthlyNetEur",
        "0"
      ]
    },
    {
      "id": "guardPartnerBool",
      "op": "logic.or",
      "args": [
        "$n.hasPartnerBool",
        "$n.noPartnerIncome"
      ]
    },
    {
      "id": "guardPartnerNum",
      "op": "logic.if",
      "args": [
        "$n.guardPartnerBool",
        "$n.one",
        "$n.zero"
      ]
    },
    {
      "id": "guardPartner",
      "op": "round.clamp",
      "args": [
        "$n.guardPartnerNum"
      ],
      "hardMin": "1",
      "hardMax": "1",
      "errorField": "partnerMonthlyNetEur"
    },
    {
      "id": "partnerWeightedCents",
      "op": "logic.if",
      "args": [
        "$n.hasPartnerBool",
        "$in.partnerMonthlyNetEur",
        "$n.zero"
      ]
    },
    {
      "id": "otherWeightedCents",
      "op": "math.mulDivRound",
      "args": [
        "$in.otherHouseholdMonthlyNetEur",
        "$p.otherHouseholdWeightNum",
        "$p.otherHouseholdWeightDen"
      ],
      "rounding": "HALF_UP"
    },
    {
      "id": "hhSumA",
      "op": "math.add",
      "args": [
        "$in.insuredMonthlyNetEur",
        "$n.partnerWeightedCents"
      ]
    },
    {
      "id": "assessableMonthlyHouseholdNetCents",
      "op": "math.add",
      "args": [
        "$n.hhSumA",
        "$n.otherWeightedCents"
      ]
    },
    {
      "id": "baseStdCents",
      "op": "logic.if",
      "args": [
        "$n.hasPartnerBool",
        "$p.coupleStandardCents",
        "$p.singleStandardCents"
      ]
    },
    {
      "id": "baseElevCents",
      "op": "logic.if",
      "args": [
        "$n.hasPartnerBool",
        "$p.coupleElevatedCents",
        "$p.singleElevatedCents"
      ]
    },
    {
      "id": "baseRichtsatzCents",
      "op": "logic.if",
      "args": [
        "$n.hasElevatedBool",
        "$n.baseElevCents",
        "$n.baseStdCents"
      ]
    },
    {
      "id": "childRichtsatzAdditionCents",
      "op": "math.mul",
      "args": [
        "$in.qualifyingChildren",
        "$p.childAdditionCents"
      ]
    },
    {
      "id": "applicableRichtsatzCents",
      "op": "math.add",
      "args": [
        "$n.baseRichtsatzCents",
        "$n.childRichtsatzAdditionCents"
      ]
    },
    {
      "id": "withinRichtsatz",
      "op": "logic.lte",
      "args": [
        "$n.assessableMonthlyHouseholdNetCents",
        "$n.applicableRichtsatzCents"
      ]
    },
    {
      "id": "qualifiesForApplicationExemption",
      "op": "logic.and",
      "args": [
        "$n.notAutoExempt",
        "$n.withinRichtsatz"
      ]
    },
    {
      "id": "rawHeadroom",
      "op": "math.sub",
      "args": [
        "$n.applicableRichtsatzCents",
        "$n.assessableMonthlyHouseholdNetCents"
      ]
    },
    {
      "id": "richtsatzHeadroomCents",
      "op": "math.max",
      "args": [
        "$n.rawHeadroom",
        "$n.zero"
      ]
    },
    {
      "id": "rawRichtsatzExcess",
      "op": "math.sub",
      "args": [
        "$n.assessableMonthlyHouseholdNetCents",
        "$n.applicableRichtsatzCents"
      ]
    },
    {
      "id": "richtsatzExcessCents",
      "op": "math.max",
      "args": [
        "$n.rawRichtsatzExcess",
        "$n.zero"
      ]
    },
    {
      "id": "serviceEntgeltExemptNow",
      "op": "logic.eq",
      "args": [
        "$in.isAutomaticallyExempt",
        "1"
      ]
    },
    {
      "id": "serviceEntgeltExemptIfApproved",
      "op": "logic.and",
      "args": [
        "$n.notAutoExempt",
        "$n.withinRichtsatz"
      ]
    },
    {
      "id": "regoFloorApplied",
      "op": "logic.lt",
      "args": [
        "$in.annualNetIncomeEur",
        "$p.minRegoAnnualNetCents"
      ]
    },
    {
      "id": "effectiveRegoAnnualNetCents",
      "op": "math.max",
      "args": [
        "$in.annualNetIncomeEur",
        "$p.minRegoAnnualNetCents"
      ]
    },
    {
      "id": "regoCapCents",
      "op": "math.mulDivRound",
      "args": [
        "$n.effectiveRegoAnnualNetCents",
        "$p.regoRateNum",
        "$p.regoRateDen"
      ],
      "rounding": "HALF_UP"
    },
    {
      "id": "standardRxFeesCents",
      "op": "math.mul",
      "args": [
        "$in.standardRxCount",
        "$p.rxFeeCents"
      ]
    },
    {
      "id": "credSumA",
      "op": "math.add",
      "args": [
        "$n.standardRxFeesCents",
        "$in.subFeeRxTotalEur"
      ]
    },
    {
      "id": "totalCreditedCents",
      "op": "math.add",
      "args": [
        "$n.credSumA",
        "$in.priorYearCreditEur"
      ]
    },
    {
      "id": "regoCapReached",
      "op": "logic.gte",
      "args": [
        "$n.totalCreditedCents",
        "$n.regoCapCents"
      ]
    },
    {
      "id": "regoExemptionTriggered",
      "op": "logic.gt",
      "args": [
        "$n.totalCreditedCents",
        "$n.regoCapCents"
      ]
    },
    {
      "id": "rawRemaining",
      "op": "math.sub",
      "args": [
        "$n.regoCapCents",
        "$n.totalCreditedCents"
      ]
    },
    {
      "id": "remainingToRegoCapCents",
      "op": "math.max",
      "args": [
        "$n.rawRemaining",
        "$n.zero"
      ]
    },
    {
      "id": "remDivFloor",
      "op": "math.divRound",
      "args": [
        "$n.remainingToRegoCapCents",
        "$p.rxFeeCents"
      ],
      "rounding": "FLOOR"
    },
    {
      "id": "remPacksPlusOne",
      "op": "math.add",
      "args": [
        "$n.remDivFloor",
        "$n.one"
      ]
    },
    {
      "id": "standardRxRemainingToExceed",
      "op": "logic.if",
      "args": [
        "$n.regoExemptionTriggered",
        "$n.zero",
        "$n.remPacksPlusOne"
      ]
    },
    {
      "id": "rawExcess",
      "op": "math.sub",
      "args": [
        "$n.totalCreditedCents",
        "$n.regoCapCents"
      ]
    },
    {
      "id": "arithmeticExcessOverCapCents",
      "op": "math.max",
      "args": [
        "$n.rawExcess",
        "$n.zero"
      ]
    },
    {
      "id": "statusNonAutoB",
      "op": "logic.if",
      "args": [
        "$n.qualifiesForApplicationExemption",
        {
          "literal": "eligible-application-social"
        },
        {
          "literal": "paying-towards-rego"
        }
      ]
    },
    {
      "id": "statusNonAutoA",
      "op": "logic.if",
      "args": [
        "$n.regoExemptionTriggered",
        {
          "literal": "rego-cap-exceeded"
        },
        "$n.statusNonAutoB"
      ]
    },
    {
      "id": "exemptionStatus",
      "op": "logic.if",
      "args": [
        "$n.isAutoExemptBool",
        {
          "literal": "automatic-social"
        },
        "$n.statusNonAutoA"
      ]
    }
  ],
  "outputs": [
    {
      "id": "guardPartner",
      "ref": "$n.guardPartner",
      "type": "integer",
      "role": "secondary"
    },
    {
      "id": "partnerWeightedCents",
      "ref": "$n.partnerWeightedCents",
      "type": "money",
      "role": "secondary"
    },
    {
      "id": "otherWeightedCents",
      "ref": "$n.otherWeightedCents",
      "type": "money",
      "role": "secondary"
    },
    {
      "id": "assessableMonthlyHouseholdNetCents",
      "ref": "$n.assessableMonthlyHouseholdNetCents",
      "type": "money",
      "role": "secondary"
    },
    {
      "id": "baseRichtsatzCents",
      "ref": "$n.baseRichtsatzCents",
      "type": "money",
      "role": "secondary"
    },
    {
      "id": "childRichtsatzAdditionCents",
      "ref": "$n.childRichtsatzAdditionCents",
      "type": "money",
      "role": "secondary"
    },
    {
      "id": "applicableRichtsatzCents",
      "ref": "$n.applicableRichtsatzCents",
      "type": "money",
      "role": "secondary"
    },
    {
      "id": "qualifiesForApplicationExemption",
      "ref": "$n.qualifiesForApplicationExemption",
      "type": "boolean",
      "role": "secondary"
    },
    {
      "id": "richtsatzHeadroomCents",
      "ref": "$n.richtsatzHeadroomCents",
      "type": "money",
      "role": "secondary"
    },
    {
      "id": "richtsatzExcessCents",
      "ref": "$n.richtsatzExcessCents",
      "type": "money",
      "role": "secondary"
    },
    {
      "id": "serviceEntgeltExemptNow",
      "ref": "$n.serviceEntgeltExemptNow",
      "type": "boolean",
      "role": "secondary"
    },
    {
      "id": "serviceEntgeltExemptIfApproved",
      "ref": "$n.serviceEntgeltExemptIfApproved",
      "type": "boolean",
      "role": "secondary"
    },
    {
      "id": "regoFloorApplied",
      "ref": "$n.regoFloorApplied",
      "type": "boolean",
      "role": "secondary"
    },
    {
      "id": "effectiveRegoAnnualNetCents",
      "ref": "$n.effectiveRegoAnnualNetCents",
      "type": "money",
      "role": "secondary"
    },
    {
      "id": "regoCapCents",
      "ref": "$n.regoCapCents",
      "type": "money",
      "role": "primary"
    },
    {
      "id": "standardRxFeesCents",
      "ref": "$n.standardRxFeesCents",
      "type": "money",
      "role": "secondary"
    },
    {
      "id": "totalCreditedCents",
      "ref": "$n.totalCreditedCents",
      "type": "money",
      "role": "secondary"
    },
    {
      "id": "regoCapReached",
      "ref": "$n.regoCapReached",
      "type": "boolean",
      "role": "secondary"
    },
    {
      "id": "regoExemptionTriggered",
      "ref": "$n.regoExemptionTriggered",
      "type": "boolean",
      "role": "secondary"
    },
    {
      "id": "remainingToRegoCapCents",
      "ref": "$n.remainingToRegoCapCents",
      "type": "money",
      "role": "secondary"
    },
    {
      "id": "standardRxRemainingToExceed",
      "ref": "$n.standardRxRemainingToExceed",
      "type": "integer",
      "role": "secondary"
    },
    {
      "id": "arithmeticExcessOverCapCents",
      "ref": "$n.arithmeticExcessOverCapCents",
      "type": "money",
      "role": "secondary"
    },
    {
      "id": "exemptionStatus",
      "ref": "$n.exemptionStatus",
      "type": "text",
      "role": "secondary"
    }
  ],
  "layout": {
    "blocks": [
      {
        "type": "header"
      },
      {
        "type": "quickInputs"
      },
      {
        "type": "kpi",
        "refs": [
          "regoCapCents",
          "totalCreditedCents",
          "remainingToRegoCapCents",
          "applicableRichtsatzCents"
        ]
      },
      {
        "type": "compare"
      },
      {
        "type": "breakdown"
      },
      {
        "type": "actions"
      },
      {
        "type": "sources"
      }
    ],
    "mobileTabs": [
      "result",
      "input",
      "detail"
    ]
  },
  "oracles": {
    "manifest": "tools/oracles/index.json",
    "required": [
      "AT-REGO-01-single-standard-in-progress",
      "AT-REGO-02-floor-314-01-subfee-exceeds",
      "AT-REGO-03-single-elevated-eligible",
      "AT-REGO-04-couple-two-kids-other-12-5",
      "AT-REGO-05-couple-one-kid-elevated-oegk",
      "AT-REGO-06-auto-social-exempt",
      "AT-REGO-07-halfup-and-exact-equality-not-triggered",
      "AT-REGO-08-other-12-5-exceeds-elevated-couple",
      "AT-REGO-09-41-packs-one-remaining",
      "AT-REGO-10-strict-exceed-by-one-cent",
      "AT-REGO-11-floor-zero-income-42-packs-needed",
      "AT-REGO-12-floor-41-packs-short",
      "AT-REGO-13-floor-42-packs-exceeds",
      "AT-REGO-14-floor-boundary-minus-1c",
      "AT-REGO-15-floor-boundary-exact",
      "AT-REGO-16-floor-boundary-plus-1c",
      "AT-REGO-17-halfup-49c-rounds-down",
      "AT-REGO-18-halfup-50c-rounds-up",
      "AT-REGO-19-single-standard-exact-equal",
      "AT-REGO-20-single-standard-over-1c",
      "AT-REGO-21-single-elevated-exact-equal",
      "AT-REGO-22-single-elevated-over-1c",
      "AT-REGO-23-couple-standard-exact-equal",
      "AT-REGO-24-couple-elevated-exact-equal",
      "AT-REGO-25-single-elevated-3-kids-oegk",
      "AT-REGO-26-other-household-12-5-rounds-down",
      "AT-REGO-27-subfee-only-exceeds-cap",
      "AT-REGO-28-prior-credit-only-exceeds-cap",
      "AT-REGO-29-both-rego-exceeded-and-app-eligible",
      "AT-REGO-30-high-earner-100k",
      "AT-REGO-31-jan-1-2026-start-boundary",
      "AT-REGO-32-dec-31-2026-end-boundary"
    ]
  },
  "acceptance": {
    "capabilities": [
      "amount",
      "boundary",
      "field"
    ],
    "print": true,
    "offline": true
  }
});
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = descriptor;
  } else {
    root.CalculatorDescriptor = descriptor;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof self !== 'undefined' ? self : this));

/**
 * cbp-1313-section301-duty-drawback-cli — Pure Integer-Cent Offline Engine
 * Exact offline mirror of DutyDrawbackSheet (https://drawback.hanzilla.co)
 *
 * Covers:
 * - US CBP TFTEA 19 U.S.C. §1313 (j)(1), (j)(2), (a), (b), (c)
 * - 99% refund across MFN Column 1 + Section 301 China Tariffs + eligible MPF
 * - Strict 0% exclusion for Section 232 Steel/Aluminum, AD/CVD & Mfg MPF
 * - TFTEA Lesser-Of unit value cap (19 CFR 190.32(b)) & basket "Other" HTS-8 check
 * - USMCA (CA/MX) 19 CFR 182.44 lesser-of cap & 19 CFR 182.45 same-condition exception
 * - Chronological FIFO CBP Form 7501 <-> AES ITN/BOL lot matching & inventory balance
 * - 5-year TFTEA statute tracker (19 U.S.C. §1313(r)(1)) & balanced $0.00 Refund JE
 */

export const DEFAULT_FILING_DATE = "2026-12-01";

export const DRAWBACK_PROVISIONS = {
  "1313j1": {
    code: "1313j1",
    shortFlag: "j1",
    label: "Unused Merchandise — Direct Identification",
    shortLabel: "§1313(j)(1) Unused Direct",
    statute: "19 U.S.C. §1313(j)(1)",
    cfr: "19 CFR 190.31",
    isSubstitution: false,
    isManufacturing: false,
    mpfEligible: true,
    lesserOfApplies: false,
    summary:
      "99% refund of MFN, Section 301 & MPF on imported merchandise exported unused in the same condition, traced directly by SKU/Lot.",
  },
  "1313j2": {
    code: "1313j2",
    shortFlag: "j2",
    label: "Unused Merchandise — 8-Digit HTSUS Substitution",
    shortLabel: "§1313(j)(2) 8-Digit HTS Sub",
    statute: "19 U.S.C. §1313(j)(2)",
    cfr: "19 CFR 190.32",
    isSubstitution: true,
    isManufacturing: false,
    mpfEligible: true,
    lesserOfApplies: true,
    summary:
      "99% refund via TFTEA 8-digit HTSUS substitution, subject to the statutory 'lesser-of' imported vs. exported unit value cap.",
  },
  "1313a": {
    code: "1313a",
    shortFlag: "a",
    label: "Manufacturing — Direct Identification",
    shortLabel: "§1313(a) Mfg Direct",
    statute: "19 U.S.C. §1313(a)",
    cfr: "19 CFR 190.21",
    isSubstitution: false,
    isManufacturing: true,
    mpfEligible: false,
    lesserOfApplies: false,
    summary:
      "99% refund of MFN & Section 301 on imported inputs manufactured into exported finished goods (BOM ratio); MPF is ineligible (0%).",
  },
  "1313b": {
    code: "1313b",
    shortFlag: "b",
    label: "Manufacturing — 8-Digit HTSUS Substitution",
    shortLabel: "§1313(b) Mfg Substitution",
    statute: "19 U.S.C. §1313(b)",
    cfr: "19 CFR 190.22",
    isSubstitution: true,
    isManufacturing: true,
    mpfEligible: false,
    lesserOfApplies: false,
    summary:
      "99% refund via 8-digit HTSUS substitution of imported & domestic inputs in US manufacturing; MPF is ineligible (0%).",
  },
  "1313c": {
    code: "1313c",
    shortFlag: "c",
    label: "Rejected / Nonconforming Merchandise",
    shortLabel: "§1313(c) Rejected Goods",
    statute: "19 U.S.C. §1313(c)",
    cfr: "19 CFR 190.41",
    isSubstitution: false,
    isManufacturing: false,
    mpfEligible: true,
    lesserOfApplies: false,
    summary:
      "99% refund of MFN, Section 301 & MPF on defective, nonconforming, or unordered imported goods returned or destroyed under CBP supervision.",
  },
};

export const VALID_PROVISIONS = Object.keys(DRAWBACK_PROVISIONS);

const PROVISION_ALIAS_MAP = {
  j1: "1313j1",
  "1313j1": "1313j1",
  "1313(j)(1)": "1313j1",
  j2: "1313j2",
  "1313j2": "1313j2",
  "1313(j)(2)": "1313j2",
  a: "1313a",
  "1313a": "1313a",
  "1313(a)": "1313a",
  b: "1313b",
  "1313b": "1313b",
  "1313(b)": "1313b",
  c: "1313c",
  "1313c": "1313c",
  "1313(c)": "1313c",
};

export function resolveProvisionCode(raw) {
  const cleaned = String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/[§\s_-]/g, "");
  const mapped = PROVISION_ALIAS_MAP[cleaned];
  if (!mapped) {
    throw new Error(
      `Unknown provision "${raw}". Expected one of: j1, j2, a, b, c (or 1313j1, 1313j2, 1313a, 1313b, 1313c).`
    );
  }
  return mapped;
}

export function normalizeHts8(raw) {
  const digits = String(raw || "").replace(/\D/g, "");
  if (digits.length < 8) return digits.padEnd(8, "0");
  return `${digits.slice(0, 4)}.${digits.slice(4, 6)}.${digits.slice(6, 8)}`;
}

export function isBasketOtherHts8(hts8) {
  const digits = String(hts8 || "").replace(/\D/g, "");
  return digits.length >= 8 && (digits.endsWith("90") || digits.endsWith("00"));
}

export function normalizeSku(raw) {
  return String(raw || "").trim().toUpperCase();
}

export function normalizeCountry(raw) {
  return String(raw || "").trim().toUpperCase().slice(0, 2);
}

export function formatCents(cents) {
  const safe = Number.isFinite(cents) ? Math.round(cents) : 0;
  const neg = safe < 0;
  const abs = Math.abs(safe);
  const dollars = Math.floor(abs / 100);
  const rem = abs % 100;
  return `${neg ? "-" : ""}$${dollars.toLocaleString("en-US")}.${String(rem).padStart(2, "0")}`;
}

export function formatCentsPlain(cents) {
  const safe = Number.isFinite(cents) ? Math.round(cents) : 0;
  const neg = safe < 0;
  const abs = Math.abs(safe);
  const dollars = Math.floor(abs / 100);
  const rem = abs % 100;
  return `${neg ? "-" : ""}${dollars}.${String(rem).padStart(2, "0")}`;
}

export function parseDollarsToCents(val) {
  if (typeof val === "number") {
    return Number.isFinite(val) ? Math.round(val * 100) : 0;
  }
  const cleaned = String(val || "")
    .replace(/[$,\s]/g, "")
    .trim();
  if (!cleaned) return 0;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? Math.round(parsed * 100) : 0;
}

export function isValidIsoDate(iso) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || "").trim());
  if (!match) return false;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

function parseIsoUtc(iso) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || "").trim());
  if (!match) return new Date(Date.UTC(2025, 0, 1));
  return new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  );
}

export function addYearsIso(isoDate, years) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(isoDate || "").trim());
  if (!match) return isoDate;
  const y = Number(match[1]) + years;
  const m = Number(match[2]);
  let d = Number(match[3]);
  // Leap day Feb 29 -> Feb 28 in non-leap year
  if (m === 2 && d === 29) {
    const isLeap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
    if (!isLeap) d = 28;
  }
  return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export function diffCalendarDays(fromIso, toIso) {
  const a = parseIsoUtc(fromIso).getTime();
  const b = parseIsoUtc(toIso).getTime();
  return Math.round((b - a) / 86_400_000);
}

export function classifyStatuteStatus(daysRemaining) {
  if (daysRemaining < 0) return "expired";
  if (daysRemaining <= 90) return "critical";
  if (daysRemaining <= 180) return "warning";
  return "safe";
}

function splitNetRefundBuckets(
  netTotalCents,
  mfnBaseCents,
  sec301BaseCents,
  mpfBaseCents
) {
  const rawTotal = mfnBaseCents + sec301BaseCents + mpfBaseCents;
  if (netTotalCents <= 0 || rawTotal <= 0) {
    return { mfn: 0, sec301: 0, mpf: 0 };
  }
  let mfn = Math.round((netTotalCents * mfnBaseCents) / rawTotal);
  let sec301 = Math.round((netTotalCents * sec301BaseCents) / rawTotal);
  let mpf = Math.round((netTotalCents * mpfBaseCents) / rawTotal);
  const diff = netTotalCents - (mfn + sec301 + mpf);
  if (diff !== 0) {
    // Assign rounding residual to the largest non-zero component so sum === netTotalCents exactly
    if (sec301BaseCents >= mfnBaseCents && sec301BaseCents >= mpfBaseCents) {
      sec301 += diff;
    } else if (mfnBaseCents >= mpfBaseCents) {
      mfn += diff;
    } else {
      mpf += diff;
    }
  }
  return { mfn, sec301, mpf };
}

function readCentsField(obj, centsKey, dollarKey) {
  if (obj[centsKey] !== undefined && obj[centsKey] !== null) {
    const n = Number(obj[centsKey]);
    return Number.isFinite(n) ? Math.round(n) : 0;
  }
  if (dollarKey && obj[dollarKey] !== undefined && obj[dollarKey] !== null) {
    return parseDollarsToCents(obj[dollarKey]);
  }
  return 0;
}

export function normalizeClaimInput(raw) {
  if (!raw || typeof raw !== "object") {
    throw new Error("Claim input must be a JSON object containing config, imports, and exports.");
  }
  const rawCfg = raw.config || {};
  const drawbackType = rawCfg.drawbackType
    ? resolveProvisionCode(rawCfg.drawbackType)
    : rawCfg.provision
      ? resolveProvisionCode(rawCfg.provision)
      : "1313j1";

  const config = {
    claimantName: String(rawCfg.claimantName || "US Importer Claimant"),
    importerOfRecordNumber: String(rawCfg.importerOfRecordNumber || "00-0000000-00"),
    drawbackType,
    filingDate: String(rawCfg.filingDate || rawCfg.asOf || DEFAULT_FILING_DATE),
    usmcaRestrictionEnabled:
      rawCfg.usmcaRestrictionEnabled !== undefined
        ? Boolean(rawCfg.usmcaRestrictionEnabled)
        : true,
  };

  const imports = Array.isArray(raw.imports)
    ? raw.imports.map((imp, idx) => ({
        id: String(imp.id || `imp-${idx + 1}`),
        entryNumber: String(imp.entryNumber || `IMP-${1001 + idx}`),
        lineNumber: Number(imp.lineNumber) || 1,
        importDate: String(imp.importDate || "2024-01-15"),
        htsCode: String(imp.htsCode || "0000.00.0000"),
        skuOrLotId: String(imp.skuOrLotId || ""),
        description: String(imp.description || "Imported Merchandise"),
        originCountry: normalizeCountry(imp.originCountry || "CN") || "CN",
        qtyImported: Math.max(0, Number(imp.qtyImported) || 0),
        unitValueCents: readCentsField(imp, "unitValueCents", "unitValue"),
        mfnDutyPaidCents: readCentsField(imp, "mfnDutyPaidCents", "mfnDuty"),
        sec301DutyPaidCents: readCentsField(imp, "sec301DutyPaidCents", "sec301"),
        mpfPaidCents: readCentsField(imp, "mpfPaidCents", "mpf"),
        sec232DutyPaidCents: readCentsField(imp, "sec232DutyPaidCents", "sec232"),
        adCvdDutyPaidCents: readCentsField(imp, "adCvdDutyPaidCents", "adcvd"),
      }))
    : [];

  const exportsList = Array.isArray(raw.exports)
    ? raw.exports.map((exp, idx) => ({
        id: String(exp.id || `exp-${idx + 1}`),
        aesItn: String(exp.aesItn || `X20260101000${idx + 1}`),
        bolNumber: String(exp.bolNumber || `BOL-${2001 + idx}`),
        exportDate: String(exp.exportDate || "2026-01-15"),
        htsCode: String(exp.htsCode || "0000.00.0000"),
        skuOrLotId: String(exp.skuOrLotId || ""),
        description: String(exp.description || "Exported Merchandise"),
        destCountry: normalizeCountry(exp.destCountry || "GB") || "GB",
        qtyExported: Math.max(0, Number(exp.qtyExported) || 0),
        exportUnitValueCents: readCentsField(
          exp,
          "exportUnitValueCents",
          "exportUnitValue"
        ),
        foreignDutyPaidCents: readCentsField(
          exp,
          "foreignDutyPaidCents",
          "foreignDuty"
        ),
        usmcaSameConditionUnused: Boolean(exp.usmcaSameConditionUnused),
        bomUnitsPerExportUnit: Math.max(
          0.01,
          Number(exp.bomUnitsPerExportUnit) || 1
        ),
      }))
    : [];

  return { config, imports, exports: exportsList };
}

export function calculateDutyDrawback(config, imports, exportsList) {
  const normalizedCode = resolveProvisionCode(config.drawbackType || "1313j1");
  const effectiveConfig = {
    ...config,
    drawbackType: normalizedCode,
    filingDate: config.filingDate || new Date().toISOString().slice(0, 10),
    usmcaRestrictionEnabled:
      config.usmcaRestrictionEnabled !== undefined
        ? Boolean(config.usmcaRestrictionEnabled)
        : true,
  };

  const provision = DRAWBACK_PROVISIONS[effectiveConfig.drawbackType];
  const { isSubstitution, isManufacturing, mpfEligible, lesserOfApplies } =
    provision;

  const filingDate = effectiveConfig.filingDate;

  // 1. Prepare import lots with 5-year statute classification & FIFO sort
  const workingLots = imports
    .map((line) => {
      const deadlineDate = addYearsIso(line.importDate, 5);
      const daysRemaining = diffCalendarDays(filingDate, deadlineDate);
      const status = classifyStatuteStatus(daysRemaining);
      return {
        line,
        hts8: normalizeHts8(line.htsCode),
        skuNorm: normalizeSku(line.skuOrLotId),
        deadlineDate,
        daysRemaining,
        status,
        remainingQty: Math.max(0, Number(line.qtyImported) || 0),
        allocatedQty: 0,
      };
    })
    .sort((a, b) => {
      const dateCmp = a.line.importDate.localeCompare(b.line.importDate);
      if (dateCmp !== 0) return dateCmp;
      const entryCmp = a.line.entryNumber.localeCompare(b.line.entryNumber);
      if (entryCmp !== 0) return entryCmp;
      return a.line.lineNumber - b.line.lineNumber;
    });

  // 2. Sort export shipments chronologically (FIFO export sequence)
  const sortedExports = [...exportsList].sort((a, b) => {
    const dateCmp = a.exportDate.localeCompare(b.exportDate);
    if (dateCmp !== 0) return dateCmp;
    return a.aesItn.localeCompare(b.aesItn);
  });

  const matches = [];
  const unmatchedExports = [];
  const warningsSet = new Set();
  let basketHtsWarningsCount = 0;

  let matchCounter = 1;

  for (const exp of sortedExports) {
    const expQty = Math.max(0, Number(exp.qtyExported) || 0);
    if (expQty <= 0) continue;

    const expHts8 = normalizeHts8(exp.htsCode);
    const expSku = normalizeSku(exp.skuOrLotId);
    const destCountry = normalizeCountry(exp.destCountry);
    const bomRatio = isManufacturing
      ? Math.max(0.01, Number(exp.bomUnitsPerExportUnit) || 1)
      : 1;
    const requiredImportQty = Math.round(expQty * bomRatio * 10000) / 10000;
    let remainingNeeded = requiredImportQty;
    let totalMatchedImportQty = 0;

    let sawExpiredMatch = false;
    let sawDateOrderMismatch = false;

    for (const lot of workingLots) {
      if (remainingNeeded <= 0.00001) break;

      const keyMatch = isSubstitution
        ? lot.hts8 === expHts8
        : lot.skuNorm !== "" && lot.skuNorm === expSku;

      if (!keyMatch) continue;

      if (lot.status === "expired") {
        sawExpiredMatch = true;
        continue;
      }

      // Direct ID requires export on or after import; substitution requires export <= import 5-year deadline
      if (!isSubstitution && exp.exportDate < lot.line.importDate) {
        sawDateOrderMismatch = true;
        continue;
      }
      if (isSubstitution && exp.exportDate > lot.deadlineDate) {
        sawExpiredMatch = true;
        continue;
      }

      if (lot.remainingQty <= 0.00001) continue;

      const allocImportQty =
        Math.round(Math.min(lot.remainingQty, remainingNeeded) * 10000) / 10000;
      const allocExportQty =
        Math.round((allocImportQty / bomRatio) * 10000) / 10000;

      lot.remainingQty =
        Math.round((lot.remainingQty - allocImportQty) * 10000) / 10000;
      lot.allocatedQty =
        Math.round((lot.allocatedQty + allocImportQty) * 10000) / 10000;
      remainingNeeded =
        Math.round((remainingNeeded - allocImportQty) * 10000) / 10000;
      totalMatchedImportQty =
        Math.round((totalMatchedImportQty + allocImportQty) * 10000) / 10000;

      const imp = lot.line;
      const denom = Math.max(1, imp.qtyImported);
      const allocatedMfnCents = Math.round(
        (imp.mfnDutyPaidCents * allocImportQty) / denom
      );
      const allocatedSec301Cents = Math.round(
        (imp.sec301DutyPaidCents * allocImportQty) / denom
      );
      const allocatedMpfCents = Math.round(
        (imp.mpfPaidCents * allocImportQty) / denom
      );
      const eligibleMpfCents = mpfEligible ? allocatedMpfCents : 0;
      const ineligibleMpfCents = mpfEligible ? 0 : allocatedMpfCents;
      const ineligibleSec232Cents = Math.round(
        (imp.sec232DutyPaidCents * allocImportQty) / denom
      );
      const ineligibleAdCvdCents = Math.round(
        (imp.adCvdDutyPaidCents * allocImportQty) / denom
      );

      const rawEligibleBaseCents =
        allocatedMfnCents + allocatedSec301Cents + eligibleMpfCents;

      const notes = [];

      // Basket "Other" HTS-8 informational check for §1313(j)(2)
      if (isSubstitution && isBasketOtherHts8(lot.hts8)) {
        basketHtsWarningsCount += 1;
        notes.push(
          `8-digit HTS ${lot.hts8} may be a basket 'Other' provision — verify 10-digit statistical match under 19 CFR 190.32(a).`
        );
      }

      // TFTEA Lesser-Of Rule (19 CFR 190.32(b)) for §1313(j)(2)
      let lesserOfApplied = false;
      let lesserOfReductionCents = 0;
      let cappedEligibleBaseCents = rawEligibleBaseCents;

      if (
        lesserOfApplies &&
        imp.unitValueCents > 0 &&
        exp.exportUnitValueCents < imp.unitValueCents
      ) {
        lesserOfApplied = true;
        cappedEligibleBaseCents = Math.round(
          (rawEligibleBaseCents * exp.exportUnitValueCents) / imp.unitValueCents
        );
        lesserOfReductionCents = rawEligibleBaseCents - cappedEligibleBaseCents;
        notes.push(
          `TFTEA Lesser-Of cap applied (19 CFR 190.32(b)): export unit value ${formatCents(
            exp.exportUnitValueCents
          )} < import unit value ${formatCents(imp.unitValueCents)}.`
        );
      }

      // Statutory 99% refund & 1% CBP retention
      const gross99RefundCents = Math.round((cappedEligibleBaseCents * 99) / 100);
      const cbp1PctRetentionCents = cappedEligibleBaseCents - gross99RefundCents;

      // USMCA (CA / MX) Restriction (19 CFR 182.44 vs 19 CFR 182.45 same-condition exception)
      const isUsmcaDest = destCountry === "CA" || destCountry === "MX";
      let usmcaAffected = false;
      let usmcaException18245 = false;
      let allocatedForeignDutyCents = 0;
      let usmcaCapReductionCents = 0;
      let netClaimableRefundCents = gross99RefundCents;

      if (effectiveConfig.usmcaRestrictionEnabled && isUsmcaDest) {
        const eligibleForSameCondition18245 =
          (effectiveConfig.drawbackType === "1313j1" ||
            effectiveConfig.drawbackType === "1313c") &&
          Boolean(exp.usmcaSameConditionUnused);

        if (eligibleForSameCondition18245) {
          usmcaException18245 = true;
          notes.push(
            `USMCA Same-Condition Unused Exception (19 CFR 182.45) to ${destCountry}: full 99% refund preserved.`
          );
        } else {
          usmcaAffected = true;
          allocatedForeignDutyCents = Math.round(
            (Math.max(0, exp.foreignDutyPaidCents) * allocExportQty) / expQty
          );
          netClaimableRefundCents = Math.min(
            gross99RefundCents,
            allocatedForeignDutyCents
          );
          usmcaCapReductionCents = gross99RefundCents - netClaimableRefundCents;
          notes.push(
            `USMCA Restriction (19 CFR 182.44) for ${destCountry}: capped at lesser of US 99% drawback (${formatCents(
              gross99RefundCents
            )}) vs. ${destCountry} duty paid (${formatCents(
              allocatedForeignDutyCents
            )}).`
          );
        }
      }

      if (ineligibleMpfCents > 0) {
        notes.push(
          `MPF (${formatCents(ineligibleMpfCents)}) excluded under 19 CFR 190.3(a) manufacturing drawback rules.`
        );
      }
      if (ineligibleSec232Cents > 0) {
        notes.push(
          `Section 232 Steel/Aluminum duty (${formatCents(
            ineligibleSec232Cents
          )}) strictly ineligible (0%).`
        );
      }
      if (ineligibleAdCvdCents > 0) {
        notes.push(
          `AD/CVD duty (${formatCents(ineligibleAdCvdCents)}) strictly ineligible (0%).`
        );
      }

      const buckets = splitNetRefundBuckets(
        netClaimableRefundCents,
        allocatedMfnCents,
        allocatedSec301Cents,
        eligibleMpfCents
      );

      matches.push({
        matchId: `M-${String(matchCounter++).padStart(3, "0")}`,
        importLineId: imp.id,
        exportLineId: exp.id,
        entryNumber: imp.entryNumber,
        entryLineNumber: imp.lineNumber,
        importDate: imp.importDate,
        statuteDeadlineDate: lot.deadlineDate,
        daysToStatute: lot.daysRemaining,
        hts8: lot.hts8,
        skuOrLotId: imp.skuOrLotId,
        description: imp.description,
        aesItn: exp.aesItn,
        bolNumber: exp.bolNumber,
        exportDate: exp.exportDate,
        destCountry,
        matchedImportQty: allocImportQty,
        matchedExportQty: allocExportQty,
        bomRatio,
        importUnitValueCents: imp.unitValueCents,
        exportUnitValueCents: exp.exportUnitValueCents,
        allocatedMfnCents,
        allocatedSec301Cents,
        allocatedMpfCents,
        eligibleMpfCents,
        ineligibleMpfCents,
        ineligibleSec232Cents,
        ineligibleAdCvdCents,
        rawEligibleBaseCents,
        lesserOfApplied,
        lesserOfReductionCents,
        cappedEligibleBaseCents,
        gross99RefundCents,
        cbp1PctRetentionCents,
        usmcaAffected,
        usmcaException18245,
        allocatedForeignDutyCents,
        usmcaCapReductionCents,
        netClaimableRefundCents,
        netRefundMfnCents: buckets.mfn,
        netRefundSec301Cents: buckets.sec301,
        netRefundMpfCents: buckets.mpf,
        notes,
      });
    }

    if (remainingNeeded > 0.00001) {
      let reason = isSubstitution
        ? `Insufficient unexpired import inventory matching 8-digit HTS ${expHts8}.`
        : `Insufficient unexpired import inventory matching SKU/Lot ${expSku || "(blank)"}.`;
      if (sawExpiredMatch && totalMatchedImportQty === 0) {
        reason =
          "Matching CBP Form 7501 entries have expired past the 5-year TFTEA statute (19 U.S.C. §1313(r)(1)).";
      } else if (sawDateOrderMismatch && totalMatchedImportQty === 0) {
        reason =
          "Export date precedes available direct-identification import entry date.";
      }
      unmatchedExports.push({
        exportLineId: exp.id,
        aesItn: exp.aesItn,
        exportDate: exp.exportDate,
        hts8: expHts8,
        skuOrLotId: exp.skuOrLotId,
        destCountry,
        qtyExported: expQty,
        requiredImportQty,
        matchedImportQty: totalMatchedImportQty,
        unmatchedImportQty: remainingNeeded,
        reason,
      });
    }
  }

  // 3. Build 5-Year Statute & Remaining Inventory Balance Schedule
  const statuteSchedule = workingLots.map((lot) => {
    const imp = lot.line;
    const totalDutyPaidCents =
      imp.mfnDutyPaidCents +
      imp.sec301DutyPaidCents +
      imp.mpfPaidCents +
      imp.sec232DutyPaidCents +
      imp.adCvdDutyPaidCents;
    const eligibleDutyPaidCents =
      imp.mfnDutyPaidCents +
      imp.sec301DutyPaidCents +
      (mpfEligible ? imp.mpfPaidCents : 0);
    const denom = Math.max(1, imp.qtyImported);
    const remainingEligibleDutyCents =
      lot.status === "expired"
        ? 0
        : Math.round((eligibleDutyPaidCents * lot.remainingQty) / denom);
    const forfeitedExpiredDutyCents =
      lot.status === "expired"
        ? Math.round((eligibleDutyPaidCents * 99) / 100)
        : 0;

    return {
      importLineId: imp.id,
      entryNumber: imp.entryNumber,
      lineNumber: imp.lineNumber,
      importDate: imp.importDate,
      hts8: lot.hts8,
      skuOrLotId: imp.skuOrLotId,
      description: imp.description,
      originCountry: normalizeCountry(imp.originCountry),
      deadlineDate: lot.deadlineDate,
      daysRemaining: lot.daysRemaining,
      status: lot.status,
      qtyImported: imp.qtyImported,
      qtyAllocated: lot.allocatedQty,
      qtyRemaining: lot.remainingQty,
      totalDutyPaidCents,
      eligibleDutyPaidCents,
      remainingEligibleDutyCents,
      forfeitedExpiredDutyCents,
      ineligibleSec232Cents: imp.sec232DutyPaidCents,
      ineligibleAdCvdCents: imp.adCvdDutyPaidCents,
      ineligibleMpfCents: mpfEligible ? 0 : imp.mpfPaidCents,
    };
  });

  // 4. Aggregate Totals
  const totalDutyPaidOnImportsCents = statuteSchedule.reduce(
    (s, r) => s + r.totalDutyPaidCents,
    0
  );
  const matchedRawEligibleBaseCents = matches.reduce(
    (s, m) => s + m.rawEligibleBaseCents,
    0
  );
  const matchedMfnBaseCents = matches.reduce(
    (s, m) => s + m.allocatedMfnCents,
    0
  );
  const matchedSec301BaseCents = matches.reduce(
    (s, m) => s + m.allocatedSec301Cents,
    0
  );
  const matchedEligibleMpfBaseCents = matches.reduce(
    (s, m) => s + m.eligibleMpfCents,
    0
  );
  const lesserOfReductionCents = matches.reduce(
    (s, m) => s + m.lesserOfReductionCents,
    0
  );
  const cappedEligibleBaseCents = matches.reduce(
    (s, m) => s + m.cappedEligibleBaseCents,
    0
  );
  const gross99RefundCents = matches.reduce(
    (s, m) => s + m.gross99RefundCents,
    0
  );
  const cbp1PctRetentionCents = matches.reduce(
    (s, m) => s + m.cbp1PctRetentionCents,
    0
  );
  const usmcaCapReductionCents = matches.reduce(
    (s, m) => s + m.usmcaCapReductionCents,
    0
  );
  const netClaimableRefundCents = matches.reduce(
    (s, m) => s + m.netClaimableRefundCents,
    0
  );
  const netRefundMfnCents = matches.reduce((s, m) => s + m.netRefundMfnCents, 0);
  const netRefundSec301Cents = matches.reduce(
    (s, m) => s + m.netRefundSec301Cents,
    0
  );
  const netRefundMpfCents = matches.reduce((s, m) => s + m.netRefundMpfCents, 0);

  const ineligibleSec232TotalCents = statuteSchedule.reduce(
    (s, r) => s + r.ineligibleSec232Cents,
    0
  );
  const ineligibleAdCvdTotalCents = statuteSchedule.reduce(
    (s, r) => s + r.ineligibleAdCvdCents,
    0
  );
  const ineligibleMpfTotalCents = statuteSchedule.reduce(
    (s, r) => s + r.ineligibleMpfCents,
    0
  );
  const forfeitedExpiredDutyCents = statuteSchedule.reduce(
    (s, r) => s + r.forfeitedExpiredDutyCents,
    0
  );
  const remainingUnallocatedDutyCents = statuteSchedule.reduce(
    (s, r) => s + r.remainingEligibleDutyCents,
    0
  );

  const expiredEntriesCount = statuteSchedule.filter(
    (r) => r.status === "expired"
  ).length;
  const criticalEntriesCount = statuteSchedule.filter(
    (r) => r.status === "critical"
  ).length;
  const warningEntriesCount = statuteSchedule.filter(
    (r) => r.status === "warning"
  ).length;

  // 5. Build Ineligible Duties & Caps Audit Table
  const ineligibleAudit = [
    {
      category: "Section 232 Steel & Aluminum Tariffs (Ineligible 0%)",
      citation: "Presidential Proclamations 9704/9705; 19 U.S.C. §1313",
      amountCents: ineligibleSec232TotalCents,
      affectedEntries: statuteSchedule.filter((r) => r.ineligibleSec232Cents > 0)
        .length,
      explanation:
        "Section 232 duties on steel and aluminum are statutorily excluded from US duty drawback (0% refundable).",
    },
    {
      category: "Antidumping & Countervailing Duties — AD/CVD (Ineligible 0%)",
      citation: "19 U.S.C. §1313; 19 CFR 190.3(b)",
      amountCents: ineligibleAdCvdTotalCents,
      affectedEntries: statuteSchedule.filter((r) => r.ineligibleAdCvdCents > 0)
        .length,
      explanation:
        "AD/CVD duties cannot be recovered under any US drawback provision and are automatically excluded from claimable totals.",
    },
    {
      category: "Manufacturing Drawback MPF Exclusion (Ineligible 0%)",
      citation: "19 U.S.C. §1313(a)/(b); 19 CFR 190.3(a)",
      amountCents: ineligibleMpfTotalCents,
      affectedEntries: statuteSchedule.filter((r) => r.ineligibleMpfCents > 0)
        .length,
      explanation: isManufacturing
        ? "Merchandise Processing Fee (MPF) is ineligible (0%) on manufacturing drawback (§1313(a)/(b)); MPF is only claimable on unused (§1313(j)) or rejected (§1313(c)) claims."
        : "MPF is ELIGIBLE (99%) under the selected unused/rejected provision — $0.00 excluded.",
    },
    {
      category: "Expired 5-Year TFTEA Statute Forfeitures",
      citation: "19 U.S.C. §1313(r)(1); 19 CFR 190.51(e)",
      amountCents: forfeitedExpiredDutyCents,
      affectedEntries: expiredEntriesCount,
      explanation:
        "Import entries older than 5 years as of the filing date are statutorily barred and excluded from FIFO matching.",
    },
    {
      category: "TFTEA Lesser-Of Unit Value Cap Reductions",
      citation: "19 U.S.C. §1313(l); 19 CFR 190.32(b)",
      amountCents: lesserOfReductionCents,
      affectedEntries: matches.filter((m) => m.lesserOfApplied).length,
      explanation:
        "For §1313(j)(2) 8-digit HTSUS substitution, drawback is capped when exported merchandise unit value is lower than imported unit value.",
    },
    {
      category: "USMCA (Canada / Mexico) Lesser-Of Duty Cap",
      citation: "19 CFR 182.44 (Exception: 19 CFR 182.45)",
      amountCents: usmcaCapReductionCents,
      affectedEntries: matches.filter((m) => m.usmcaCapReductionCents > 0)
        .length,
      explanation:
        "Exports to Canada or Mexico under manufacturing or substitution claims are capped at the lesser of US duty paid vs. CA/MX duty paid.",
    },
    {
      category: "Statutory 1% CBP Drawback Retention",
      citation: "19 U.S.C. §1313",
      amountCents: cbp1PctRetentionCents,
      affectedEntries: matches.length,
      explanation:
        "CBP retains 1% of eligible duties and fees; the maximum statutory drawback recovery is 99%.",
    },
  ];

  // 6. Balanced Accounting Refund Journal Entry (strictly $0.00 variance)
  const journalEntry = [];
  if (netClaimableRefundCents > 0) {
    journalEntry.push({
      accountCode: "1240",
      accountName: "CBP Duty Drawback Receivable",
      debitCents: netClaimableRefundCents,
      creditCents: 0,
      memo: `${provision.shortLabel} — Claimable 99% Refund (${matches.length} FIFO match rows)`,
    });
    if (netRefundMfnCents > 0) {
      journalEntry.push({
        accountCode: "5190",
        accountName: "Duty Drawback Recovery — MFN Base Duty (COGS Offset)",
        debitCents: 0,
        creditCents: netRefundMfnCents,
        memo: "Column 1 MFN duty recovery (ASC 330 COGS reduction)",
      });
    }
    if (netRefundSec301Cents > 0) {
      journalEntry.push({
        accountCode: "5192",
        accountName: "Duty Drawback Recovery — Section 301 Tariff (COGS Offset)",
        debitCents: 0,
        creditCents: netRefundSec301Cents,
        memo: "Eligible Section 301 tariff 99% drawback recovery",
      });
    }
    if (netRefundMpfCents > 0) {
      journalEntry.push({
        accountCode: "5194",
        accountName: "Duty Drawback Recovery — Eligible MPF (COGS Offset)",
        debitCents: 0,
        creditCents: netRefundMpfCents,
        memo: "Eligible Merchandise Processing Fee 99% recovery (§1313(j)/(c))",
      });
    }
  }

  const jeTotalDebitCents = journalEntry.reduce((s, l) => s + l.debitCents, 0);
  const jeTotalCreditCents = journalEntry.reduce(
    (s, l) => s + l.creditCents,
    0
  );
  const jeVarianceCents = jeTotalDebitCents - jeTotalCreditCents;

  // 7. Executive Audit Warnings
  if (expiredEntriesCount > 0) {
    warningsSet.add(
      `${expiredEntriesCount} CBP Form 7501 entry line(s) expired past the 5-year TFTEA deadline and were excluded (${formatCents(
        forfeitedExpiredDutyCents
      )} potential refund forfeited).`
    );
  }
  if (criticalEntriesCount > 0) {
    warningsSet.add(
      `${criticalEntriesCount} entry line(s) expire within 90 days of ${filingDate} — file ACE CBP Form 7551 urgently to preserve refund.`
    );
  }
  if (ineligibleSec232TotalCents > 0) {
    warningsSet.add(
      `Excluded ${formatCents(
        ineligibleSec232TotalCents
      )} in Section 232 Steel/Aluminum duties (0% eligible under CBP law).`
    );
  }
  if (ineligibleAdCvdTotalCents > 0) {
    warningsSet.add(
      `Excluded ${formatCents(
        ineligibleAdCvdTotalCents
      )} in AD/CVD Antidumping/Countervailing duties (0% eligible).`
    );
  }
  if (ineligibleMpfTotalCents > 0) {
    warningsSet.add(
      `Excluded ${formatCents(
        ineligibleMpfTotalCents
      )} in MPF because manufacturing drawback (${provision.statute}) does not allow MPF recovery.`
    );
  }
  if (lesserOfReductionCents > 0) {
    warningsSet.add(
      `TFTEA Lesser-Of Rule (19 CFR 190.32(b)) reduced claimable base by ${formatCents(
        lesserOfReductionCents
      )} where export unit value was below import customs value.`
    );
  }
  if (usmcaCapReductionCents > 0) {
    warningsSet.add(
      `USMCA 19 CFR 182.44 restriction reduced CA/MX drawback by ${formatCents(
        usmcaCapReductionCents
      )} based on foreign customs duties paid.`
    );
  }
  if (basketHtsWarningsCount > 0) {
    warningsSet.add(
      `${basketHtsWarningsCount} substitution match(es) use an 8-digit HTS ending in '00'/'90' — confirm whether CBP 'Other' 10-digit substitution rule applies.`
    );
  }
  if (unmatchedExports.length > 0) {
    warningsSet.add(
      `${unmatchedExports.length} export shipment(s) have unmatched quantities requiring additional Form 7501 import entries.`
    );
  }

  return {
    config: effectiveConfig,
    provision,
    isSubstitution,
    isManufacturing,
    mpfEligible,
    matches,
    statuteSchedule,
    unmatchedExports,
    ineligibleAudit,
    journalEntry,
    jeTotalDebitCents,
    jeTotalCreditCents,
    jeVarianceCents,
    totals: {
      totalImportLines: imports.length,
      totalExportLines: exportsList.length,
      matchedRowsCount: matches.length,
      totalDutyPaidOnImportsCents,
      matchedRawEligibleBaseCents,
      matchedMfnBaseCents,
      matchedSec301BaseCents,
      matchedEligibleMpfBaseCents,
      lesserOfReductionCents,
      cappedEligibleBaseCents,
      gross99RefundCents,
      cbp1PctRetentionCents,
      usmcaCapReductionCents,
      netClaimableRefundCents,
      netRefundMfnCents,
      netRefundSec301Cents,
      netRefundMpfCents,
      ineligibleSec232TotalCents,
      ineligibleAdCvdTotalCents,
      ineligibleMpfTotalCents,
      forfeitedExpiredDutyCents,
      remainingUnallocatedDutyCents,
      expiredEntriesCount,
      criticalEntriesCount,
      warningEntriesCount,
      basketHtsWarningsCount,
    },
    warnings: Array.from(warningsSet),
  };
}

// ============================================================================
// ROBUST OFFLINE CSV PARSERS (CBP Form 7501 Imports, AES Exports & Combined)
// ============================================================================

export function parseCsvMatrix(raw) {
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;
  const text = String(raw || "").replace(/^\uFEFF/, "");

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field.trim());
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }
  row.push(field.trim());
  if (row.some((cell) => cell.length > 0)) rows.push(row);
  return rows;
}

function findColIdx(headers, candidates) {
  const normalized = headers.map((h) =>
    h.toLowerCase().replace(/[^a-z0-9]/g, "")
  );
  for (const cand of candidates) {
    const idx = normalized.findIndex((h) => h === cand || h.includes(cand));
    if (idx !== -1) return idx;
  }
  return -1;
}

export function parseImportsCsv(csvText) {
  const matrix = parseCsvMatrix(csvText);
  if (matrix.length < 2) return [];
  const headers = matrix[0];

  const cEntry = findColIdx(headers, ["entrynumber", "entryno", "entry", "7501"]);
  const cLine = findColIdx(headers, ["linenumber", "lineno", "line"]);
  const cDate = findColIdx(headers, ["importdate", "entrydate", "date"]);
  const cHts = findColIdx(headers, ["htscode", "htsus", "hts"]);
  const cSku = findColIdx(headers, ["skuorlotid", "sku", "lot", "partnumber"]);
  const cDesc = findColIdx(headers, ["description", "desc", "item", "product"]);
  const cOrig = findColIdx(headers, ["origincountry", "origin", "coo", "country"]);
  const cQty = findColIdx(headers, ["qtyimported", "quantity", "qty"]);
  const cUnit = findColIdx(headers, ["unitvalue", "enteredvalue", "unitprice"]);
  const cMfn = findColIdx(headers, ["mfnduty", "baseduty", "duty"]);
  const c301 = findColIdx(headers, ["sec301", "section301", "301"]);
  const cMpf = findColIdx(headers, ["mpf", "processingfee"]);
  const c232 = findColIdx(headers, ["sec232", "section232", "232"]);
  const cAdcvd = findColIdx(headers, ["adcvd", "antidumping", "cvd"]);

  const out = [];
  for (let i = 1; i < matrix.length; i++) {
    const r = matrix[i];
    const get = (idx, fallback = "") =>
      idx >= 0 && idx < r.length ? r[idx] : fallback;
    const qty = Number(get(cQty, "0").replace(/,/g, "")) || 0;
    if (qty <= 0) continue;

    out.push({
      id: `imp-csv-${i}`,
      entryNumber: get(cEntry, `IMP-${1000 + i}`),
      lineNumber: Number(get(cLine, "1")) || 1,
      importDate: get(cDate, "2024-01-15"),
      htsCode: get(cHts, "8517.62.0090"),
      skuOrLotId: get(cSku, `SKU-${i}`),
      description: get(cDesc, "Imported Merchandise"),
      originCountry: normalizeCountry(get(cOrig, "CN")) || "CN",
      qtyImported: qty,
      unitValueCents: parseDollarsToCents(get(cUnit, "0")),
      mfnDutyPaidCents: parseDollarsToCents(get(cMfn, "0")),
      sec301DutyPaidCents: parseDollarsToCents(get(c301, "0")),
      mpfPaidCents: parseDollarsToCents(get(cMpf, "0")),
      sec232DutyPaidCents: parseDollarsToCents(get(c232, "0")),
      adCvdDutyPaidCents: parseDollarsToCents(get(cAdcvd, "0")),
    });
  }
  return out;
}

export function parseExportsCsv(csvText) {
  const matrix = parseCsvMatrix(csvText);
  if (matrix.length < 2) return [];
  const headers = matrix[0];

  const cItn = findColIdx(headers, ["aesitn", "itn", "aes"]);
  const cBol = findColIdx(headers, ["bolnumber", "bol", "awb", "waybill"]);
  const cDate = findColIdx(headers, ["exportdate", "shipdate", "date"]);
  const cHts = findColIdx(headers, ["htscode", "htsus", "hts", "scheduleb"]);
  const cSku = findColIdx(headers, ["skuorlotid", "sku", "lot", "partnumber"]);
  const cDesc = findColIdx(headers, ["description", "desc", "item", "product"]);
  const cDest = findColIdx(headers, ["destcountry", "destination", "dest", "country"]);
  const cQty = findColIdx(headers, ["qtyexported", "quantity", "qty"]);
  const cUnit = findColIdx(headers, ["exportunitvalue", "unitvalue", "unitprice"]);
  const cForeign = findColIdx(headers, ["foreignduty", "camxduty", "usmcaduty"]);
  const cSameCond = findColIdx(headers, ["samecondition", "18245", "unused"]);
  const cBom = findColIdx(headers, ["bomunits", "bomratio", "bom"]);

  const out = [];
  for (let i = 1; i < matrix.length; i++) {
    const r = matrix[i];
    const get = (idx, fallback = "") =>
      idx >= 0 && idx < r.length ? r[idx] : fallback;
    const qty = Number(get(cQty, "0").replace(/,/g, "")) || 0;
    if (qty <= 0) continue;

    const rawSame = get(cSameCond, "false").toLowerCase();
    const sameCond = rawSame === "true" || rawSame === "yes" || rawSame === "1";

    out.push({
      id: `exp-csv-${i}`,
      aesItn: get(cItn, `X20260115000${i}`),
      bolNumber: get(cBol, `BOL-${2000 + i}`),
      exportDate: get(cDate, "2025-11-15"),
      htsCode: get(cHts, "8517.62.0090"),
      skuOrLotId: get(cSku, `SKU-${i}`),
      description: get(cDesc, "Exported Merchandise"),
      destCountry: normalizeCountry(get(cDest, "GB")) || "GB",
      qtyExported: qty,
      exportUnitValueCents: parseDollarsToCents(get(cUnit, "0")),
      foreignDutyPaidCents: parseDollarsToCents(get(cForeign, "0")),
      usmcaSameConditionUnused: sameCond,
      bomUnitsPerExportUnit: Math.max(
        0.01,
        Number(get(cBom, "1").replace(/,/g, "")) || 1
      ),
    });
  }
  return out;
}

/**
 * Parse a combined CSV containing a `recordType` / `type` / `side` column
 * with values `import` (or `7501`) and `export` (or `aes`).
 * Also gracefully parses single-sided import CSVs or export CSVs.
 */
export function parseCombinedCsv(csvText) {
  const matrix = parseCsvMatrix(csvText);
  if (matrix.length < 2) {
    return { imports: [], exports: [] };
  }
  const headers = matrix[0];
  const cType = findColIdx(headers, ["recordtype", "rowtype", "side", "type"]);

  if (cType === -1) {
    const hasItn = findColIdx(headers, ["aesitn", "itn", "destcountry"]) !== -1;
    const hasEntry = findColIdx(headers, ["entrynumber", "mfnduty", "sec301"]) !== -1;
    if (hasItn && !hasEntry) {
      return { imports: [], exports: parseExportsCsv(csvText) };
    }
    return { imports: parseImportsCsv(csvText), exports: [] };
  }

  const impRows = [headers];
  const expRows = [headers];

  for (let i = 1; i < matrix.length; i++) {
    const r = matrix[i];
    const tag = String(r[cType] || "").trim().toLowerCase();
    if (tag.startsWith("imp") || tag === "7501" || tag === "in") {
      impRows.push(r);
    } else if (tag.startsWith("exp") || tag === "aes" || tag === "out") {
      expRows.push(r);
    }
  }

  const serialize = (rows) =>
    rows
      .map((r) =>
        r
          .map((cell) =>
            /[",\n\r]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell
          )
          .join(",")
      )
      .join("\n");

  const imports = impRows.length > 1 ? parseImportsCsv(serialize(impRows)) : [];
  const exportsList = expRows.length > 1 ? parseExportsCsv(serialize(expRows)) : [];
  return { imports, exports: exportsList };
}

// ============================================================================
// BUILT-IN SYNTHETIC PRESET SCENARIOS (4 Realistic US Importer Cases)
// ============================================================================

export const PRESET_SCENARIOS = [
  {
    id: "electronics_sec301",
    alias: "electronics",
    name: "US Electronics Importer — Section 301 Re-Exports (~$84K Refund)",
    shortLabel: "Electronics Sec 301 ($84K)",
    badge: "§1313(j)(1) Direct Unused",
    summary:
      "US distributor importing Chinese networking & power hardware subject to 25% Section 301 List 3 tariffs and re-exporting unused inventory to UK, Germany, Australia & Japan. Demonstrates 99% MFN + Sec 301 + MPF recovery, Section 232 exclusion, a <60-day critical statute alert, and 1 expired entry exclusion.",
    config: {
      claimantName: "Pacific Grid Electronics Corp.",
      importerOfRecordNumber: "47-3829104-00",
      drawbackType: "1313j1",
      filingDate: DEFAULT_FILING_DATE,
      usmcaRestrictionEnabled: true,
    },
    imports: [
      {
        id: "el-imp-expired",
        entryNumber: "ABC-0984120-2",
        lineNumber: 1,
        importDate: "2021-10-12",
        htsCode: "8517.62.0090",
        skuOrLotId: "SW-48G-PRO",
        description: "48-Port Managed PoE Network Switch (Expired Lot)",
        originCountry: "CN",
        qtyImported: 120,
        unitValueCents: 31000,
        mfnDutyPaidCents: 0,
        sec301DutyPaidCents: 930000,
        mpfPaidCents: 12887,
        sec232DutyPaidCents: 0,
        adCvdDutyPaidCents: 0,
      },
      {
        id: "el-imp-1",
        entryNumber: "ABC-1048291-4",
        lineNumber: 1,
        importDate: "2022-01-20",
        htsCode: "8517.62.0090",
        skuOrLotId: "SW-48G-PRO",
        description: "48-Port Managed PoE Network Switch",
        originCountry: "CN",
        qtyImported: 400,
        unitValueCents: 32000,
        mfnDutyPaidCents: 0,
        sec301DutyPaidCents: 3200000,
        mpfPaidCents: 44339,
        sec232DutyPaidCents: 0,
        adCvdDutyPaidCents: 0,
      },
      {
        id: "el-imp-2",
        entryNumber: "ABC-1182044-8",
        lineNumber: 1,
        importDate: "2023-05-14",
        htsCode: "8504.40.9580",
        skuOrLotId: "INV-5KW-HYB",
        description: "5kW Hybrid Power Inverter Module",
        originCountry: "CN",
        qtyImported: 350,
        unitValueCents: 48000,
        mfnDutyPaidCents: 252000,
        sec301DutyPaidCents: 4200000,
        mpfPaidCents: 58195,
        sec232DutyPaidCents: 420000,
        adCvdDutyPaidCents: 0,
      },
      {
        id: "el-imp-3",
        entryNumber: "ABC-1290411-1",
        lineNumber: 2,
        importDate: "2024-08-22",
        htsCode: "8471.50.0150",
        skuOrLotId: "EDGE-AI-N4",
        description: "Industrial Edge Compute Node (Fanless)",
        originCountry: "CN",
        qtyImported: 300,
        unitValueCents: 55000,
        mfnDutyPaidCents: 0,
        sec301DutyPaidCents: 4125000,
        mpfPaidCents: 57156,
        sec232DutyPaidCents: 0,
        adCvdDutyPaidCents: 0,
      },
      {
        id: "el-imp-4",
        entryNumber: "ABC-1312809-6",
        lineNumber: 1,
        importDate: "2025-02-10",
        htsCode: "8517.62.0090",
        skuOrLotId: "SW-48G-PRO",
        description: "48-Port Managed PoE Network Switch (Batch B)",
        originCountry: "CN",
        qtyImported: 250,
        unitValueCents: 33000,
        mfnDutyPaidCents: 0,
        sec301DutyPaidCents: 2062500,
        mpfPaidCents: 28578,
        sec232DutyPaidCents: 0,
        adCvdDutyPaidCents: 0,
      },
    ],
    exports: [
      {
        id: "el-exp-1",
        aesItn: "X20250914883210",
        bolNumber: "MAEU-8841209",
        exportDate: "2025-09-14",
        htsCode: "8517.62.0090",
        skuOrLotId: "SW-48G-PRO",
        description: "48-Port Managed PoE Network Switch",
        destCountry: "GB",
        qtyExported: 450,
        exportUnitValueCents: 36500,
        foreignDutyPaidCents: 0,
        usmcaSameConditionUnused: false,
        bomUnitsPerExportUnit: 1,
      },
      {
        id: "el-exp-2",
        aesItn: "X20260122994102",
        bolNumber: "HLAG-5520194",
        exportDate: "2026-01-22",
        htsCode: "8504.40.9580",
        skuOrLotId: "INV-5KW-HYB",
        description: "5kW Hybrid Power Inverter Module",
        destCountry: "DE",
        qtyExported: 260,
        exportUnitValueCents: 52500,
        foreignDutyPaidCents: 0,
        usmcaSameConditionUnused: false,
        bomUnitsPerExportUnit: 1,
      },
      {
        id: "el-exp-3",
        aesItn: "X20260618771245",
        bolNumber: "QANT-7731902",
        exportDate: "2026-06-18",
        htsCode: "8471.50.0150",
        skuOrLotId: "EDGE-AI-N4",
        description: "Industrial Edge Compute Node (Fanless)",
        destCountry: "AU",
        qtyExported: 110,
        exportUnitValueCents: 61000,
        foreignDutyPaidCents: 0,
        usmcaSameConditionUnused: false,
        bomUnitsPerExportUnit: 1,
      },
    ],
  },
  {
    id: "apparel_substitution",
    alias: "apparel",
    name: "Apparel Brand — Returns & Surplus Exports (§1313(j)(2) Lesser-Of)",
    shortLabel: "Apparel §1313(j)(2) Sub",
    badge: "8-Digit HTS + Lesser-Of Cap",
    summary:
      "Omnichannel apparel & footwear brand exporting seasonal overstock & returned units under TFTEA 8-digit HTSUS substitution. Demonstrates FIFO 8-digit matching across different SKUs and the statutory TFTEA Lesser-Of Unit Value Cap (19 CFR 190.32(b)) on off-price liquidation exports.",
    config: {
      claimantName: "Harbor & Loom Apparel Group LLC",
      importerOfRecordNumber: "82-1940582-00",
      drawbackType: "1313j2",
      filingDate: DEFAULT_FILING_DATE,
      usmcaRestrictionEnabled: true,
    },
    imports: [
      {
        id: "ap-imp-1",
        entryNumber: "D88-4402191-7",
        lineNumber: 1,
        importDate: "2023-03-11",
        htsCode: "6110.20.2079",
        skuOrLotId: "COT-SWTR-SS23",
        description: "Men's Cotton Knit Crewneck Pullover (Spring Line)",
        originCountry: "CN",
        qtyImported: 5000,
        unitValueCents: 2400,
        mfnDutyPaidCents: 1980000,
        sec301DutyPaidCents: 900000,
        mpfPaidCents: 41568,
        sec232DutyPaidCents: 0,
        adCvdDutyPaidCents: 0,
      },
      {
        id: "ap-imp-2",
        entryNumber: "D88-5190822-3",
        lineNumber: 2,
        importDate: "2024-01-19",
        htsCode: "6203.42.4516",
        skuOrLotId: "CHINO-SLIM-24",
        description: "Men's Cotton Twill Chinos (Retail Collection)",
        originCountry: "VN",
        qtyImported: 4000,
        unitValueCents: 2800,
        mfnDutyPaidCents: 1859200,
        sec301DutyPaidCents: 0,
        mpfPaidCents: 38797,
        sec232DutyPaidCents: 0,
        adCvdDutyPaidCents: 0,
      },
      {
        id: "ap-imp-3",
        entryNumber: "D88-6021145-9",
        lineNumber: 1,
        importDate: "2024-09-08",
        htsCode: "6404.11.9020",
        skuOrLotId: "RUN-PRO-V3",
        description: "Athletic Textile-Upper Running Shoes",
        originCountry: "CN",
        qtyImported: 2500,
        unitValueCents: 3600,
        mfnDutyPaidCents: 1800000,
        sec301DutyPaidCents: 675000,
        mpfPaidCents: 31176,
        sec232DutyPaidCents: 0,
        adCvdDutyPaidCents: 0,
      },
    ],
    exports: [
      {
        id: "ap-exp-1",
        aesItn: "X20251104210944",
        bolNumber: "CMAU-3310821",
        exportDate: "2025-11-04",
        htsCode: "6110.20.2069",
        skuOrLotId: "COT-SWTR-LIQ",
        description: "Cotton Knit Pullovers — Off-Price Export Liquidation",
        destCountry: "GB",
        qtyExported: 3200,
        exportUnitValueCents: 1500,
        foreignDutyPaidCents: 0,
        usmcaSameConditionUnused: false,
        bomUnitsPerExportUnit: 1,
      },
      {
        id: "ap-exp-2",
        aesItn: "X20260318554012",
        bolNumber: "MSCU-9921045",
        exportDate: "2026-03-18",
        htsCode: "6203.42.4551",
        skuOrLotId: "CHINO-EU-WHL",
        description: "Men's Cotton Twill Chinos — EU Wholesale Shipment",
        destCountry: "NL",
        qtyExported: 2800,
        exportUnitValueCents: 3400,
        foreignDutyPaidCents: 0,
        usmcaSameConditionUnused: false,
        bomUnitsPerExportUnit: 1,
      },
      {
        id: "ap-exp-3",
        aesItn: "X20260729119204",
        bolNumber: "DHL-88401192",
        exportDate: "2026-07-29",
        htsCode: "6404.11.9050",
        skuOrLotId: "RUN-PRO-RET",
        description: "Athletic Running Shoes — E-Commerce Surplus Export",
        destCountry: "JP",
        qtyExported: 1600,
        exportUnitValueCents: 2700,
        foreignDutyPaidCents: 0,
        usmcaSameConditionUnused: false,
        bomUnitsPerExportUnit: 1,
      },
    ],
  },
  {
    id: "manufacturing_bom",
    alias: "mfg",
    name: "US Manufacturer — BOM Yield & MPF Exclusion (§1313(a))",
    shortLabel: "Mfg §1313(a) BOM & MPF",
    badge: "MPF 0% + AD/CVD Audit",
    summary:
      "US robotics & medical assembly manufacturer incorporating imported brushless motors and lithium-ion battery cells into exported finished units. Applies BOM consumption multipliers (2 motors & 4 cells per unit), excludes MPF (0%) under 19 CFR 190.3(a), and flags ineligible AD/CVD & Sec 232 charges.",
    config: {
      claimantName: "Midwest Precision Robotics Inc.",
      importerOfRecordNumber: "36-7741290-00",
      drawbackType: "1313a",
      filingDate: DEFAULT_FILING_DATE,
      usmcaRestrictionEnabled: true,
    },
    imports: [
      {
        id: "mf-imp-1",
        entryNumber: "K92-3019482-5",
        lineNumber: 1,
        importDate: "2023-08-15",
        htsCode: "8501.31.4000",
        skuOrLotId: "COMP-BLDC-24V",
        description: "24V Brushless DC Servo Motor Subassembly",
        originCountry: "CN",
        qtyImported: 4000,
        unitValueCents: 4200,
        mfnDutyPaidCents: 672000,
        sec301DutyPaidCents: 4200000,
        mpfPaidCents: 58195,
        sec232DutyPaidCents: 0,
        adCvdDutyPaidCents: 0,
      },
      {
        id: "mf-imp-2",
        entryNumber: "K92-4180299-1",
        lineNumber: 1,
        importDate: "2024-04-02",
        htsCode: "8507.60.0020",
        skuOrLotId: "COMP-LFP-CELL",
        description: "Lithium Iron Phosphate High-Drain Power Cell",
        originCountry: "CN",
        qtyImported: 10000,
        unitValueCents: 1100,
        mfnDutyPaidCents: 374000,
        sec301DutyPaidCents: 2750000,
        mpfPaidCents: 38104,
        sec232DutyPaidCents: 0,
        adCvdDutyPaidCents: 0,
      },
      {
        id: "mf-imp-3",
        entryNumber: "K92-5109244-8",
        lineNumber: 3,
        importDate: "2024-11-18",
        htsCode: "7604.29.3060",
        skuOrLotId: "COMP-ALUM-CHASSIS",
        description: "Extruded Aluminum Chassis Rail (Subject to AD/CVD & Sec 232)",
        originCountry: "CN",
        qtyImported: 2000,
        unitValueCents: 1800,
        mfnDutyPaidCents: 180000,
        sec301DutyPaidCents: 900000,
        mpfPaidCents: 12470,
        sec232DutyPaidCents: 360000,
        adCvdDutyPaidCents: 1440000,
      },
    ],
    exports: [
      {
        id: "mf-exp-1",
        aesItn: "X20260211663201",
        bolNumber: "LHCG-4401928",
        exportDate: "2026-02-11",
        htsCode: "8479.50.0000",
        skuOrLotId: "COMP-BLDC-24V",
        description: "Finished Autonomous Surgical Cart (2x Motors per Unit)",
        destCountry: "DE",
        qtyExported: 1400,
        exportUnitValueCents: 145000,
        foreignDutyPaidCents: 0,
        usmcaSameConditionUnused: false,
        bomUnitsPerExportUnit: 2,
      },
      {
        id: "mf-exp-2",
        aesItn: "X20260509884120",
        bolNumber: "ANA-9920144",
        exportDate: "2026-05-09",
        htsCode: "8479.50.0000",
        skuOrLotId: "COMP-LFP-CELL",
        description: "Finished Autonomous Surgical Cart (4x Cells per Unit)",
        destCountry: "JP",
        qtyExported: 1400,
        exportUnitValueCents: 145000,
        foreignDutyPaidCents: 0,
        usmcaSameConditionUnused: false,
        bomUnitsPerExportUnit: 4,
      },
      {
        id: "mf-exp-3",
        aesItn: "X20260801223109",
        bolNumber: "BAW-7741290",
        exportDate: "2026-08-01",
        htsCode: "8479.50.0000",
        skuOrLotId: "COMP-ALUM-CHASSIS",
        description: "Finished Autonomous Surgical Cart (1x Chassis per Unit)",
        destCountry: "GB",
        qtyExported: 1400,
        exportUnitValueCents: 145000,
        foreignDutyPaidCents: 0,
        usmcaSameConditionUnused: false,
        bomUnitsPerExportUnit: 1,
      },
    ],
  },
  {
    id: "usmca_crossborder",
    alias: "usmca",
    name: "Cross-Border USMCA Mexico / Canada Export (19 CFR 182.44)",
    shortLabel: "USMCA CA/MX 182.44 Cap",
    badge: "Lesser-Of Foreign Duty",
    summary:
      "Demonstrates USMCA 19 CFR 182.44 drawback caps on exports to Mexico (MX) and Canada (CA): a duty-free USMCA export caps US drawback to $0.00, a dutiable Mexican import caps refund at MX duty paid, while switching to §1313(j)(1) Same-Condition Unused (19 CFR 182.45) unlocks full 99%.",
    config: {
      claimantName: "BorderBridge Industrial Supply Inc.",
      importerOfRecordNumber: "74-9012481-00",
      drawbackType: "1313j2",
      filingDate: DEFAULT_FILING_DATE,
      usmcaRestrictionEnabled: true,
    },
    imports: [
      {
        id: "us-imp-1",
        entryNumber: "M41-2290811-2",
        lineNumber: 1,
        importDate: "2024-02-14",
        htsCode: "8481.80.9050",
        skuOrLotId: "VALVE-HYD-300",
        description: "Hydraulic Control Valve Assembly",
        originCountry: "CN",
        qtyImported: 1200,
        unitValueCents: 12500,
        mfnDutyPaidCents: 300000,
        sec301DutyPaidCents: 3750000,
        mpfPaidCents: 51960,
        sec232DutyPaidCents: 0,
        adCvdDutyPaidCents: 0,
      },
      {
        id: "us-imp-2",
        entryNumber: "M41-3349102-9",
        lineNumber: 1,
        importDate: "2024-07-10",
        htsCode: "8537.10.9170",
        skuOrLotId: "PLC-CTRL-8X",
        description: "Programmable Industrial Relay Panel",
        originCountry: "CN",
        qtyImported: 600,
        unitValueCents: 21000,
        mfnDutyPaidCents: 340200,
        sec301DutyPaidCents: 3150000,
        mpfPaidCents: 43646,
        sec232DutyPaidCents: 0,
        adCvdDutyPaidCents: 0,
      },
    ],
    exports: [
      {
        id: "us-exp-1",
        aesItn: "X20251218440219",
        bolNumber: "LAREDO-TRK-901",
        exportDate: "2025-12-18",
        htsCode: "8481.80.9050",
        skuOrLotId: "VALVE-HYD-300",
        description: "Hydraulic Control Valves -> Monterrey, Mexico (5% MX Duty Paid)",
        destCountry: "MX",
        qtyExported: 500,
        exportUnitValueCents: 13000,
        foreignDutyPaidCents: 325000,
        usmcaSameConditionUnused: true,
        bomUnitsPerExportUnit: 1,
      },
      {
        id: "us-exp-2",
        aesItn: "X20260405772190",
        bolNumber: "DETROIT-CN-441",
        exportDate: "2026-04-05",
        htsCode: "8481.80.9050",
        skuOrLotId: "VALVE-HYD-300",
        description: "Hydraulic Control Valves -> Ontario, Canada (0% USMCA Duty-Free)",
        destCountry: "CA",
        qtyExported: 400,
        exportUnitValueCents: 13000,
        foreignDutyPaidCents: 0,
        usmcaSameConditionUnused: false,
        bomUnitsPerExportUnit: 1,
      },
      {
        id: "us-exp-3",
        aesItn: "X20260622990188",
        bolNumber: "MAEU-7740112",
        exportDate: "2026-06-22",
        htsCode: "8537.10.9170",
        skuOrLotId: "PLC-CTRL-8X",
        description: "Programmable Relay Panels -> Chile (Non-USMCA Full 99%)",
        destCountry: "CL",
        qtyExported: 450,
        exportUnitValueCents: 22500,
        foreignDutyPaidCents: 0,
        usmcaSameConditionUnused: false,
        bomUnitsPerExportUnit: 1,
      },
    ],
  },
];

export const VALID_PRESET_ALIASES = PRESET_SCENARIOS.map((p) => p.alias);

export function getPresetById(idOrAlias) {
  const key = String(idOrAlias || "electronics").trim().toLowerCase();
  const found = PRESET_SCENARIOS.find(
    (p) => p.alias === key || p.id === key
  );
  if (!found) {
    throw new Error(
      `Unknown --preset "${idOrAlias}". Valid presets: ${PRESET_SCENARIOS.map((p) => p.alias).join(", ")} (or full IDs: ${PRESET_SCENARIOS.map((p) => p.id).join(", ")}).`
    );
  }
  return {
    ...found,
    config: { ...found.config },
    imports: found.imports.map((x) => ({ ...x })),
    exports: found.exports.map((x) => ({ ...x })),
  };
}

export const SAMPLE_IMPORTS_CSV = [
  "entryNumber,lineNumber,importDate,htsCode,skuOrLotId,description,originCountry,qtyImported,unitValue,mfnDuty,sec301,mpf,sec232,adcvd",
  "ABC-1048291-4,1,2023-04-15,8517.62.0090,SW-48G-PRO,48-Port Managed PoE Switch,CN,300,320.00,0.00,24000.00,332.54,0.00,0.00",
  "ABC-1182044-8,1,2024-02-20,8504.40.9580,INV-5KW-HYB,5kW Hybrid Power Inverter,CN,200,480.00,1440.00,24000.00,332.54,2400.00,0.00",
].join("\n");

export const SAMPLE_EXPORTS_CSV = [
  "aesItn,bolNumber,exportDate,htsCode,skuOrLotId,description,destCountry,qtyExported,exportUnitValue,foreignDuty,sameCondition,bomUnits",
  "X20260312004912,MAEU-8841209,2026-03-12,8517.62.0090,SW-48G-PRO,48-Port Managed PoE Switch,GB,220,355.00,0.00,false,1",
  "X20260518009182,HLAG-5520194,2026-05-18,8504.40.9580,INV-5KW-HYB,5kW Hybrid Power Inverter,DE,150,510.00,0.00,false,1",
].join("\n");

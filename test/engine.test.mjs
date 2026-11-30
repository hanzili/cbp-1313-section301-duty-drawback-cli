import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import {
  DEFAULT_FILING_DATE,
  DRAWBACK_PROVISIONS,
  PRESET_SCENARIOS,
  SAMPLE_EXPORTS_CSV,
  SAMPLE_IMPORTS_CSV,
  addYearsIso,
  calculateDutyDrawback,
  classifyStatuteStatus,
  diffCalendarDays,
  formatCents,
  formatCentsPlain,
  getPresetById,
  isBasketOtherHts8,
  isValidIsoDate,
  normalizeClaimInput,
  normalizeCountry,
  normalizeHts8,
  normalizeSku,
  parseCombinedCsv,
  parseCsvMatrix,
  parseDollarsToCents,
  parseExportsCsv,
  parseImportsCsv,
  resolveProvisionCode,
} from "../src/engine.mjs";

import {
  formatCombinedSampleCsv,
  formatDeadlinesCsv,
  formatDeadlinesMarkdown,
  formatFullReportMarkdown,
  formatIneligibleCsv,
  formatIneligibleMarkdown,
  formatMatchCsv,
  formatMatchMarkdown,
} from "../src/formatters.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");
const CLI_PATH = path.join(REPO_ROOT, "bin/cli.mjs");

const BASE_CONFIG = {
  claimantName: "Test Importer Inc.",
  importerOfRecordNumber: "12-3456789-00",
  drawbackType: "1313j1",
  filingDate: "2026-12-01",
  usmcaRestrictionEnabled: true,
};

function makeImp(overrides = {}) {
  return {
    id: "imp-1",
    entryNumber: "ABC-1000001-1",
    lineNumber: 1,
    importDate: "2024-06-01",
    htsCode: "8517.62.0090",
    skuOrLotId: "SKU-100",
    description: "Network Switch",
    originCountry: "CN",
    qtyImported: 100,
    unitValueCents: 10000,
    mfnDutyPaidCents: 50000,
    sec301DutyPaidCents: 250000,
    mpfPaidCents: 3464,
    sec232DutyPaidCents: 0,
    adCvdDutyPaidCents: 0,
    ...overrides,
  };
}

function makeExp(overrides = {}) {
  return {
    id: "exp-1",
    aesItn: "X20260601000001",
    bolNumber: "BOL-100",
    exportDate: "2026-06-01",
    htsCode: "8517.62.0090",
    skuOrLotId: "SKU-100",
    description: "Network Switch",
    destCountry: "GB",
    qtyExported: 100,
    exportUnitValueCents: 12000,
    foreignDutyPaidCents: 0,
    usmcaSameConditionUnused: false,
    bomUnitsPerExportUnit: 1,
    ...overrides,
  };
}

function runCli(args, cwd = REPO_ROOT) {
  try {
    const stdout = execFileSync(process.execPath, [CLI_PATH, ...args], {
      cwd,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
    return { status: 0, stdout, stderr: "" };
  } catch (err) {
    return {
      status: err.status ?? 1,
      stdout: err.stdout ? String(err.stdout) : "",
      stderr: err.stderr ? String(err.stderr) : "",
    };
  }
}

describe("1. Normalization, HTS-8, Currency & Calendar Date Primitives", () => {
  it("normalizes 10-digit, 8-digit, and raw HTS strings to XXXX.XX.XX", () => {
    assert.equal(normalizeHts8("8517.62.0090"), "8517.62.00");
    assert.equal(normalizeHts8("6110202079"), "6110.20.20");
    assert.equal(normalizeHts8("6404.11.90"), "6404.11.90");
    assert.equal(normalizeHts8("8517"), "85170000");
  });

  it("detects basket 'Other' 8-digit HTS suffixes ending in 00 or 90", () => {
    assert.equal(isBasketOtherHts8("6404.11.90"), true);
    assert.equal(isBasketOtherHts8("8517.62.00"), true);
    assert.equal(isBasketOtherHts8("6110.20.20"), false);
    assert.equal(isBasketOtherHts8("6203.42.45"), false);
  });

  it("normalizes SKUs and 2-letter ISO country codes cleanly", () => {
    assert.equal(normalizeSku("  sw-48g-pro "), "SW-48G-PRO");
    assert.equal(normalizeCountry(" mx-north "), "MX");
    assert.equal(normalizeCountry("ca"), "CA");
  });

  it("formats cents and parses dollar strings accurately without float drift", () => {
    assert.equal(formatCents(8421599), "$84,215.99");
    assert.equal(formatCents(-12505), "-$125.05");
    assert.equal(formatCents(0), "$0.00");
    assert.equal(formatCentsPlain(8421599), "84215.99");
    assert.equal(formatCentsPlain(-12505), "-125.05");
    assert.equal(parseDollarsToCents("$12,345.67"), 1234567);
    assert.equal(parseDollarsToCents("19.99"), 1999);
    assert.equal(parseDollarsToCents(24.5), 2450);
  });

  it("adds 5 calendar years accurately including leap-day Feb 29 -> Feb 28", () => {
    assert.equal(addYearsIso("2022-01-20", 5), "2027-01-20");
    assert.equal(addYearsIso("2024-02-29", 5), "2029-02-28");
    assert.equal(addYearsIso("2020-02-29", 4), "2024-02-29");
    assert.equal(isValidIsoDate("2026-12-01"), true);
    assert.equal(isValidIsoDate("2026-02-29"), false);
    assert.equal(isValidIsoDate("2024-02-29"), true);
    assert.equal(isValidIsoDate("12/01/2026"), false);
  });

  it("classifies 5-year TFTEA statute statuses accurately", () => {
    assert.equal(classifyStatuteStatus(-1), "expired");
    assert.equal(classifyStatuteStatus(0), "critical");
    assert.equal(classifyStatuteStatus(90), "critical");
    assert.equal(classifyStatuteStatus(91), "warning");
    assert.equal(classifyStatuteStatus(180), "warning");
    assert.equal(classifyStatuteStatus(181), "safe");
    assert.equal(diffCalendarDays("2026-12-01", "2027-01-20"), 50);
  });

  it("resolves short and canonical §1313 provision aliases", () => {
    assert.equal(resolveProvisionCode("j1"), "1313j1");
    assert.equal(resolveProvisionCode("1313(j)(2)"), "1313j2");
    assert.equal(resolveProvisionCode("a"), "1313a");
    assert.equal(resolveProvisionCode("1313b"), "1313b");
    assert.equal(resolveProvisionCode("§1313(c)"), "1313c");
    assert.equal(Object.keys(DRAWBACK_PROVISIONS).length, 5);
    assert.throws(() => resolveProvisionCode("999z"), /Unknown provision/);
  });
});

describe("2. Core CBP 19 U.S.C. §1313 Duty Drawback Statutory Rules", () => {
  it("computes exact 99% refund across MFN + Section 301 + MPF on §1313(j)(1)", () => {
    const res = calculateDutyDrawback(BASE_CONFIG, [makeImp()], [makeExp()]);
    assert.equal(res.totals.matchedRawEligibleBaseCents, 303464);
    assert.equal(res.totals.netClaimableRefundCents, 300429);
    assert.equal(res.totals.cbp1PctRetentionCents, 3035);
    assert.equal(res.totals.matchedSec301BaseCents, 250000);
    assert.equal(res.totals.matchedEligibleMpfBaseCents, 3464);
    assert.equal(res.jeVarianceCents, 0);
  });

  it("strictly excludes Section 232 Steel/Aluminum duties at 0%", () => {
    const res = calculateDutyDrawback(
      BASE_CONFIG,
      [makeImp({ sec232DutyPaidCents: 150000 })],
      [makeExp()]
    );
    assert.equal(res.totals.ineligibleSec232TotalCents, 150000);
    assert.equal(res.totals.matchedRawEligibleBaseCents, 303464);
    assert.equal(res.totals.netClaimableRefundCents, 300429);
    assert.ok(res.warnings.some((w) => w.includes("Section 232")));
  });

  it("strictly excludes AD/CVD Antidumping & Countervailing duties at 0%", () => {
    const res = calculateDutyDrawback(
      BASE_CONFIG,
      [makeImp({ adCvdDutyPaidCents: 400000 })],
      [makeExp()]
    );
    assert.equal(res.totals.ineligibleAdCvdTotalCents, 400000);
    assert.equal(res.totals.netClaimableRefundCents, 300429);
    assert.ok(res.warnings.some((w) => w.includes("AD/CVD")));
  });

  it("includes MPF (99%) on §1313(j)(1), §1313(j)(2), and §1313(c) claims", () => {
    for (const dt of ["1313j1", "1313j2", "1313c"]) {
      const res = calculateDutyDrawback(
        { ...BASE_CONFIG, drawbackType: dt },
        [makeImp()],
        [makeExp()]
      );
      assert.equal(res.mpfEligible, true);
      assert.equal(res.totals.matchedEligibleMpfBaseCents, 3464);
      assert.equal(res.totals.ineligibleMpfTotalCents, 0);
    }
  });

  it("excludes MPF (0%) automatically on §1313(a) and §1313(b) manufacturing claims", () => {
    for (const dt of ["1313a", "1313b"]) {
      const res = calculateDutyDrawback(
        { ...BASE_CONFIG, drawbackType: dt },
        [makeImp()],
        [makeExp()]
      );
      assert.equal(res.mpfEligible, false);
      assert.equal(res.totals.matchedEligibleMpfBaseCents, 0);
      assert.equal(res.totals.ineligibleMpfTotalCents, 3464);
      assert.equal(res.totals.netClaimableRefundCents, 297000);
    }
  });

  it("enforces TFTEA Lesser-Of unit value cap (19 CFR 190.32(b)) on §1313(j)(2)", () => {
    const res = calculateDutyDrawback(
      { ...BASE_CONFIG, drawbackType: "1313j2" },
      [makeImp({ unitValueCents: 10000 })],
      [makeExp({ skuOrLotId: "OTHER-SKU", exportUnitValueCents: 6000 })]
    );
    assert.equal(res.matches.length, 1);
    assert.equal(res.matches[0].lesserOfApplied, true);
    assert.equal(res.totals.cappedEligibleBaseCents, 182078);
    assert.equal(res.totals.lesserOfReductionCents, 303464 - 182078);
    assert.equal(res.totals.netClaimableRefundCents, Math.round((182078 * 99) / 100));
  });

  it("skips TFTEA Lesser-Of cap on §1313(j)(2) when export value >= import value", () => {
    const res = calculateDutyDrawback(
      { ...BASE_CONFIG, drawbackType: "1313j2" },
      [makeImp({ unitValueCents: 10000 })],
      [makeExp({ skuOrLotId: "OTHER-SKU", exportUnitValueCents: 13000 })]
    );
    assert.equal(res.matches[0].lesserOfApplied, false);
    assert.equal(res.totals.lesserOfReductionCents, 0);
    assert.equal(res.totals.netClaimableRefundCents, 300429);
  });

  it("skips TFTEA Lesser-Of cap on §1313(j)(1) Direct ID even when export < import", () => {
    const res = calculateDutyDrawback(
      { ...BASE_CONFIG, drawbackType: "1313j1" },
      [makeImp({ unitValueCents: 10000 })],
      [makeExp({ exportUnitValueCents: 5000 })]
    );
    assert.equal(res.matches[0].lesserOfApplied, false);
    assert.equal(res.totals.lesserOfReductionCents, 0);
    assert.equal(res.totals.netClaimableRefundCents, 300429);
  });

  it("flags basket 'Other' 8-digit HTS warnings on §1313(j)(2) and §1313(b)", () => {
    const res = calculateDutyDrawback(
      { ...BASE_CONFIG, drawbackType: "1313j2" },
      [makeImp({ htsCode: "6404.11.9020" })],
      [makeExp({ htsCode: "6404.11.9050", skuOrLotId: "DIFF-SKU" })]
    );
    assert.equal(res.totals.basketHtsWarningsCount, 1);
    assert.ok(res.warnings.some((w) => w.includes("ending in '00'/'90'")));
  });

  it("applies USMCA 19 CFR 182.44 lesser-of foreign duty cap on CA/MX exports under §1313(j)(2)", () => {
    const res = calculateDutyDrawback(
      { ...BASE_CONFIG, drawbackType: "1313j2" },
      [
        makeImp({
          qtyImported: 200,
          mfnDutyPaidCents: 100000,
          sec301DutyPaidCents: 500000,
          mpfPaidCents: 0,
        }),
      ],
      [
        makeExp({ id: "ca", destCountry: "CA", qtyExported: 100, foreignDutyPaidCents: 0 }),
        makeExp({ id: "mx", destCountry: "MX", qtyExported: 100, foreignDutyPaidCents: 50000 }),
      ]
    );
    assert.equal(res.matches[0].destCountry, "CA");
    assert.equal(res.matches[0].netClaimableRefundCents, 0);
    assert.equal(res.matches[1].destCountry, "MX");
    assert.equal(res.matches[1].netClaimableRefundCents, 50000);
    assert.equal(res.totals.netClaimableRefundCents, 50000);
    assert.ok(res.totals.usmcaCapReductionCents > 0);
  });

  it("preserves full 99% refund for CA/MX under 19 CFR 182.45 Same-Condition Unused (§1313(j)(1) & (c))", () => {
    for (const dt of ["1313j1", "1313c"]) {
      const res = calculateDutyDrawback(
        { ...BASE_CONFIG, drawbackType: dt },
        [makeImp()],
        [makeExp({ destCountry: "CA", foreignDutyPaidCents: 0, usmcaSameConditionUnused: true })]
      );
      assert.equal(res.matches[0].usmcaException18245, true);
      assert.equal(res.matches[0].usmcaCapReductionCents, 0);
      assert.equal(res.totals.netClaimableRefundCents, 300429);
    }
  });

  it("blocks 19 CFR 182.45 exception on §1313(j)(2), §1313(a), and §1313(b)", () => {
    for (const dt of ["1313j2", "1313a", "1313b"]) {
      const res = calculateDutyDrawback(
        { ...BASE_CONFIG, drawbackType: dt },
        [makeImp()],
        [makeExp({ destCountry: "MX", foreignDutyPaidCents: 0, usmcaSameConditionUnused: true })]
      );
      assert.equal(res.matches[0].usmcaException18245, false);
      assert.equal(res.matches[0].usmcaAffected, true);
      assert.equal(res.totals.netClaimableRefundCents, 0);
    }
  });

  it("applies BOM yield multipliers accurately on §1313(a) & §1313(b) manufacturing claims", () => {
    const res = calculateDutyDrawback(
      { ...BASE_CONFIG, drawbackType: "1313a" },
      [makeImp({ qtyImported: 1000, mfnDutyPaidCents: 100000, sec301DutyPaidCents: 200000, mpfPaidCents: 5000 })],
      [makeExp({ qtyExported: 200, bomUnitsPerExportUnit: 2.5 })]
    );
    assert.equal(res.matches[0].matchedImportQty, 500);
    assert.equal(res.matches[0].matchedExportQty, 200);
    assert.equal(res.totals.netClaimableRefundCents, 148500);
    assert.equal(res.totals.ineligibleMpfTotalCents, 5000);
  });
});

describe("3. Chronological FIFO Matcher, 5-Year Statute & Balanced $0.00 JE", () => {
  it("matches multiple Form 7501 lots in strict chronological FIFO order and tracks unallocated balance", () => {
    const impEarly = makeImp({
      id: "imp-early",
      entryNumber: "ENT-EARLY",
      importDate: "2023-01-10",
      qtyImported: 60,
      mfnDutyPaidCents: 60000,
      sec301DutyPaidCents: 0,
      mpfPaidCents: 0,
    });
    const impLate = makeImp({
      id: "imp-late",
      entryNumber: "ENT-LATE",
      importDate: "2024-05-10",
      qtyImported: 100,
      mfnDutyPaidCents: 200000,
      sec301DutyPaidCents: 0,
      mpfPaidCents: 0,
    });
    const res = calculateDutyDrawback(
      BASE_CONFIG,
      [impLate, impEarly],
      [makeExp({ qtyExported: 90 })]
    );
    assert.equal(res.matches.length, 2);
    assert.equal(res.matches[0].entryNumber, "ENT-EARLY");
    assert.equal(res.matches[0].matchedImportQty, 60);
    assert.equal(res.matches[1].entryNumber, "ENT-LATE");
    assert.equal(res.matches[1].matchedImportQty, 30);

    const lateRow = res.statuteSchedule.find((s) => s.entryNumber === "ENT-LATE");
    assert.equal(lateRow.qtyAllocated, 30);
    assert.equal(lateRow.qtyRemaining, 70);
    assert.equal(lateRow.remainingEligibleDutyCents, 140000);
  });

  it("excludes expired (>5-year) Form 7501 entries from FIFO and quantifies forfeited refund", () => {
    const expiredImp = makeImp({
      id: "imp-exp",
      entryNumber: "ENT-EXPIRED",
      importDate: "2021-11-30",
      qtyImported: 100,
      mfnDutyPaidCents: 100000,
      sec301DutyPaidCents: 0,
      mpfPaidCents: 0,
    });
    const freshImp = makeImp({
      id: "imp-fresh",
      entryNumber: "ENT-FRESH",
      importDate: "2024-01-10",
      qtyImported: 100,
      mfnDutyPaidCents: 50000,
      sec301DutyPaidCents: 0,
      mpfPaidCents: 0,
    });
    const res = calculateDutyDrawback(
      BASE_CONFIG,
      [expiredImp, freshImp],
      [makeExp({ qtyExported: 50 })]
    );
    assert.equal(res.matches.length, 1);
    assert.equal(res.matches[0].entryNumber, "ENT-FRESH");
    assert.equal(res.totals.expiredEntriesCount, 1);
    assert.equal(res.totals.forfeitedExpiredDutyCents, 99000);
  });

  it("flags unmatched exports with 5-year statute diagnostic when only expired lots exist", () => {
    const res = calculateDutyDrawback(
      BASE_CONFIG,
      [makeImp({ importDate: "2020-05-01", qtyImported: 100 })],
      [makeExp({ qtyExported: 40 })]
    );
    assert.equal(res.matches.length, 0);
    assert.equal(res.unmatchedExports.length, 1);
    assert.equal(res.unmatchedExports[0].unmatchedImportQty, 40);
    assert.match(res.unmatchedExports[0].reason, /5-year TFTEA statute/);
  });

  it("prevents direct-identification export dated earlier than import entry date", () => {
    const res = calculateDutyDrawback(
      { ...BASE_CONFIG, drawbackType: "1313j1" },
      [makeImp({ importDate: "2025-08-01" })],
      [makeExp({ exportDate: "2025-07-01" })]
    );
    assert.equal(res.matches.length, 0);
    assert.equal(res.unmatchedExports.length, 1);
    assert.match(res.unmatchedExports[0].reason, /Export date precedes/);
  });

  it("maintains strict $0.00 Accounting Refund JE variance across awkward rounding splits", () => {
    const res = calculateDutyDrawback(
      BASE_CONFIG,
      [
        makeImp({
          qtyImported: 3,
          mfnDutyPaidCents: 333,
          sec301DutyPaidCents: 333,
          mpfPaidCents: 333,
        }),
      ],
      [makeExp({ qtyExported: 1 })]
    );
    assert.equal(res.jeTotalDebitCents, res.totals.netClaimableRefundCents);
    assert.equal(res.jeTotalCreditCents, res.totals.netClaimableRefundCents);
    assert.equal(res.jeVarianceCents, 0);
    assert.equal(res.journalEntry[0].accountCode, "1240");
  });
});

describe("4. CSV Parsers, Normalization, Presets & JSON Samples", () => {
  it("parses quoted CSV fields with embedded commas and UTF-8 BOM", () => {
    const matrix = parseCsvMatrix('\uFEFFa,b,c\n"hello, world","quoted ""val""",42\n');
    assert.equal(matrix.length, 2);
    assert.deepEqual(matrix[1], ["hello, world", 'quoted "val"', "42"]);
  });

  it("parses standalone CBP Form 7501 Import CSV and AES Export CSV templates", () => {
    const imps = parseImportsCsv(SAMPLE_IMPORTS_CSV);
    const exps = parseExportsCsv(SAMPLE_EXPORTS_CSV);
    assert.equal(imps.length, 2);
    assert.equal(imps[0].sec301DutyPaidCents, 2400000);
    assert.equal(imps[1].sec232DutyPaidCents, 240000);
    assert.equal(exps.length, 2);
    assert.equal(exps[0].destCountry, "GB");
    const res = calculateDutyDrawback(BASE_CONFIG, imps, exps);
    assert.equal(res.matches.length, 2);
    assert.ok(res.totals.netClaimableRefundCents > 3500000);
    assert.equal(res.jeVarianceCents, 0);
  });

  it("round-trips a combined import+export CSV cleanly through formatCombinedSampleCsv & parseCombinedCsv", () => {
    const preset = getPresetById("electronics");
    const csv = formatCombinedSampleCsv(preset);
    const parsed = parseCombinedCsv(csv);
    assert.equal(parsed.imports.length, preset.imports.length);
    assert.equal(parsed.exports.length, preset.exports.length);
    const origRes = calculateDutyDrawback(preset.config, preset.imports, preset.exports);
    const csvRes = calculateDutyDrawback(preset.config, parsed.imports, parsed.exports);
    assert.equal(csvRes.totals.netClaimableRefundCents, origRes.totals.netClaimableRefundCents);
  });

  it("normalizes JSON claim input supporting dollar fields and short provision codes", () => {
    const normalized = normalizeClaimInput({
      config: { claimantName: "Acme Co", provision: "j2", asOf: "2026-10-01" },
      imports: [{ entryNumber: "E1", importDate: "2025-01-01", htsCode: "8517620090", qtyImported: 10, unitValue: "100.00", mfnDuty: "50.00", sec301: "250.00" }],
      exports: [{ aesItn: "X1", exportDate: "2026-01-01", htsCode: "8517620010", destCountry: "DE", qtyExported: 10, exportUnitValue: "120.00" }],
    });
    assert.equal(normalized.config.drawbackType, "1313j2");
    assert.equal(normalized.config.filingDate, "2026-10-01");
    assert.equal(normalized.imports[0].sec301DutyPaidCents, 25000);
    const res = calculateDutyDrawback(normalized.config, normalized.imports, normalized.exports);
    assert.equal(res.totals.netClaimableRefundCents, 29700);
  });

  it("verifies all 4 built-in presets compute exact expected totals with $0.00 JE variance", () => {
    assert.equal(PRESET_SCENARIOS.length, 4);

    const el = getPresetById("electronics");
    const elRes = calculateDutyDrawback(el.config, el.imports, el.exports);
    assert.equal(elRes.totals.netClaimableRefundCents, 8460979);
    assert.equal(elRes.totals.ineligibleSec232TotalCents, 420000);
    assert.equal(elRes.totals.expiredEntriesCount, 1);
    assert.equal(elRes.totals.criticalEntriesCount, 1);
    assert.equal(elRes.jeVarianceCents, 0);

    const ap = getPresetById("apparel");
    const apRes = calculateDutyDrawback(ap.config, ap.imports, ap.exports);
    assert.equal(apRes.totals.netClaimableRefundCents, 3663189);
    assert.equal(apRes.totals.lesserOfReductionCents, 1102164);
    assert.equal(apRes.totals.basketHtsWarningsCount, 1);
    assert.equal(apRes.jeVarianceCents, 0);

    const mf = getPresetById("mfg");
    const mfRes = calculateDutyDrawback(mf.config, mf.imports, mf.exports);
    assert.equal(mfRes.totals.netClaimableRefundCents, 5856682);
    assert.equal(mfRes.mpfEligible, false);
    assert.equal(mfRes.totals.ineligibleMpfTotalCents, 108769);
    assert.equal(mfRes.totals.ineligibleSec232TotalCents, 360000);
    assert.equal(mfRes.totals.ineligibleAdCvdTotalCents, 1440000);
    assert.equal(mfRes.jeVarianceCents, 0);

    const us = getPresetById("usmca");
    const usRes = calculateDutyDrawback(us.config, us.imports, us.exports);
    assert.equal(usRes.totals.netClaimableRefundCents, 2948881);
    assert.equal(usRes.totals.usmcaCapReductionCents, 2720706);
    assert.equal(usRes.jeVarianceCents, 0);
  });

  it("verifies all 4 JSON files in samples/ parse cleanly and match preset totals", () => {
    const expectedFiles = [
      ["electronics-sec301-84k.json", 8460979],
      ["apparel-j2-lesser-of.json", 3663189],
      ["manufacturing-a-bom-mpf.json", 5856682],
      ["usmca-camx-18244.json", 2948881],
    ];
    for (const [fname, expectedCents] of expectedFiles) {
      const fullPath = path.join(REPO_ROOT, "samples", fname);
      assert.ok(fs.existsSync(fullPath), `Missing sample file: ${fname}`);
      const raw = JSON.parse(fs.readFileSync(fullPath, "utf8"));
      const norm = normalizeClaimInput(raw);
      const res = calculateDutyDrawback(norm.config, norm.imports, norm.exports);
      assert.equal(res.totals.netClaimableRefundCents, expectedCents);
      assert.equal(res.jeVarianceCents, 0);
      assert.equal(res.config.filingDate, DEFAULT_FILING_DATE);
    }
  });
});

describe("5. Markdown & CSV Report Formatters", () => {
  it("formats full report, match, deadlines, and ineligible Markdown tables cleanly", () => {
    const p = getPresetById("electronics");
    const res = calculateDutyDrawback(p.config, p.imports, p.exports);
    const fullMd = formatFullReportMarkdown(res);
    assert.match(fullMd, /\$84,609\.79/);
    assert.match(fullMd, /CBP Duty Drawback Receivable/);
    assert.match(fullMd, /CRITICAL \(<=90d\)/);
    assert.match(fullMd, /EXPIRED/);
    assert.match(fullMd, /https:\/\/drawback\.hanzilla\.co/);

    assert.match(formatMatchMarkdown(res), /M-001/);
    assert.match(formatDeadlinesMarkdown(res), /ABC-1048291-4/);
    assert.match(formatIneligibleMarkdown(res), /Section 232/);
  });

  it("formats match, deadlines, and ineligible CSV tables with valid headers and row counts", () => {
    const p = getPresetById("electronics");
    const res = calculateDutyDrawback(p.config, p.imports, p.exports);

    const matchCsv = parseCsvMatrix(formatMatchCsv(res));
    assert.equal(matchCsv.length, 1 + res.matches.length);
    assert.equal(matchCsv[0][0], "match_id");

    const deadCsv = parseCsvMatrix(formatDeadlinesCsv(res));
    assert.equal(deadCsv.length, 1 + res.statuteSchedule.length);
    assert.equal(deadCsv[0][0], "entry_number");

    const inelCsv = parseCsvMatrix(formatIneligibleCsv(res));
    assert.equal(inelCsv.length, 1 + res.ineligibleAudit.length);
    assert.equal(inelCsv[0][0], "category");
  });
});

describe("6. End-to-End CLI Integration, Subcommands & CI Guardrails", () => {
  it("prints help (--help) and version (--version) with exit code 0", () => {
    const helpRes = runCli(["--help"]);
    assert.equal(helpRes.status, 0);
    assert.match(helpRes.stdout, /drawback v1\.0\.0/);
    assert.match(helpRes.stdout, /https:\/\/drawback\.hanzilla\.co/);

    const verRes = runCli(["--version"]);
    assert.equal(verRes.status, 0);
    assert.equal(verRes.stdout.trim(), "1.0.0");
  });

  it("runs --demo and --demo --json cleanly", () => {
    const mdRes = runCli(["--demo"]);
    assert.equal(mdRes.status, 0);
    assert.match(mdRes.stdout, /Pacific Grid Electronics Corp\./);
    assert.match(mdRes.stdout, /\$84,609\.79/);

    const jsonRes = runCli(["--demo", "--json"]);
    assert.equal(jsonRes.status, 0);
    const parsed = JSON.parse(jsonRes.stdout);
    assert.equal(parsed.totals.netClaimableRefundCents, 8460979);
    assert.equal(parsed.jeVarianceCents, 0);
  });

  it("supports all 4 --preset aliases (electronics, apparel, mfg, usmca)", () => {
    for (const [alias, expected] of [
      ["electronics", 8460979],
      ["apparel", 3663189],
      ["mfg", 5856682],
      ["usmca", 2948881],
    ]) {
      const r = runCli(["--preset", alias, "--json"]);
      assert.equal(r.status, 0);
      assert.equal(JSON.parse(r.stdout).totals.netClaimableRefundCents, expected);
    }
  });

  it("supports all subcommands: report, match, deadlines, ineligible, sample", () => {
    const rMatch = runCli(["match", "--demo", "--csv"]);
    assert.equal(rMatch.status, 0);
    assert.match(rMatch.stdout, /^match_id,/);

    const rDead = runCli(["deadlines", "--demo", "--json"]);
    assert.equal(rDead.status, 0);
    const deadJson = JSON.parse(rDead.stdout);
    assert.equal(deadJson.expiredEntriesCount, 1);
    assert.equal(deadJson.criticalEntriesCount, 1);

    const rInel = runCli(["ineligible", "--preset", "mfg", "--json"]);
    assert.equal(rInel.status, 0);
    const inelJson = JSON.parse(rInel.stdout);
    assert.equal(inelJson.ineligibleAdCvdTotalCents, 1440000);
    assert.equal(inelJson.ineligibleMpfTotalCents, 108769);

    const rSample = runCli(["sample", "--preset", "usmca"]);
    assert.equal(rSample.status, 0);
    assert.equal(JSON.parse(rSample.stdout).id, "usmca_crossborder");
  });

  it("overrides --provision j1 on USMCA preset to unlock 19 CFR 182.45 exception", () => {
    const j2Res = runCli(["--preset", "usmca", "--json"]);
    const j1Res = runCli(["--preset", "usmca", "--provision", "j1", "--json"]);
    assert.equal(j2Res.status, 0);
    assert.equal(j1Res.status, 0);
    const j2Data = JSON.parse(j2Res.stdout);
    const j1Data = JSON.parse(j1Res.stdout);
    assert.ok(j1Data.totals.netClaimableRefundCents > j2Data.totals.netClaimableRefundCents);
    assert.ok(j1Data.matches.some((m) => m.usmcaException18245));
  });

  it("overrides --as-of YYYY-MM-DD and shifts 5-year TFTEA expiration status dynamically", () => {
    const r2027 = runCli(["deadlines", "--demo", "--as-of", "2027-02-01", "--json"]);
    assert.equal(r2027.status, 0);
    const d2027 = JSON.parse(r2027.stdout);
    // Both 2021-10-12 and 2022-01-20 are now expired as of 2027-02-01!
    assert.equal(d2027.expiredEntriesCount, 2);
    assert.equal(d2027.criticalEntriesCount, 0);
  });

  it("loads --input JSON, combined CSV, standalone --imports/--exports CSVs, and writes -o file", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "drawback-cli-test-"));
    try {
      // 1. --input JSON + -o output
      const outPath = path.join(tmpDir, "report.json");
      const rJson = runCli(["--input", "samples/apparel-j2-lesser-of.json", "--json", "-o", outPath]);
      assert.equal(rJson.status, 0);
      assert.equal(JSON.parse(fs.readFileSync(outPath, "utf8")).totals.netClaimableRefundCents, 3663189);

      // 2. --input combined CSV generated via `sample --csv`
      const combinedCsvPath = path.join(tmpDir, "combined.csv");
      const rGen = runCli(["sample", "--preset", "electronics", "--csv", "-o", combinedCsvPath]);
      assert.equal(rGen.status, 0);
      const rCsv = runCli(["--input", combinedCsvPath, "--json"]);
      assert.equal(rCsv.status, 0);
      assert.equal(JSON.parse(rCsv.stdout).totals.netClaimableRefundCents, 8460979);

      // 3. Standalone --imports + --exports CSV
      const impPath = path.join(tmpDir, "imports.csv");
      const expPath = path.join(tmpDir, "exports.csv");
      fs.writeFileSync(impPath, SAMPLE_IMPORTS_CSV, "utf8");
      fs.writeFileSync(expPath, SAMPLE_EXPORTS_CSV, "utf8");
      const rSplit = runCli(["--imports", impPath, "--exports", expPath, "--json"]);
      assert.equal(rSplit.status, 0);
      assert.equal(JSON.parse(rSplit.stdout).matches.length, 2);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("triggers CI guardrails with exit code 2 (--fail-on-expiring, --fail-on-expired, --fail-on-usmca-cap)", () => {
    const rExpiring = runCli(["--demo", "--fail-on-expiring"]);
    assert.equal(rExpiring.status, 2);

    const rExpired = runCli(["--demo", "--fail-on-expired"]);
    assert.equal(rExpired.status, 2);

    const rUsmca = runCli(["--preset", "usmca", "--fail-on-usmca-cap"]);
    assert.equal(rUsmca.status, 2);
  });

  it("passes CI guardrails with exit code 0 when no flagged condition exists", () => {
    const rCleanExpiring = runCli(["--preset", "apparel", "--fail-on-expiring", "--fail-on-expired"]);
    assert.equal(rCleanExpiring.status, 0);

    const rCleanUsmca = runCli(["--preset", "apparel", "--fail-on-usmca-cap"]);
    assert.equal(rCleanUsmca.status, 0);

    const rDisabledUsmca = runCli(["--preset", "usmca", "--no-usmca-cap", "--fail-on-usmca-cap"]);
    assert.equal(rDisabledUsmca.status, 0);
  });

  it("exits code 1 on invalid flags, invalid --as-of date, or missing input files", () => {
    const rBadDate = runCli(["--demo", "--as-of", "2026-99-99"]);
    assert.equal(rBadDate.status, 1);
    assert.match(rBadDate.stderr, /Invalid --as-of/);

    const rBadProv = runCli(["--demo", "--provision", "badcode"]);
    assert.equal(rBadProv.status, 1);
    assert.match(rBadProv.stderr, /Unknown provision/);

    const rMissing = runCli(["--input", "does-not-exist.json"]);
    assert.equal(rMissing.status, 1);
    assert.match(rMissing.stderr, /not found/);
  });
});

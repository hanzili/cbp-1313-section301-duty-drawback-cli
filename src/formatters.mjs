import { formatCents, formatCentsPlain } from "./engine.mjs";

function csvEscape(val) {
  const s = val === null || val === undefined ? "" : String(val);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function toCsv(headers, rows) {
  const lines = [headers.map(csvEscape).join(",")];
  for (const row of rows) {
    lines.push(row.map(csvEscape).join(","));
  }
  return lines.join("\n");
}

function statusBadge(status) {
  if (status === "expired") return "EXPIRED";
  if (status === "critical") return "CRITICAL (<=90d)";
  if (status === "warning") return "WARNING (<=180d)";
  return "SAFE";
}

function fmtQty(q) {
  const n = Number(q) || 0;
  return Number.isInteger(n)
    ? n.toLocaleString("en-US")
    : n.toLocaleString("en-US", { maximumFractionDigits: 4 });
}

// ============================================================================
// MARKDOWN FORMATTERS
// ============================================================================

function formatSummaryHeader(result, title) {
  const { config, provision, totals } = result;
  const lines = [];
  lines.push(`# ${title} — ${config.claimantName}`);
  lines.push("");
  lines.push(
    `- **IOR #:** \`${config.importerOfRecordNumber}\` | **Provision:** **${provision.shortLabel}** (\`${provision.statute}\` · \`${provision.cfr}\`) | **As-Of / Filing Date:** \`${config.filingDate}\``
  );
  lines.push(
    `- **Matching Basis:** ${result.isSubstitution ? "8-Digit HTSUS Substitution (FIFO)" : "Direct SKU/Lot Identification (FIFO)"} | **MPF Eligibility:** ${result.mpfEligible ? "ELIGIBLE (99%)" : "INELIGIBLE (0% — Manufacturing)"} | **USMCA 19 CFR 182.44 Cap:** ${config.usmcaRestrictionEnabled ? "ENABLED" : "DISABLED"}`
  );
  lines.push(
    `- **Net Claimable 99% Refund:** **${formatCents(totals.netClaimableRefundCents)}** (MFN ${formatCents(totals.netRefundMfnCents)} · Sec 301 ${formatCents(totals.netRefundSec301Cents)} · MPF ${formatCents(totals.netRefundMpfCents)}) | **1% CBP Retention:** ${formatCents(totals.cbp1PctRetentionCents)}`
  );
  lines.push(
    `- **5-Year Statute Health:** ${totals.expiredEntriesCount} Expired (${formatCents(totals.forfeitedExpiredDutyCents)} forfeited) · ${totals.criticalEntriesCount} Critical (<=90d) · ${totals.warningEntriesCount} Warning (<=180d) | **Unallocated Eligible Inventory Balance:** ${formatCents(totals.remainingUnallocatedDutyCents)}`
  );
  return lines;
}

export function formatMatchMarkdown(result) {
  const { matches, unmatchedExports, journalEntry, totals } = result;
  const lines = formatSummaryHeader(
    result,
    "CBP Form 7501 <-> AES ITN FIFO Match Schedule"
  );

  lines.push("");
  lines.push("## Refund Calculation Waterfall");
  lines.push("");
  lines.push("| Waterfall Step | Amount | Notes |");
  lines.push("| --- | ---: | --- |");
  lines.push(
    `| Total Duty Paid Across All Import Lines | ${formatCents(totals.totalDutyPaidOnImportsCents)} | ${totals.totalImportLines} CBP Form 7501 import line(s) |`
  );
  lines.push(
    `| Matched Raw Eligible Duty Base (MFN + Sec 301 + Eligible MPF) | ${formatCents(totals.matchedRawEligibleBaseCents)} | MFN ${formatCents(totals.matchedMfnBaseCents)} · Sec 301 ${formatCents(totals.matchedSec301BaseCents)} · MPF ${formatCents(totals.matchedEligibleMpfBaseCents)} |`
  );
  lines.push(
    `| Less: TFTEA Lesser-Of Unit Value Cap (19 CFR 190.32(b)) | ${totals.lesserOfReductionCents > 0 ? `-${formatCents(totals.lesserOfReductionCents)}` : "$0.00"} | Applies to §1313(j)(2) when export unit value < import unit value |`
  );
  lines.push(
    `| Capped Eligible Duty Base | ${formatCents(totals.cappedEligibleBaseCents)} | Base prior to 1% statutory CBP retention |`
  );
  lines.push(
    `| Less: Statutory 1% CBP Retention (19 U.S.C. §1313) | -${formatCents(totals.cbp1PctRetentionCents)} | Maximum statutory drawback is 99% |`
  );
  lines.push(
    `| Gross 99% Drawback Before USMCA | ${formatCents(totals.gross99RefundCents)} | ${matches.length} chronological FIFO match row(s) |`
  );
  lines.push(
    `| Less: USMCA CA/MX Duty Cap (19 CFR 182.44) | ${totals.usmcaCapReductionCents > 0 ? `-${formatCents(totals.usmcaCapReductionCents)}` : "$0.00"} | 19 CFR 182.45 same-condition exception preserves 99% on §1313(j)(1)/(c) |`
  );
  lines.push(
    `| **Net Claimable Duty Drawback Refund** | **${formatCents(totals.netClaimableRefundCents)}** | **Balanced JE Variance: ${formatCents(result.jeVarianceCents)}** |`
  );

  lines.push("");
  lines.push("## Chronological FIFO Lot Matching (Form 7501 <-> AES ITN)");
  lines.push("");
  if (matches.length === 0) {
    lines.push("*No eligible FIFO import-to-export matches were found.*");
  } else {
    lines.push(
      "| Match | Form 7501 Entry | Import Date | HTS-8 | SKU / Lot | AES ITN | Export Date | Dest | Imp Qty | Exp Qty | BOM | Gross 99% | Lesser-Of / USMCA | Net Refund |"
    );
    lines.push(
      "| :---: | --- | :---: | :---: | --- | --- | :---: | :---: | ---: | ---: | ---: | ---: | --- | ---: |"
    );
    for (const m of matches) {
      const capNotes = [];
      if (m.lesserOfApplied) {
        capNotes.push(`Lesser-Of -${formatCents(m.lesserOfReductionCents)}`);
      }
      if (m.usmcaException18245) {
        capNotes.push("USMCA 182.45 Exempt");
      } else if (m.usmcaAffected) {
        capNotes.push(`USMCA 182.44 -${formatCents(m.usmcaCapReductionCents)}`);
      }
      lines.push(
        `| ${m.matchId} | ${m.entryNumber} (L${m.entryLineNumber}) | ${m.importDate} | \`${m.hts8}\` | ${m.skuOrLotId} | ${m.aesItn} | ${m.exportDate} | ${m.destCountry} | ${fmtQty(m.matchedImportQty)} | ${fmtQty(m.matchedExportQty)} | ${m.bomRatio}x | ${formatCents(m.gross99RefundCents)} | ${capNotes.length > 0 ? capNotes.join("; ") : "—"} | **${formatCents(m.netClaimableRefundCents)}** |`
      );
    }
  }

  if (unmatchedExports.length > 0) {
    lines.push("");
    lines.push("## Unmatched Export Shipments");
    lines.push("");
    lines.push(
      "| AES ITN | Export Date | Dest | HTS-8 | SKU / Lot | Req Imp Qty | Matched Qty | Unmatched Qty | Diagnostic Reason |"
    );
    lines.push(
      "| --- | :---: | :---: | :---: | --- | ---: | ---: | ---: | --- |"
    );
    for (const u of unmatchedExports) {
      lines.push(
        `| ${u.aesItn} | ${u.exportDate} | ${u.destCountry} | \`${u.hts8}\` | ${u.skuOrLotId} | ${fmtQty(u.requiredImportQty)} | ${fmtQty(u.matchedImportQty)} | **${fmtQty(u.unmatchedImportQty)}** | ${u.reason} |`
      );
    }
  }

  lines.push("");
  lines.push("## Balanced $0.00 Accounting Duty Refund Receivable Journal Entry");
  lines.push("");
  if (journalEntry.length === 0) {
    lines.push("*No journal entry generated (Net Claimable Refund is $0.00).*");
  } else {
    lines.push("| Account | Account Name | Debit | Credit | Memo |");
    lines.push("| :---: | --- | ---: | ---: | --- |");
    for (const l of journalEntry) {
      lines.push(
        `| \`${l.accountCode}\` | ${l.accountName} | ${l.debitCents > 0 ? formatCents(l.debitCents) : ""} | ${l.creditCents > 0 ? formatCents(l.creditCents) : ""} | ${l.memo} |`
      );
    }
    lines.push(
      `| **TOTAL** | **Balanced: ${result.jeVarianceCents === 0 ? "YES" : "NO"} (Variance ${formatCents(result.jeVarianceCents)})** | **${formatCents(result.jeTotalDebitCents)}** | **${formatCents(result.jeTotalCreditCents)}** | — |`
    );
  }

  return lines.join("\n");
}

export function formatDeadlinesMarkdown(result) {
  const { statuteSchedule, totals } = result;
  const lines = formatSummaryHeader(
    result,
    "5-Year TFTEA Statute & Unallocated Inventory Balance Tracker"
  );

  lines.push("");
  lines.push("## CBP Form 7501 5-Year Statute Schedule (19 U.S.C. §1313(r)(1))");
  lines.push("");
  lines.push(
    "| Form 7501 Entry | Line | Import Date | 5-Yr Deadline | Days Left | Status | HTS-8 | SKU / Lot | Imp Qty | Alloc Qty | Rem Qty | Rem Eligible Duty | Forfeited (99%) |"
  );
  lines.push(
    "| --- | :---: | :---: | :---: | ---: | :---: | :---: | --- | ---: | ---: | ---: | ---: | ---: |"
  );
  for (const r of statuteSchedule) {
    lines.push(
      `| ${r.entryNumber} | ${r.lineNumber} | ${r.importDate} | ${r.deadlineDate} | ${r.daysRemaining} | **${statusBadge(r.status)}** | \`${r.hts8}\` | ${r.skuOrLotId} | ${fmtQty(r.qtyImported)} | ${fmtQty(r.qtyAllocated)} | ${fmtQty(r.qtyRemaining)} | ${formatCents(r.remainingEligibleDutyCents)} | ${r.forfeitedExpiredDutyCents > 0 ? `**${formatCents(r.forfeitedExpiredDutyCents)}**` : "$0.00"} |`
    );
  }
  lines.push(
    `| **TOTAL** | — | — | — | — | **${totals.expiredEntriesCount} Exp / ${totals.criticalEntriesCount} Crit** | — | — | — | — | — | **${formatCents(totals.remainingUnallocatedDutyCents)}** | **${formatCents(totals.forfeitedExpiredDutyCents)}** |`
  );

  return lines.join("\n");
}

export function formatIneligibleMarkdown(result) {
  const { ineligibleAudit, warnings } = result;
  const lines = formatSummaryHeader(
    result,
    "Ineligible Duties, Statutory Caps & Audit Warnings"
  );

  lines.push("");
  lines.push("## Ineligible Duties & Statutory Cap Audit Table");
  lines.push("");
  lines.push("| Category | Statutory Citation | Affected Lines | Amount Excluded / Capped | Explanation |");
  lines.push("| --- | --- | ---: | ---: | --- |");
  for (const item of ineligibleAudit) {
    lines.push(
      `| ${item.category} | \`${item.citation}\` | ${item.affectedEntries} | **${formatCents(item.amountCents)}** | ${item.explanation} |`
    );
  }

  lines.push("");
  lines.push("## Executive Audit Warnings");
  lines.push("");
  if (warnings.length === 0) {
    lines.push("- No compliance or audit warnings triggered.");
  } else {
    for (const w of warnings) {
      lines.push(`- ${w}`);
    }
  }

  return lines.join("\n");
}

export function formatFullReportMarkdown(result) {
  return [
    formatMatchMarkdown(result),
    "",
    "---",
    "",
    formatDeadlinesMarkdown(result),
    "",
    "---",
    "",
    formatIneligibleMarkdown(result),
    "",
    "---",
    "",
    "*Generated offline by `cbp-1313-section301-duty-drawback-cli` · Web workbench: https://drawback.hanzilla.co · Toolkit: https://tools.hanzilla.co*",
    "*Not licensed US Customs Broker (LCB), trade attorney, or CPA advice. Verify ACE CBP Form 7551 filings with qualified counsel.*",
  ].join("\n");
}

// ============================================================================
// CSV FORMATTERS
// ============================================================================

export function formatMatchCsv(result) {
  const headers = [
    "match_id",
    "entry_number",
    "entry_line_number",
    "import_date",
    "statute_deadline_date",
    "days_to_statute",
    "hts8",
    "sku_or_lot_id",
    "aes_itn",
    "bol_number",
    "export_date",
    "dest_country",
    "matched_import_qty",
    "matched_export_qty",
    "bom_ratio",
    "import_unit_value_usd",
    "export_unit_value_usd",
    "allocated_mfn_usd",
    "allocated_sec301_usd",
    "eligible_mpf_usd",
    "ineligible_mpf_usd",
    "ineligible_sec232_usd",
    "ineligible_adcvd_usd",
    "lesser_of_applied",
    "lesser_of_reduction_usd",
    "gross_99_refund_usd",
    "cbp_1pct_retention_usd",
    "usmca_affected",
    "usmca_exception_18245",
    "usmca_cap_reduction_usd",
    "net_claimable_refund_usd",
    "net_refund_mfn_usd",
    "net_refund_sec301_usd",
    "net_refund_mpf_usd",
  ];

  const rows = result.matches.map((m) => [
    m.matchId,
    m.entryNumber,
    m.entryLineNumber,
    m.importDate,
    m.statuteDeadlineDate,
    m.daysToStatute,
    m.hts8,
    m.skuOrLotId,
    m.aesItn,
    m.bolNumber,
    m.exportDate,
    m.destCountry,
    m.matchedImportQty,
    m.matchedExportQty,
    m.bomRatio,
    formatCentsPlain(m.importUnitValueCents),
    formatCentsPlain(m.exportUnitValueCents),
    formatCentsPlain(m.allocatedMfnCents),
    formatCentsPlain(m.allocatedSec301Cents),
    formatCentsPlain(m.eligibleMpfCents),
    formatCentsPlain(m.ineligibleMpfCents),
    formatCentsPlain(m.ineligibleSec232Cents),
    formatCentsPlain(m.ineligibleAdCvdCents),
    m.lesserOfApplied,
    formatCentsPlain(m.lesserOfReductionCents),
    formatCentsPlain(m.gross99RefundCents),
    formatCentsPlain(m.cbp1PctRetentionCents),
    m.usmcaAffected,
    m.usmcaException18245,
    formatCentsPlain(m.usmcaCapReductionCents),
    formatCentsPlain(m.netClaimableRefundCents),
    formatCentsPlain(m.netRefundMfnCents),
    formatCentsPlain(m.netRefundSec301Cents),
    formatCentsPlain(m.netRefundMpfCents),
  ]);

  return toCsv(headers, rows);
}

export function formatDeadlinesCsv(result) {
  const headers = [
    "entry_number",
    "line_number",
    "import_date",
    "deadline_date",
    "days_remaining",
    "status",
    "hts8",
    "sku_or_lot_id",
    "origin_country",
    "qty_imported",
    "qty_allocated",
    "qty_remaining",
    "total_duty_paid_usd",
    "eligible_duty_paid_usd",
    "remaining_eligible_duty_usd",
    "forfeited_expired_duty_usd",
    "ineligible_sec232_usd",
    "ineligible_adcvd_usd",
    "ineligible_mpf_usd",
  ];

  const rows = result.statuteSchedule.map((r) => [
    r.entryNumber,
    r.lineNumber,
    r.importDate,
    r.deadlineDate,
    r.daysRemaining,
    r.status,
    r.hts8,
    r.skuOrLotId,
    r.originCountry,
    r.qtyImported,
    r.qtyAllocated,
    r.qtyRemaining,
    formatCentsPlain(r.totalDutyPaidCents),
    formatCentsPlain(r.eligibleDutyPaidCents),
    formatCentsPlain(r.remainingEligibleDutyCents),
    formatCentsPlain(r.forfeitedExpiredDutyCents),
    formatCentsPlain(r.ineligibleSec232Cents),
    formatCentsPlain(r.ineligibleAdCvdCents),
    formatCentsPlain(r.ineligibleMpfCents),
  ]);

  return toCsv(headers, rows);
}

export function formatIneligibleCsv(result) {
  const headers = [
    "category",
    "citation",
    "affected_entries",
    "amount_excluded_usd",
    "explanation",
  ];

  const rows = result.ineligibleAudit.map((i) => [
    i.category,
    i.citation,
    i.affectedEntries,
    formatCentsPlain(i.amountCents),
    i.explanation,
  ]);

  return toCsv(headers, rows);
}

export function formatCombinedSampleCsv(preset) {
  const headers = [
    "recordType",
    "entryNumber",
    "lineNumber",
    "importDate",
    "aesItn",
    "bolNumber",
    "exportDate",
    "htsCode",
    "skuOrLotId",
    "description",
    "originCountry",
    "destCountry",
    "qtyImported",
    "qtyExported",
    "unitValue",
    "exportUnitValue",
    "mfnDuty",
    "sec301",
    "mpf",
    "sec232",
    "adcvd",
    "foreignDuty",
    "sameCondition",
    "bomUnits",
  ];

  const rows = [];
  for (const imp of preset.imports) {
    rows.push([
      "import",
      imp.entryNumber,
      imp.lineNumber,
      imp.importDate,
      "",
      "",
      "",
      imp.htsCode,
      imp.skuOrLotId,
      imp.description,
      imp.originCountry,
      "",
      imp.qtyImported,
      "",
      formatCentsPlain(imp.unitValueCents),
      "",
      formatCentsPlain(imp.mfnDutyPaidCents),
      formatCentsPlain(imp.sec301DutyPaidCents),
      formatCentsPlain(imp.mpfPaidCents),
      formatCentsPlain(imp.sec232DutyPaidCents),
      formatCentsPlain(imp.adCvdDutyPaidCents),
      "",
      "",
      "",
    ]);
  }
  for (const exp of preset.exports) {
    rows.push([
      "export",
      "",
      "",
      "",
      exp.aesItn,
      exp.bolNumber,
      exp.exportDate,
      exp.htsCode,
      exp.skuOrLotId,
      exp.description,
      "",
      exp.destCountry,
      "",
      exp.qtyExported,
      "",
      formatCentsPlain(exp.exportUnitValueCents),
      "",
      "",
      "",
      "",
      "",
      formatCentsPlain(exp.foreignDutyPaidCents),
      exp.usmcaSameConditionUnused,
      exp.bomUnitsPerExportUnit,
    ]);
  }

  return toCsv(headers, rows);
}

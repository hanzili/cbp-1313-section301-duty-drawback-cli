#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import {
  DEFAULT_FILING_DATE,
  calculateDutyDrawback,
  getPresetById,
  isValidIsoDate,
  normalizeClaimInput,
  parseCombinedCsv,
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

const VERSION = "1.0.0";

function printHelp() {
  console.log(`drawback v${VERSION}
Zero-dependency, 100% offline Node.js CLI for US CBP TFTEA 19 U.S.C. §1313
Duty Drawback & Section 301 China Tariff Refunds: exact integer-cent 99% refund
calculator across §1313(j)(1) Direct Unused, §1313(j)(2) 8-Digit HTS Substitution
(with 19 CFR 190.32(b) Lesser-Of unit value cap & basket "Other" HTS warnings),
§1313(a)/(b) Manufacturing BOM yield (MPF 0% excluded), §1313(c) Rejected Goods,
strict 0% Section 232 & AD/CVD exclusions, USMCA (CA/MX) 19 CFR 182.44 cap &
19 CFR 182.45 same-condition exception, chronological FIFO CBP Form 7501 <-> AES
ITN lot matching, 5-year TFTEA statute tracker, and balanced $0.00 Refund JE.

USAGE:
  drawback --demo [options]
  drawback --input <file.json|csv> [options]
  drawback [command] [file.json|csv] [options]

COMMANDS (optional; defaults to full report):
  report [file]           Full Refund Waterfall, FIFO Match, 5-Yr Statute, Ineligible & JE
  match [file]            Chronological FIFO Form 7501 <-> AES ITN Match & Balanced $0.00 JE
  deadlines [file]        5-Year TFTEA Statute (19 U.S.C. §1313(r)(1)) & Unallocated Inventory
  ineligible [file]       Section 232, AD/CVD, Mfg MPF, Lesser-Of & USMCA 182.44 Caps Audit
  sample                  Output a built-in synthetic preset (JSON default, or --csv)

INPUT & OVERRIDE OPTIONS:
  --demo                  Run built-in Electronics Section 301 (~$84K refund) demo
  --preset <name>         Built-in synthetic preset:
                          electronics (default) | apparel | mfg | usmca
  -i, --input <file>      Load claim JSON file or combined import/export CSV file
  --imports <file.csv>    Load standalone CBP Form 7501 imports CSV file
  --exports <file.csv>    Load standalone AES ITN / BOL exports CSV file
  --provision <code>      Override §1313 provision: j1 | j2 | a | b | c
                          (also accepts 1313j1, 1313j2, 1313a, 1313b, 1313c)
  --as-of <YYYY-MM-DD>    Override filing / valuation date for 5-year statute math
  --usmca-cap             Enable USMCA 19 CFR 182.44 restriction (default: on)
  --no-usmca-cap          Disable USMCA 19 CFR 182.44 restriction for modeling

OUTPUT OPTIONS:
  --json                  Output structured JSON (alias for --format json)
  --csv                   Output CSV table (alias for --format csv)
  --format <fmt>          Output format: markdown (default), json, csv
  --section <sec>         Select section: all (default), match, deadlines, ineligible
  -o, --output <path>     Write output to file instead of stdout

CI / AUDIT GUARDRAILS (exit code 2 on trigger):
  --fail-on-expiring      Exit 2 if any Form 7501 line expires within <= 90 days
  --fail-on-expired       Exit 2 if any Form 7501 line has expired past 5-year statute
  --fail-on-usmca-cap     Exit 2 if USMCA 19 CFR 182.44 reduced any CA/MX refund

GENERAL OPTIONS:
  -h, --help              Show help
  -v, --version           Show version

EXAMPLES:
  drawback --demo
  drawback --demo --json
  drawback --preset apparel --csv -o out/apparel-fifo.csv
  drawback match --preset usmca --provision j1
  drawback deadlines --preset electronics --as-of 2027-02-01 --fail-on-expired
  drawback ineligible --preset mfg
  drawback --input samples/usmca-camx-18244.json --fail-on-usmca-cap
  drawback --demo --fail-on-expiring
  drawback sample --preset electronics > my-claim.json
  drawback sample --preset electronics --csv > my-claim.csv

Web workbench (100% browser-local): https://drawback.hanzilla.co
Offline finance toolkit:            https://tools.hanzilla.co`);
}

function parseFlags(argv) {
  const flags = {};
  const positionals = [];
  const booleanKeys = new Set([
    "help",
    "version",
    "demo",
    "json",
    "csv",
    "usmca-cap",
    "no-usmca-cap",
    "fail-on-expiring",
    "fail-on-expired",
    "fail-on-usmca-cap",
  ]);

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === "-h" || token === "--help") {
      flags.help = true;
    } else if (token === "-v" || token === "--version") {
      flags.version = true;
    } else if (token === "-o" || token === "--output") {
      flags.output = argv[++i];
    } else if (token === "-i" || token === "--input") {
      flags.input = argv[++i];
    } else if (token.startsWith("--")) {
      const eqIdx = token.indexOf("=");
      if (eqIdx !== -1) {
        const key = token.slice(2, eqIdx);
        const rawVal = token.slice(eqIdx + 1);
        flags[key] = booleanKeys.has(key)
          ? ["true", "1", "yes"].includes(rawVal.toLowerCase())
          : rawVal;
      } else {
        const key = token.slice(2);
        const next = argv[i + 1];
        if (booleanKeys.has(key)) {
          if (
            next !== undefined &&
            ["true", "false", "1", "0", "yes", "no"].includes(next.toLowerCase())
          ) {
            flags[key] = ["true", "1", "yes"].includes(next.toLowerCase());
            i += 1;
          } else {
            flags[key] = true;
          }
        } else if (next === undefined || next.startsWith("-")) {
          flags[key] = true;
        } else {
          flags[key] = next;
          i += 1;
        }
      }
    } else {
      positionals.push(token);
    }
  }
  return { flags, positionals };
}

function resolveFormat(flags) {
  if (flags.json) return "json";
  if (flags.csv) return "csv";
  const fmt = String(flags.format || "markdown").toLowerCase();
  if (fmt === "md") return "markdown";
  if (!["markdown", "json", "csv"].includes(fmt)) {
    throw new Error(
      `Unsupported --format "${flags.format}". Expected markdown, json, or csv.`
    );
  }
  return fmt;
}

function readExistingFile(filePath, label) {
  const abs = path.resolve(process.cwd(), filePath);
  if (!fs.existsSync(abs)) {
    throw new Error(`${label} not found: ${abs}`);
  }
  return { abs, content: fs.readFileSync(abs, "utf8") };
}

function loadClaim(fileArg, flags) {
  const resolvedInput = fileArg || flags.input;
  let claim;

  if (flags.imports || flags.exports) {
    const base = resolvedInput
      ? loadSingleInputFile(resolvedInput)
      : {
          config: {
            claimantName: "CSV Duty Drawback Claimant",
            importerOfRecordNumber: "00-0000000-00",
            drawbackType: "1313j1",
            filingDate: DEFAULT_FILING_DATE,
            usmcaRestrictionEnabled: true,
          },
          imports: [],
          exports: [],
        };

    if (flags.imports) {
      const { content } = readExistingFile(flags.imports, "Imports CSV file");
      base.imports = parseImportsCsv(content);
    }
    if (flags.exports) {
      const { content } = readExistingFile(flags.exports, "Exports CSV file");
      base.exports = parseExportsCsv(content);
    }
    claim = normalizeClaimInput(base);
  } else if (resolvedInput) {
    claim = normalizeClaimInput(loadSingleInputFile(resolvedInput));
  } else {
    const preset = getPresetById(flags.preset || "electronics");
    claim = normalizeClaimInput(preset);
  }

  if (flags.provision) {
    claim.config.drawbackType = resolveProvisionCode(flags.provision);
  }

  if (flags["as-of"]) {
    const asOf = String(flags["as-of"]).trim();
    if (!isValidIsoDate(asOf)) {
      throw new Error(
        `Invalid --as-of date "${flags["as-of"]}". Expected ISO format YYYY-MM-DD.`
      );
    }
    claim.config.filingDate = asOf;
  }

  if (flags["usmca-cap"]) {
    claim.config.usmcaRestrictionEnabled = true;
  }
  if (flags["no-usmca-cap"]) {
    claim.config.usmcaRestrictionEnabled = false;
  }

  return claim;
}

function loadSingleInputFile(filePath) {
  const { abs, content } = readExistingFile(filePath, "Input file");
  const ext = path.extname(abs).toLowerCase();

  if (ext === ".csv") {
    const parsed = parseCombinedCsv(content);
    return {
      config: {
        claimantName: path.basename(abs, ext),
        importerOfRecordNumber: "00-0000000-00",
        drawbackType: "1313j1",
        filingDate: DEFAULT_FILING_DATE,
        usmcaRestrictionEnabled: true,
      },
      imports: parsed.imports,
      exports: parsed.exports,
    };
  }

  try {
    return JSON.parse(content);
  } catch (err) {
    throw new Error(
      `Failed to parse JSON input "${abs}": ${err instanceof Error ? err.message : String(err)}`
    );
  }
}

function emitOutput(content, outputPath) {
  if (outputPath) {
    const abs = path.resolve(process.cwd(), outputPath);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(
      abs,
      content.endsWith("\n") ? content : `${content}\n`,
      "utf8"
    );
    console.error(`Wrote output to ${abs}`);
  } else {
    process.stdout.write(content.endsWith("\n") ? content : `${content}\n`);
  }
}

function main() {
  const { flags, positionals } = parseFlags(process.argv.slice(2));

  if (flags.version) {
    console.log(VERSION);
    return;
  }

  const knownCommands = new Set([
    "report",
    "match",
    "deadlines",
    "ineligible",
    "sample",
  ]);

  const hasExplicitInput = Boolean(
    flags.demo || flags.input || flags.preset || flags.imports || flags.exports
  );

  if (flags.help || (positionals.length === 0 && !hasExplicitInput)) {
    printHelp();
    return;
  }

  let command = "report";
  let fileArg = undefined;

  if (positionals.length > 0) {
    const firstLower = positionals[0].toLowerCase();
    if (knownCommands.has(firstLower)) {
      command = firstLower;
      fileArg = positionals[1];
    } else if (
      positionals[0].endsWith(".json") ||
      positionals[0].endsWith(".csv") ||
      fs.existsSync(path.resolve(process.cwd(), positionals[0]))
    ) {
      command = "report";
      fileArg = positionals[0];
    } else {
      throw new Error(
        `Unknown command or file "${positionals[0]}". Run "drawback --help" for usage.`
      );
    }
  }

  if (command === "sample") {
    const preset = getPresetById(flags.preset || "electronics");
    if (flags.csv || String(flags.format || "").toLowerCase() === "csv") {
      emitOutput(formatCombinedSampleCsv(preset), flags.output);
    } else {
      const payload = {
        id: preset.id,
        name: preset.name,
        summary: preset.summary,
        config: preset.config,
        imports: preset.imports,
        exports: preset.exports,
      };
      emitOutput(JSON.stringify(payload, null, 2), flags.output);
    }
    return;
  }

  const section = String(
    flags.section || (command === "report" ? "all" : command)
  ).toLowerCase();
  if (!["all", "match", "deadlines", "ineligible"].includes(section)) {
    throw new Error(
      `Unsupported --section "${flags.section}". Expected all, match, deadlines, or ineligible.`
    );
  }

  const format = resolveFormat(flags);
  const claim = loadClaim(fileArg, flags);
  const result = calculateDutyDrawback(
    claim.config,
    claim.imports,
    claim.exports
  );

  let output = "";
  if (format === "json") {
    if (section === "match") {
      output = JSON.stringify(
        {
          config: result.config,
          provision: result.provision,
          totals: result.totals,
          matches: result.matches,
          unmatchedExports: result.unmatchedExports,
          journalEntry: result.journalEntry,
          jeTotalDebitCents: result.jeTotalDebitCents,
          jeTotalCreditCents: result.jeTotalCreditCents,
          jeVarianceCents: result.jeVarianceCents,
        },
        null,
        2
      );
    } else if (section === "deadlines") {
      output = JSON.stringify(
        {
          config: result.config,
          filingDate: result.config.filingDate,
          expiredEntriesCount: result.totals.expiredEntriesCount,
          criticalEntriesCount: result.totals.criticalEntriesCount,
          warningEntriesCount: result.totals.warningEntriesCount,
          forfeitedExpiredDutyCents: result.totals.forfeitedExpiredDutyCents,
          remainingUnallocatedDutyCents:
            result.totals.remainingUnallocatedDutyCents,
          statuteSchedule: result.statuteSchedule,
        },
        null,
        2
      );
    } else if (section === "ineligible") {
      output = JSON.stringify(
        {
          config: result.config,
          provision: result.provision,
          ineligibleSec232TotalCents: result.totals.ineligibleSec232TotalCents,
          ineligibleAdCvdTotalCents: result.totals.ineligibleAdCvdTotalCents,
          ineligibleMpfTotalCents: result.totals.ineligibleMpfTotalCents,
          lesserOfReductionCents: result.totals.lesserOfReductionCents,
          usmcaCapReductionCents: result.totals.usmcaCapReductionCents,
          forfeitedExpiredDutyCents: result.totals.forfeitedExpiredDutyCents,
          cbp1PctRetentionCents: result.totals.cbp1PctRetentionCents,
          ineligibleAudit: result.ineligibleAudit,
          warnings: result.warnings,
        },
        null,
        2
      );
    } else {
      output = JSON.stringify(result, null, 2);
    }
  } else if (format === "csv") {
    if (section === "deadlines") {
      output = formatDeadlinesCsv(result);
    } else if (section === "ineligible") {
      output = formatIneligibleCsv(result);
    } else {
      output = formatMatchCsv(result);
    }
  } else {
    if (section === "match") {
      output = formatMatchMarkdown(result);
    } else if (section === "deadlines") {
      output = formatDeadlinesMarkdown(result);
    } else if (section === "ineligible") {
      output = formatIneligibleMarkdown(result);
    } else {
      output = formatFullReportMarkdown(result);
    }
  }

  emitOutput(output, flags.output);

  // CI / Audit Guardrails (exit code 2 on trigger)
  if (
    (flags["fail-on-expiring"] && result.totals.criticalEntriesCount > 0) ||
    (flags["fail-on-expired"] && result.totals.expiredEntriesCount > 0) ||
    (flags["fail-on-usmca-cap"] && result.totals.usmcaCapReductionCents > 0)
  ) {
    process.exitCode = 2;
  }
}

try {
  main();
} catch (err) {
  console.error(`Error: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
}

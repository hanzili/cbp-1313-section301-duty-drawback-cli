# cbp-1313-section301-duty-drawback-cli

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node.js >= 18](https://img.shields.io/badge/Node.js-%3E%3D18-339933.svg)](https://nodejs.org/)
[![Zero Dependencies](https://img.shields.io/badge/Dependencies-0-brightgreen.svg)](package.json)
[![Tests: 43 Passing](https://img.shields.io/badge/Tests-43%20passing-brightgreen.svg)](test/engine.test.mjs)

A zero-dependency, 100% offline Node.js CLI & ESM library (`drawback`) for US importers, supply chain controllers, trade compliance teams, and customs accountants modeling **US CBP TFTEA `19 U.S.C. §1313` Duty Drawback & Section 301 China Tariff refunds** — with **zero CBP Form 7501 entries, AES ITNs, commercial invoices, or BOM yields ever leaving your machine**.

> **Try it Free in Your Browser (100% Local, Zero Upload):** Reconcile CBP Form 7501 imports against AES exports, model 99% MFN & Section 301 recovery (`§1313(j)(1)/(j)(2)/(a)/(b)/(c)`), check TFTEA Lesser-Of & USMCA `19 CFR 182.44/45` caps, and track 5-year statute deadlines strictly inside browser RAM — zero customs data uploaded. Launch **[DutyDrawbackSheet (`https://drawback.hanzilla.co`)](https://drawback.hanzilla.co)**

> **Need 5-tab CBP Form 7551 Excel workbooks & Audit Pack PDFs for your team?** This CLI is **100% free & MIT-licensed forever**.
> For importers, trade controllers, and customs brokers wanting browser-local 5-tab CBP Form 7551 `.xlsx` workbooks & zero-watermark Audit Pack PDFs (0 bytes uploaded): **[DutyDrawbackSheet Free Demo](https://drawback.hanzilla.co)** · **[Free 7-Day Firm Trial (No Card)](https://drawback.hanzilla.co/?trial=1)** · **[One-Time Pack ($29, 25 exports, No Subscription)](https://buy.stripe.com/bJe28t9Yd5Eh4j25CjgQE0o)** · **[Trade Team & Firm Annual Unlimited ($299/yr, Stripe PDF Invoice)](https://buy.stripe.com/8x29AV8U90jXbLu0hZgQE0p)** · Use code **`HN20`** or **`FIRM20`** at checkout for **20% off**.

**More Local-First Finance Tools:** [All Tools (`tools.hanzilla.co`)](https://tools.hanzilla.co) · [StatementSheet (Bank PDF → Excel)](https://statements.hanzilla.co) · [BookBridge (CSV → QuickBooks `.qbo`)](https://qboconvert.hanzilla.co) · [SuperbillLocal (Zero-PHI Superbills)](https://superbill.hanzilla.co) · [RentRollSheet](https://rentroll.hanzilla.co) · [ASC842Sheet](https://asc842.hanzilla.co) · [CashFlow13Week](https://cashflow13.hanzilla.co) · [CapSheet](https://capsheet.hanzilla.co) · [CostSegSheet](https://costseg.hanzilla.co)

### What It Computes

1. **Full `19 U.S.C. §1313` 99% Statutory Refund Calculator (Integer-Cent Math):** Covers all five core US drawback provisions — **`§1313(j)(1)` Direct Identification Unused** (`19 CFR 190.31`), **`§1313(j)(2)` 8-Digit HTSUS Substitution Unused** (`19 CFR 190.32`), **`§1313(a)` Direct Manufacturing** (`19 CFR 190.21`) with BOM consumption multipliers, **`§1313(b)` Substitution Manufacturing** (`19 CFR 190.22`), and **`§1313(c)` Rejected / Nonconforming Merchandise** (`19 CFR 190.41`).
2. **Exact Tariff & Fee Eligibility Matrix:** Recovers **99%** of eligible **Column 1 MFN Base Duties** and **Section 301 China Tariffs (`7.5%–25%`)**, includes **Merchandise Processing Fee (MPF)** at `99%` on `§1313(j)` / `(c)` while automatically excluding MPF (`0%`) on manufacturing `§1313(a)/(b)` per `19 CFR 190.3(a)`, and strictly excludes **Section 232 Steel/Aluminum** and **AD/CVD** duties at `0%`.
3. **TFTEA Lesser-Of Rule (`19 CFR 190.32(b)`) & Basket `"Other"` HTS Check:** Automatically caps `§1313(j)(2)` substitution refunds whenever exported unit value is below imported customs value, and flags 8-digit HTS codes ending in `'00'` or `'90'` for `19 CFR 190.32(a)` 10-digit statistical verification.
4. **USMCA (`CA`/`MX`) `19 CFR 182.44` Lesser-Of Foreign Duty Cap & `19 CFR 182.45` Exception:** Caps exports to Canada and Mexico at the lesser of US 99% drawback vs. foreign customs duty paid (e.g., `$0.00` on duty-free USMCA shipments), while preserving full `99%` recovery under `19 CFR 182.45` when `§1313(j)(1)` or `§1313(c)` same-condition unused merchandise is documented.
5. **Chronological FIFO Form 7501 ↔ AES ITN Matcher, 5-Year TFTEA Statute Tracker & Balanced `$0.00` JE:** Sorts import and export lots chronologically, tracks unallocated eligible inventory balances, enforces the 5-year `19 U.S.C. §1313(r)(1)` statutory deadline (`EXPIRED` excluded & forfeited, `CRITICAL <= 90 days` urgent alert, `WARNING <= 180 days`), and generates a balanced **`$0.00` variance** Duty Refund Receivable journal entry (`1240` Receivable vs. `5190`/`5192`/`5194` COGS offsets).
6. **CI / Compliance Guardrails:** Exit code `2` triggers for automated close or trade-ops pipelines (`--fail-on-expiring`, `--fail-on-expired`, `--fail-on-usmca-cap`) plus structured `--json`, `--csv`, and Markdown output.

## Quickstart

Requires Node.js `>= 18.0.0` (zero runtime dependencies — no `npm install` needed).

```bash
# 1. Run built-in Electronics Section 301 (~$84.6K refund) demo (Full Report)
node bin/cli.mjs --demo

# 2. Structured JSON or CSV output
node bin/cli.mjs --demo --json
node bin/cli.mjs match --preset apparel --csv -o out/apparel-fifo.csv

# 3. Explore all 4 realistic presets & focused subcommands
node bin/cli.mjs --preset apparel                                # §1313(j)(2) 8-digit HTS + Lesser-Of Cap
node bin/cli.mjs ineligible --preset mfg                         # §1313(a) BOM + MPF 0% + Sec 232 & AD/CVD
node bin/cli.mjs match --preset usmca                            # USMCA 19 CFR 182.44 cap ($27.2K reduced)
node bin/cli.mjs match --preset usmca --provision j1             # Switch to §1313(j)(1) -> 19 CFR 182.45 exception!
node bin/cli.mjs deadlines --demo --as-of 2027-02-01             # Shift 5-year statute valuation date

# 4. Run against JSON or CSV inputs
node bin/cli.mjs --input samples/electronics-sec301-84k.json
node bin/cli.mjs --input samples/usmca-camx-18244.json --fail-on-usmca-cap

# 5. Run CI / audit guardrails (exit code 2 on trigger)
node bin/cli.mjs --demo --fail-on-expiring                       # Exits 2 (1 entry <= 90 days)
node bin/cli.mjs --demo --fail-on-expired                        # Exits 2 (1 entry > 5 years)
node bin/cli.mjs --preset usmca --fail-on-usmca-cap              # Exits 2 (USMCA 182.44 cap triggered)

# 6. Export starter JSON or combined CSV templates
node bin/cli.mjs sample --preset electronics > my-claim.json
node bin/cli.mjs sample --preset electronics --csv > my-claim.csv

# 7. Show all flags and options
node bin/cli.mjs --help
```

## Verified Example Output (`drawback --demo`)

### 1. Refund Waterfall, Chronological FIFO Matching & Balanced `$0.00` JE

```markdown
# CBP Form 7501 <-> AES ITN FIFO Match Schedule — Pacific Grid Electronics Corp.

- **IOR #:** `47-3829104-00` | **Provision:** **§1313(j)(1) Unused Direct** (`19 U.S.C. §1313(j)(1)` · `19 CFR 190.31`) | **As-Of / Filing Date:** `2026-12-01`
- **Matching Basis:** Direct SKU/Lot Identification (FIFO) | **MPF Eligibility:** ELIGIBLE (99%) | **USMCA 19 CFR 182.44 Cap:** ENABLED
- **Net Claimable 99% Refund:** **$84,609.79** (MFN $1,853.28 · Sec 301 $81,625.50 · MPF $1,131.01) | **1% CBP Retention:** $854.64
- **5-Year Statute Health:** 1 Expired ($9,334.58 forfeited) · 1 Critical (<=90d) · 0 Warning (<=180d) | **Unallocated Eligible Inventory Balance:** $54,813.25

| Match | Form 7501 Entry | Import Date | HTS-8 | SKU / Lot | AES ITN | Export Date | Dest | Imp Qty | Exp Qty | BOM | Gross 99% | Lesser-Of / USMCA | Net Refund |
| :---: | --- | :---: | :---: | --- | --- | :---: | :---: | ---: | ---: | ---: | ---: | --- | ---: |
| M-001 | ABC-1048291-4 (L1) | 2022-01-20 | `8517.62.00` | SW-48G-PRO | X20250914883210 | 2025-09-14 | GB | 400 | 400 | 1x | $32,118.96 | — | **$32,118.96** |
| M-002 | ABC-1312809-6 (L1) | 2025-02-10 | `8517.62.00` | SW-48G-PRO | X20250914883210 | 2025-09-14 | GB | 50 | 50 | 1x | $4,140.34 | — | **$4,140.34** |
| M-003 | ABC-1182044-8 (L1) | 2023-05-14 | `8504.40.95` | INV-5KW-HYB | X20260122994102 | 2026-01-22 | DE | 260 | 260 | 1x | $33,169.27 | — | **$33,169.27** |
| M-004 | ABC-1290411-1 (L2) | 2024-08-22 | `8471.50.01` | EDGE-AI-N4 | X20260618771245 | 2026-06-18 | AU | 110 | 110 | 1x | $15,181.22 | — | **$15,181.22** |

## Balanced $0.00 Accounting Duty Refund Receivable Journal Entry

| Account | Account Name | Debit | Credit | Memo |
| :---: | --- | ---: | ---: | --- |
| `1240` | CBP Duty Drawback Receivable | $84,609.79 |  | §1313(j)(1) Unused Direct — Claimable 99% Refund (4 FIFO match rows) |
| `5190` | Duty Drawback Recovery — MFN Base Duty (COGS Offset) |  | $1,853.28 | Column 1 MFN duty recovery (ASC 330 COGS reduction) |
| `5192` | Duty Drawback Recovery — Section 301 Tariff (COGS Offset) |  | $81,625.50 | Eligible Section 301 tariff 99% drawback recovery |
| `5194` | Duty Drawback Recovery — Eligible MPF (COGS Offset) |  | $1,131.01 | Eligible Merchandise Processing Fee 99% recovery (§1313(j)/(c)) |
| **TOTAL** | **Balanced: YES (Variance $0.00)** | **$84,609.79** | **$84,609.79** | — |
```

### 2. 5-Year TFTEA Statute & Unallocated Inventory Balance (`drawback deadlines --demo`)

```markdown
| Form 7501 Entry | Line | Import Date | 5-Yr Deadline | Days Left | Status | HTS-8 | SKU / Lot | Imp Qty | Alloc Qty | Rem Qty | Rem Eligible Duty | Forfeited (99%) |
| --- | :---: | :---: | :---: | ---: | :---: | :---: | --- | ---: | ---: | ---: | ---: | ---: |
| ABC-0984120-2 | 1 | 2021-10-12 | 2026-10-12 | -50 | **EXPIRED** | `8517.62.00` | SW-48G-PRO | 120 | 0 | 120 | $0.00 | **$9,334.58** |
| ABC-1048291-4 | 1 | 2022-01-20 | 2027-01-20 | 50 | **CRITICAL (<=90d)** | `8517.62.00` | SW-48G-PRO | 400 | 400 | 0 | $0.00 | $0.00 |
| ABC-1182044-8 | 1 | 2023-05-14 | 2028-05-14 | 530 | **SAFE** | `8504.40.95` | INV-5KW-HYB | 350 | 260 | 90 | $11,597.64 | $0.00 |
| ABC-1290411-1 | 2 | 2024-08-22 | 2029-08-22 | 995 | **SAFE** | `8471.50.01` | EDGE-AI-N4 | 300 | 110 | 190 | $26,486.99 | $0.00 |
| ABC-1312809-6 | 1 | 2025-02-10 | 2030-02-10 | 1167 | **SAFE** | `8517.62.00` | SW-48G-PRO | 250 | 50 | 200 | $16,728.62 | $0.00 |
| **TOTAL** | — | — | — | — | **1 Exp / 1 Crit** | — | — | — | — | — | **$54,813.25** | **$9,334.58** |
```

## Included Sample Datasets (`samples/`)

| Sample File | Preset Flag | Provision | Highlights |
| --- | --- | --- | --- |
| [`samples/electronics-sec301-84k.json`](samples/electronics-sec301-84k.json) | `--preset electronics` | `§1313(j)(1)` | **$84,609.79** refund (`$81,625.50` Sec 301), `$4,200.00` Sec 232 excluded, 1 expired lot (`$9,334.58` forfeited), 1 critical `<90d` alert |
| [`samples/apparel-j2-lesser-of.json`](samples/apparel-j2-lesser-of.json) | `--preset apparel` | `§1313(j)(2)` | **$36,631.89** refund via 8-digit HTS substitution across SKUs, **`$11,021.64`** TFTEA Lesser-Of cap (`19 CFR 190.32(b)`), basket `'90'` HTS warning |
| [`samples/manufacturing-a-bom-mpf.json`](samples/manufacturing-a-bom-mpf.json) | `--preset mfg` | `§1313(a)` | **$58,566.82** refund across 2x/4x/1x BOM yield multipliers, **`$1,087.69`** MPF excluded (`0%`), **`$3,600.00`** Sec 232 & **`$14,400.00`** AD/CVD excluded |
| [`samples/usmca-camx-18244.json`](samples/usmca-camx-18244.json) | `--preset usmca` | `§1313(j)(2)` | **$29,488.81** refund with **`$27,207.06`** USMCA `19 CFR 182.44` reduction (CA duty-free capped to `$0.00`, MX capped at MX duty); override `--provision j1` to unlock `19 CFR 182.45` |

## Programmatic ESM Library API

```js
import fs from "node:fs";
import {
  calculateDutyDrawback,
  normalizeClaimInput,
} from "./src/engine.mjs";

const raw = JSON.parse(
  fs.readFileSync("samples/electronics-sec301-84k.json", "utf8")
);
const claim = normalizeClaimInput(raw);
const result = calculateDutyDrawback(claim.config, claim.imports, claim.exports);

console.log({
  provision: result.provision.statute,                              // "19 U.S.C. §1313(j)(1)"
  netClaimableRefundUsd: result.totals.netClaimableRefundCents / 100, // 84609.79
  sec301RefundUsd: result.totals.netRefundSec301Cents / 100,        // 81625.5
  ineligibleSec232Usd: result.totals.ineligibleSec232TotalCents / 100, // 4200
  expiredEntries: result.totals.expiredEntriesCount,                // 1
  criticalEntries: result.totals.criticalEntriesCount,              // 1
  jeVarianceCents: result.jeVarianceCents,                          // 0
});
```

## Important Non-Customs-Broker, Non-Legal & Non-CPA Disclaimer

`cbp-1313-section301-duty-drawback-cli` is an **offline mathematical calculation and pre-filing audit utility** — it is **not** a Licensed US Customs Broker (LCB), customs trade attorney, Certified Public Accountant (CPA), or ACE CBP Form 7551 electronic filing portal.

- Actual US CBP duty drawback recovery requires valid **CBP Form 7501** entry summaries, **AES Internal Transaction Numbers (ITNs)** and proof of exportation/destruction, **CBP Manufacturing Drawback Rulings** (general or specific) for `§1313(a)/(b)`, **Accelerated Payment (AP)** / **Waiver of Prior Notice (WPN)** privileges where applicable, verification of 10-digit statistical `"Other"` basket exclusions under `19 CFR 190.32(a)`, and confirmation of current statutory/presidential tariff drawback eligibility (including Section 301, Section 232, IEEPA, and AD/CVD notices).
- All records in `samples/` and built-in presets are 100% synthetic fictional test data.

## Running Tests

```bash
npm test
# or
node --test
```

## Related Tools

- **[DutyDrawbackSheet Web Workbench (`https://drawback.hanzilla.co`)](https://drawback.hanzilla.co)** — Interactive 100% browser-local US CBP `19 U.S.C. §1313` & Section 301 Duty Drawback calculator, FIFO Form 7501 ↔ AES matcher, 5-year statute tracker, 5-tab `.xlsx` workpapers, and PDF audit packets.
- **[Hanzilla Offline Finance & Dev Tools (`https://tools.hanzilla.co`)](https://tools.hanzilla.co)** — Full directory of zero-upload local financial & engineering utilities.

## License

MIT — see [LICENSE](LICENSE).

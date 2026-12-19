#!/usr/bin/env node
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseCsv, serializeCsv } from "../src/csv.mjs";
import { processQuestionnaire, renderHtmlReport } from "../src/engine.mjs";

function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next && !next.startsWith("--")) {
        args[key] = next;
        i++;
      } else {
        args[key] = true;
      }
    } else {
      args._.push(a);
    }
  }
  return args;
}

function printHelp() {
  console.log(`TrustSheet v1.0.0 — Local-First Security Questionnaire Automation CLI

Usage:
  trustsheet fill --input <questionnaire.csv> --kb <controls.json> [options]
  trustsheet stats --kb <controls.json>

Options:
  --company <name>       Replace [COMPANY_NAME] placeholders in answers
  --out-prefix <path>    Output prefix for .csv, .report.html, and .summary.json
  --help                 Show this help message
`);
}

const args = parseArgs(process.argv.slice(2));
const cmd = args._[0];

if (!cmd || args.help || cmd === "help") {
  printHelp();
  process.exit(0);
}

if (cmd === "stats") {
  const kbPath = resolve(args.kb || "kb/controls.json");
  const kb = JSON.parse(readFileSync(kbPath, "utf8"));
  const domains = {};
  for (const c of kb.controls) domains[c.domain] = (domains[c.domain] || 0) + 1;
  console.log(`Knowledge Base: ${kb.name} (v${kb.version})`);
  console.log(`Total Controls: ${kb.controls.length}`);
  for (const [d, n] of Object.entries(domains)) console.log(`  - ${d}: ${n}`);
  process.exit(0);
}

if (cmd === "fill") {
  if (!args.input || !args.kb) {
    console.error("Error: --input and --kb are required.");
    process.exit(1);
  }
  const csvText = readFileSync(resolve(args.input), "utf8");
  const kb = JSON.parse(readFileSync(resolve(args.kb), "utf8"));
  const rows = parseCsv(csvText);
  const result = processQuestionnaire(rows, kb.controls, {
    companyName: args.company || "[COMPANY_NAME]"
  });

  const prefix = resolve(args["out-prefix"] || args.input.replace(/\.csv$/i, "") + ".filled");
  const outCsvPath = prefix + ".csv";
  const outHtmlPath = prefix + ".report.html";
  const outJsonPath = prefix + ".summary.json";

  writeFileSync(outCsvPath, serializeCsv(result.outRows), "utf8");
  writeFileSync(outHtmlPath, renderHtmlReport(result), "utf8");
  writeFileSync(outJsonPath, JSON.stringify({ companyName: result.companyName, stats: result.stats, items: result.items }, null, 2), "utf8");

  console.log("TrustSheet local auto-fill complete (zero cloud upload).");
  console.log(`  Total questions : ${result.stats.total}`);
  console.log(`  KB Coverage     : ${result.stats.coveragePct}%`);
  console.log(`  Auto-filled     : ${result.stats.autoFilled}`);
  console.log(`  Needs review    : ${result.stats.needsReview}`);
  console.log(`  Unmatched       : ${result.stats.unmatched}`);
  console.log(`  Avg confidence  : ${result.stats.avgConfidence}%`);
  console.log(`  Outputs:`);
  console.log(`    CSV    : ${outCsvPath}`);
  console.log(`    Report : ${outHtmlPath}`);
  console.log(`    JSON   : ${outJsonPath}`);
  process.exit(0);
}

console.error(`Unknown command: ${cmd}`);
printHelp();
process.exit(1);

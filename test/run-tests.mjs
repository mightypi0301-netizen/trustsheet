import assert from "node:assert/strict";
import { readFileSync, existsSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { parseCsv, serializeCsv } from "../src/csv.mjs";
import { processQuestionnaire } from "../src/engine.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
console.log("Running TrustSheet open-core test suite...");

// Test 1: RFC 4180 CSV round-trip
const sample = 'A,B,C\n1,"hello, ""world""","line1\nline2"\n';
const parsed = parseCsv(sample);
assert.equal(parsed.length, 2);
assert.equal(parsed[1][1], 'hello, "world"');
assert.equal(parsed[1][2], "line1\nline2");
assert.deepEqual(parseCsv(serializeCsv(parsed)), parsed);
console.log("  [PASS] Test 1: RFC 4180 CSV parse & serialize round-trip");

// Test 2: Open-core sample KB integrity (exactly 10 controls)
const kb = JSON.parse(readFileSync(join(root, "kb/controls.json"), "utf8"));
assert.equal(kb.controls.length, 10, "Expected 10 sample controls");
assert.equal(new Set(kb.controls.map((c) => c.id)).size, 10);
for (const c of kb.controls) assert.ok(c.id && c.domain && c.title && c.answer && c.source_file && c.last_verified);
console.log("  [PASS] Test 2: 10-control open-core sample KB integrity");

// Test 3: Matching + provenance + anti-hallucination guardrail
const rows = parseCsv(readFileSync(join(root, "samples/sig-lite-sample.csv"), "utf8"));
const result = processQuestionnaire(rows, kb.controls, { companyName: "Acme Cloud Inc." });
assert.equal(result.stats.total, 20);
const q1 = result.items.find((i) => i.id === "Q-01");
assert.equal(q1.controlId, "TS-AC-01");
assert.ok(q1.answer.includes("Acme Cloud Inc."));
assert.ok(q1.citation.includes("TS-AC-01"));
const q20 = result.items.find((i) => i.id === "Q-20");
assert.equal(q20.reviewStatus, "UNMATCHED_MANUAL_REQUIRED", "Irrelevant question must never be answered");
console.log(`  [PASS] Test 3: provenance citations & anti-hallucination guardrail (sample coverage ${result.stats.coveragePct}%)`);

// Test 4: CLI end-to-end, relative paths
const outPrefix = join(root, "samples", ".test-cli-out");
const cliOut = execFileSync(process.execPath, [
  join(root, "bin/trustsheet.mjs"), "fill",
  "--input", join(root, "samples/sig-lite-sample.csv"),
  "--kb", join(root, "kb/controls.json"),
  "--company", "Acme Cloud Inc.", "--out-prefix", outPrefix,
], { encoding: "utf8" });
assert.ok(cliOut.includes("TrustSheet local auto-fill complete"));
for (const ext of [".csv", ".report.html", ".summary.json"]) assert.ok(existsSync(outPrefix + ext));
assert.ok(readFileSync(outPrefix + ".report.html", "utf8").includes("Acme Cloud Inc."));
for (const ext of [".csv", ".report.html", ".summary.json"]) rmSync(outPrefix + ext);
console.log("  [PASS] Test 4: CLI end-to-end execution & CSV/HTML/JSON artifact generation");

console.log("\nALL TESTS PASSED (4/4).");

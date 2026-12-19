/**
 * TrustSheet Deterministic Local-First Provenance Matching Engine
 * Uses BM25 + infosec synonym expansion + framework tag matching.
 * Zero external API calls; 100% local privacy.
 */

const STOPWORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "by", "can", "do", "does", "for",
  "from", "has", "have", "how", "if", "in", "is", "it", "its", "of", "on", "or",
  "our", "please", "provide", "that", "the", "their", "this", "to", "use", "using",
  "what", "when", "where", "which", "who", "will", "with", "you", "your", "any",
  "all", "describe", "explain", "whether", "ensure", "maintained", "organization",
  "company", "vendor", "service", "system", "systems"
]);

const SYNONYM_GROUPS = [
  ["mfa", "2fa", "multifactor", "multi-factor", "totp", "webauthn", "fido2", "two-factor"],
  ["sso", "saml", "oidc", "oauth", "okta", "entra", "single-sign-on"],
  ["rbac", "least-privilege", "role-based", "authorization", "permissions", "access-control"],
  ["offboarding", "termination", "deprovisioning", "revocation", "revoked", "ex-employee"],
  ["tls", "https", "ssl", "in-transit", "transit", "transport"],
  ["aes", "aes-256", "at-rest", "encryption", "encrypted", "kms", "key-rotation"],
  ["pentest", "penetration", "red-team", "third-party-test", "pen-test"],
  ["vulnerability", "vuln", "cve", "scanning", "qualys", "nessus", "trivy", "snyk"],
  ["waf", "ddos", "firewall", "cloudflare", "network-segmentation", "vpc"],
  ["siem", "logging", "logs", "audit-trail", "monitoring", "alerting", "telemetry"],
  ["incident", "breach", "irp", "notification", "compromise", "response"],
  ["bcp", "drp", "disaster", "continuity", "rpo", "rto", "backup", "backups", "failover", "redundancy"],
  ["sdlc", "code-review", "sast", "dast", "sca", "dependency", "ci-cd", "change-management"],
  ["soc2", "soc-2", "aicpa", "type-ii", "iso27001", "iso-27001", "certification", "audit"],
  ["gdpr", "dpa", "scc", "subprocessor", "sub-processor", "dsar", "privacy", "ccpa", "cpra"],
  ["mdm", "endpoint", "edr", "antivirus", "disk-encryption", "filevault", "bitlocker"],
  ["ai", "llm", "machine-learning", "training-data", "eu-ai-act", "article-50", "transparency", "generative"]
];

const SYNONYM_MAP = new Map();
for (let g = 0; g < SYNONYM_GROUPS.length; g++) {
  const canonical = "syn_" + SYNONYM_GROUPS[g][0];
  for (const term of SYNONYM_GROUPS[g]) {
    SYNONYM_MAP.set(term, canonical);
  }
}

export function tokenize(text) {
  const raw = String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !STOPWORDS.has(t));

  const tokens = [];
  for (const t of raw) {
    tokens.push(t);
    if (SYNONYM_MAP.has(t)) {
      tokens.push(SYNONYM_MAP.get(t));
    }
    if (t.includes("-")) {
      const joined = t.replace(/-/g, "");
      if (SYNONYM_MAP.has(joined)) tokens.push(SYNONYM_MAP.get(joined));
      for (const part of t.split("-")) {
        if (part.length >= 2 && !STOPWORDS.has(part)) {
          tokens.push(part);
          if (SYNONYM_MAP.has(part)) tokens.push(SYNONYM_MAP.get(part));
        }
      }
    }
  }
  return tokens;
}

export function buildIndex(controls) {
  const docs = controls.map((ctrl) => {
    const weightedText = [
      ctrl.title,
      ctrl.title,
      ctrl.domain,
      (ctrl.keywords || []).join(" "),
      (ctrl.keywords || []).join(" "),
      (ctrl.frameworks || []).join(" "),
      ctrl.answer
    ].join(" ");
    const tokens = tokenize(weightedText);
    const tf = new Map();
    for (const tok of tokens) {
      tf.set(tok, (tf.get(tok) || 0) + 1);
    }
    return {
      ctrl,
      tokens,
      tf,
      len: tokens.length,
      keywordSet: new Set(tokenize((ctrl.keywords || []).join(" ") + " " + ctrl.title))
    };
  });

  const df = new Map();
  let totalLen = 0;
  for (const d of docs) {
    totalLen += d.len;
    for (const tok of d.tf.keys()) {
      df.set(tok, (df.get(tok) || 0) + 1);
    }
  }
  const avgLen = docs.length ? totalLen / docs.length : 1;
  return { docs, df, avgLen, N: docs.length };
}

export function matchQuestion(questionText, categoryText, index, companyName = "[COMPANY_NAME]") {
  const qTokens = tokenize((questionText || "") + " " + (categoryText || ""));
  const uniqueQ = [...new Set(qTokens)];
  if (uniqueQ.length === 0) {
    return {
      matched: false,
      reviewStatus: "UNMATCHED_MANUAL_REQUIRED",
      confidence: 0,
      complianceStatus: "Manual Review Required",
      answer: "",
      citation: "",
      controlId: "",
      frameworks: ""
    };
  }

  const k1 = 1.5;
  const b = 0.75;
  let best = null;
  let secondBestScore = 0;

  for (const doc of index.docs) {
    let bm25 = 0;
    let kwHits = 0;
    let distinctHits = 0;
    for (const tok of uniqueQ) {
      const f = doc.tf.get(tok) || 0;
      if (f === 0) continue;
      distinctHits++;
      const docFreq = index.df.get(tok) || 1;
      const idf = Math.log(1 + (index.N - docFreq + 0.5) / (docFreq + 0.5));
      bm25 += idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + b * (doc.len / index.avgLen))));
      if (doc.keywordSet.has(tok)) kwHits++;
    }
    const coverage = kwHits / Math.max(1, Math.min(uniqueQ.length, 6));
    const combined = bm25 + coverage * 4.5;

    if (!best || combined > best.score) {
      if (best) secondBestScore = best.score;
      best = { doc, score: combined, bm25, coverage, kwHits, distinctHits };
    } else if (combined > secondBestScore) {
      secondBestScore = combined;
    }
  }

  if (!best || best.score < 4.5 || best.kwHits < 1 || (best.distinctHits < 2 && best.bm25 < 7.5)) {
    return {
      matched: false,
      reviewStatus: "UNMATCHED_MANUAL_REQUIRED",
      confidence: Math.min(35, Math.round((best?.score || 0) * 10)),
      complianceStatus: "Manual Review Required",
      answer: "[NO APPROVED KB MATCH — MANUAL SME RESPONSE REQUIRED TO PREVENT HALLUCINATION]",
      citation: "NONE",
      controlId: "",
      frameworks: ""
    };
  }

  // Calibrate score to 0-99 confidence
  const marginBonus = best.score > secondBestScore * 1.18 ? 8 : 0;
  const rawConf = Math.round(Math.min(99, 28 + best.score * 4.8 + best.coverage * 18 + marginBonus));
  const ctrl = best.doc.ctrl;

  let reviewStatus = "AUTO_FILLED";
  if (rawConf < 42) {
    return {
      matched: false,
      reviewStatus: "UNMATCHED_MANUAL_REQUIRED",
      confidence: rawConf,
      complianceStatus: "Manual Review Required",
      answer: "[LOW CONFIDENCE MATCH — MANUAL SME RESPONSE REQUIRED]",
      citation: "NONE",
      controlId: "",
      frameworks: ""
    };
  } else if (rawConf < 65 || ctrl.liability_flag) {
    reviewStatus = "NEEDS_REVIEW";
  }

  const personalizedAnswer = ctrl.answer.replaceAll("[COMPANY_NAME]", companyName);
  const citation = `[${ctrl.id} | ${ctrl.source_file} | ${(ctrl.frameworks || []).join(", ")} | Verified: ${ctrl.last_verified} | Owner: ${ctrl.owner_role}]`;

  return {
    matched: true,
    reviewStatus,
    confidence: rawConf,
    complianceStatus: ctrl.status,
    answer: personalizedAnswer,
    citation,
    controlId: ctrl.id,
    controlTitle: ctrl.title,
    frameworks: (ctrl.frameworks || []).join("; "),
    liabilityFlag: Boolean(ctrl.liability_flag)
  };
}

export function detectColumns(headers) {
  const lower = headers.map((h) => String(h || "").toLowerCase().trim());
  const findCol = (patterns) => lower.findIndex((h) => patterns.some((p) => p.test(h)));

  let questionIdx = findCol([/question/, /requirement/, /control.*prompt/, /inquiry/, /item/]);
  if (questionIdx === -1) questionIdx = headers.length > 1 ? 1 : 0;

  const idIdx = findCol([/^id$/, /ref/, /number/, /#/, /code/]);
  const categoryIdx = findCol([/category/, /domain/, /section/, /topic/, /area/]);

  return { idIdx, categoryIdx, questionIdx };
}

export function processQuestionnaire(rows, controls, options = {}) {
  if (!rows || rows.length < 2) {
    throw new Error("Questionnaire CSV must contain a header row and at least one question row.");
  }
  const companyName = options.companyName || "[COMPANY_NAME]";
  const headers = rows[0];
  const { idIdx, categoryIdx, questionIdx } = detectColumns(headers);
  const index = buildIndex(controls);

  const outHeaders = [
    ...headers,
    "TrustSheet_Status",
    "TrustSheet_Answer",
    "TrustSheet_Provenance_Citation",
    "TrustSheet_Confidence_Pct",
    "TrustSheet_Review_Flag",
    "TrustSheet_Frameworks"
  ];

  const outRows = [outHeaders];
  const items = [];
  const stats = {
    total: 0,
    autoFilled: 0,
    needsReview: 0,
    unmatched: 0,
    avgConfidence: 0
  };

  let confSum = 0;

  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    const qText = row[questionIdx] || "";
    const catText = categoryIdx >= 0 ? (row[categoryIdx] || "") : "";
    const qId = idIdx >= 0 ? (row[idIdx] || `Q-${r}`) : `Q-${r}`;

    const res = matchQuestion(qText, catText, index, companyName);
    stats.total++;
    confSum += res.confidence;
    if (res.reviewStatus === "AUTO_FILLED") stats.autoFilled++;
    else if (res.reviewStatus === "NEEDS_REVIEW") stats.needsReview++;
    else stats.unmatched++;

    outRows.push([
      ...row,
      res.complianceStatus,
      res.answer,
      res.citation,
      String(res.confidence),
      res.reviewStatus,
      res.frameworks
    ]);

    items.push({
      id: qId,
      category: catText,
      question: qText,
      ...res
    });
  }

  stats.avgConfidence = stats.total ? Math.round(confSum / stats.total) : 0;
  stats.coveragePct = stats.total ? Math.round(((stats.autoFilled + stats.needsReview) / stats.total) * 100) : 0;

  return { outRows, items, stats, companyName };
}

function escapeHtml(s) {
  return String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function renderHtmlReport(result) {
  const { items, stats, companyName } = result;
  const generatedAt = new Date().toISOString();
  const rowsHtml = items
    .map((it) => {
      const badgeClass =
        it.reviewStatus === "AUTO_FILLED"
          ? "badge-ok"
          : it.reviewStatus === "NEEDS_REVIEW"
          ? "badge-warn"
          : "badge-err";
      return `<tr>
        <td><strong>${escapeHtml(it.id)}</strong><br><span class="muted">${escapeHtml(it.category)}</span></td>
        <td>${escapeHtml(it.question)}</td>
        <td><strong>${escapeHtml(it.complianceStatus)}</strong></td>
        <td>${escapeHtml(it.answer)}<div class="citation">${escapeHtml(it.citation)}</div></td>
        <td><span class="badge ${badgeClass}">${escapeHtml(it.reviewStatus)}</span><br><span class="muted">${it.confidence}% conf.</span></td>
      </tr>`;
    })
    .join("\n");

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>TrustSheet Provenance Audit Report — ${escapeHtml(companyName)}</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #111827; background: #f9fafb; margin: 0; padding: 32px; }
  .wrap { max-width: 1200px; margin: 0 auto; background: #fff; border: 1px solid #e5e7eb; border-radius: 12px; padding: 28px; }
  h1 { margin: 0 0 6px; font-size: 24px; }
  .sub { color: #6b7280; font-size: 13px; margin-bottom: 20px; }
  .kpis { display: grid; grid-template-columns: repeat(5, 1fr); gap: 12px; margin-bottom: 24px; }
  .kpi { background: #f3f4f6; border-radius: 8px; padding: 14px; }
  .kpi .v { font-size: 22px; font-weight: 700; }
  .kpi .l { font-size: 12px; color: #4b5563; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th, td { border-bottom: 1px solid #e5e7eb; padding: 10px 12px; text-align: left; vertical-align: top; }
  th { background: #f9fafb; font-weight: 600; color: #374151; }
  .citation { margin-top: 6px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; color: #1d4ed8; background: #eff6ff; padding: 4px 6px; border-radius: 4px; display: inline-block; }
  .badge { display: inline-block; padding: 3px 8px; border-radius: 999px; font-size: 11px; font-weight: 600; }
  .badge-ok { background: #dcfce7; color: #166534; }
  .badge-warn { background: #fef3c7; color: #92400e; }
  .badge-err { background: #fee2e2; color: #991b1b; }
  .muted { color: #6b7280; font-size: 11px; }
</style>
</head>
<body>
<div class="wrap">
  <h1>TrustSheet Security Questionnaire Provenance Report</h1>
  <div class="sub">Company: <strong>${escapeHtml(companyName)}</strong> &bull; Generated locally (zero cloud upload): ${escapeHtml(generatedAt)}</div>
  <div class="kpis">
    <div class="kpi"><div class="v">${stats.total}</div><div class="l">Total Questions</div></div>
    <div class="kpi"><div class="v">${stats.coveragePct}%</div><div class="l">KB Coverage</div></div>
    <div class="kpi"><div class="v">${stats.autoFilled}</div><div class="l">Auto-Filled (High Conf.)</div></div>
    <div class="kpi"><div class="v">${stats.needsReview}</div><div class="l">Needs Human Review</div></div>
    <div class="kpi"><div class="v">${stats.unmatched}</div><div class="l">Unmatched (Manual Req.)</div></div>
  </div>
  <table>
    <thead>
      <tr>
        <th style="width:10%">ID / Domain</th>
        <th style="width:26%">Buyer Question</th>
        <th style="width:10%">Status</th>
        <th style="width:40%">Approved Answer &amp; Provenance Citation</th>
        <th style="width:14%">Verification</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml}
    </tbody>
  </table>
</div>
</body>
</html>`;
}

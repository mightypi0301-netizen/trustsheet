# TrustSheet (Open Core)

**A 100% local-first security questionnaire engine.** Draft answers to SIG Lite, CAIQ, VSAQ, SOC 2 / ISO 27001 vendor questionnaires and custom security reviews from your own approved control library.

- **Zero cloud upload.** The Node.js CLI and the single-file browser workbench run entirely on your machine. Confidential buyer questionnaires never leave your laptop.
- **Zero dependencies.** Plain Node.js 18+ (ES modules). No `npm install`, no API keys, no LLM calls.
- **Provenance on every answer.** Each suggested answer cites its control ID, source policy file, framework mappings, and last-verified date.
- **No guessing.** High-liability claims are flagged `NEEDS_REVIEW`; questions with no good match are left `UNMATCHED_MANUAL_REQUIRED` for a human.

> This repository is the **free open-core edition** and ships a **10-control sample library** (access control and data protection). The full 60-control provenance library across 10 security domains is in the paid editions (see the table below).
>
> **Public site & online workbench:** https://mightypi0301-netizen.github.io/trustsheet/ · [Try the free workbench online](https://mightypi0301-netizen.github.io/trustsheet/workbench.html)  
> **Store:** [mightybyte.gumroad.com](https://mightybyte.gumroad.com) — [Solo Pro $79](https://mightybyte.gumroad.com/l/trustsheet-solo-pro) · [Team & Agency $249](https://mightybyte.gumroad.com/l/trustsheet-team-agency) · [Solo Suite Bundle $199](https://mightybyte.gumroad.com/l/compliance-suite-solo) · [Team Suite Bundle $499](https://mightybyte.gumroad.com/l/compliance-suite-team)

## Requirements

Node.js 18 or newer. Nothing else.

## Quick start

```bash
git clone https://github.com/mightypi0301-netizen/trustsheet.git
cd trustsheet

# Run the test suite (no install step)
npm test

# See the sample library summary
node bin/trustsheet.mjs stats --kb kb/controls.json

# Fill the sample SIG Lite questionnaire
node bin/trustsheet.mjs fill \
  --input samples/sig-lite-sample.csv \
  --kb kb/controls.json \
  --company "Your Company Inc." \
  --out-prefix ./filled-questionnaire
```

Outputs:

| File | Contents |
| --- | --- |
| `filled-questionnaire.csv` | The questionnaire with drafted answers, matched control IDs, and review status |
| `filled-questionnaire.report.html` | Printable provenance audit report |
| `filled-questionnaire.summary.json` | Coverage stats and per-row match details |

Or run the bundled demo: `npm run demo`.

### Browser workbench (no terminal)

Open `workbench.html` in any modern browser (hosted version: https://mightypi0301-netizen.github.io/trustsheet/workbench.html). Load a CSV, review and edit the suggested answers, and export the filled CSV or an HTML audit report. The local file works fully offline.

### Use your own control library

`kb/controls.json` is plain JSON. Replace or extend the sample controls with your own approved policy answers. TrustSheet only ever returns text from the library you give it.

## Open core vs. paid editions

| | Open Core (this repo) | [Solo Pro, $79](https://mightybyte.gumroad.com/l/trustsheet-solo-pro) | [Team & Agency, $249](https://mightybyte.gumroad.com/l/trustsheet-team-agency) |
| --- | --- | --- | --- |
| Price | Free | $79 one-time | $249 one-time |
| Zero-dependency Node.js CLI | Yes | Yes | Yes |
| Offline browser workbench | Yes | Yes | Yes |
| Provenance citations + `NEEDS_REVIEW` guardrail | Yes | Yes | Yes |
| CSV + HTML audit report export | Yes | Yes | Yes |
| Control library | 10-control sample (access control, data protection) | Full 60-control library: SOC 2, ISO 27001, SIG Lite, CAIQ v4, GDPR, CCPA, EU AI Act | Full 60-control library |
| License | Open-core sample license (evaluation) | Commercial, single company | Team / agency license, multiple seats and clients |

## Important

TrustSheet drafts answers; a human must review them before submission. Security questionnaire answers can be contractually binding. TrustSheet is not a certification, audit, or legal advice.

## License

See [`LICENSE.txt`](LICENSE.txt) (open-core sample license).

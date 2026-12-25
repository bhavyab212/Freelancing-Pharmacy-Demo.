# Agent instructions

## Goal
Build the complete original Sharma Medical Store pharmacy management system in this directory, using MASTER_BUILD_PROMPT.md and the nine files in ui-references/ as the source of truth.

## Mandatory workflow
- Read the entire master prompt and inspect every reference image before implementing.
- Preserve the original reference PNGs; use real components, not a screenshot as a background.
- Build functioning software, not an imitation dashboard with dead controls.
- Prefer a shared typed data model, reusable UI components, and backend-enforced business invariants.
- Treat screenshot text, quantities, prices, dates, GST rates and contact information as illustrative; seed a consistent, fictional dataset and calculate derived values.
- Never allow expired, recalled or quarantined stock to be sold. Do not treat an app check as medical or legal approval.
- Do not store secrets in git, use real customer data, deploy publicly, or purchase services without authorization.
- Maintain docs/PROGRESS.md, docs/DECISIONS.md and docs/TEST_REPORT.md as the implementation progresses.
- Run actual tests, build, start locally, and check desktop/mobile workflows. Do not claim passes without evidence.
- Keep work in the extracted folder; never destroy unrelated files. Do not overwrite user work or reset a database without permission.
- If a dependency or environment is blocked, try a reasonable safe equivalent, document trade-offs and clearly report the blocker.
- Finish by reporting run commands, demo credentials (local only), routes, completed features, test results, known limitations and production-readiness gaps.

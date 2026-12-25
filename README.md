# Sharma Medical Store — Pharmacy Management System Development Kit

This kit contains the nine original approved desktop UI mockups plus a one-shot build specification for a coding agent.

## Start here

1. Extract the ZIP into a new development folder.
2. Open the folder in your local coding agent (Codex, Claude Code, Antigravity, or similar).
3. Ensure the agent can inspect images and has permission to install dependencies and write files in this folder.
4. Give it the following instruction:

> Read AGENTS.md and MASTER_BUILD_PROMPT.md in full. Inspect all nine PNGs in ui-references/. Implement the complete pharmacy management system described there in the current folder, not merely a design or plan. Install the required dependencies, run database migrations, seed a coherent fictional demo, implement all workflows, test them, visually compare all nine routes to the corresponding reference images, fix defects, and leave the application running locally if possible. Do not stop after the UI or planning stage. Do not use production data or external paid services without my approval.

## Contents

- MASTER_BUILD_PROMPT.md — complete technical, visual, functional, safety, and verification specification.
- AGENTS.md — persistent agent instructions for the implementation.
- ui-references/ — all nine original 1672 × 941 PNG images, unmodified.
- ui-references/SHA256SUMS.txt — reference integrity manifest.

The screenshots are UI design references, not production medical, tax, financial, or customer data. Some screenshot numbers and dates disagree with each other; the implemented application must calculate real values consistently. The system is intended to run locally with demo data first; verify legal, security, tax and pharmacy requirements before real-world deployment. No actual application source code is included yet.

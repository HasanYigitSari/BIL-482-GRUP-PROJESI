# PA3 Task Matrix

**Project** · DAFS — Demand-Adaptive Inventory and Instant Order Fulfillment System
**Submission date** · 5 December 2026
**Version** · Task 4 review, 3 December 2026

## Table of contents

1. [Assignment workload](#1-assignment-workload)
2. [Contributions by team member](#2-contributions-by-team-member)

## 1. Assignment workload

The PA3 split assigns Tasks 1–4 to Ömer, followed by independent additions from Deren and Hasan. The acceptance-test IDs identify the checks associated with each task. Record each member’s actual work in section 2 as implementation, review and testing proceed.

| Task | Proposed lead | Expected result | Acceptance checks or deliverable |
| --- | --- | --- | --- |
| UC-01 · Manage inventory items with State | Ömer Kılınç | Batch import reports accepted and rejected entries, encrypts codes and detects duplicates. Invalidating an available item removes it from stock and preserves its record. | AT-01, AT-04, AT-12, AT-13 |
| UC-02 · Assign an item to a customer with State | Ömer Kılınç | One transaction records the customer, staff member, item and time. A matching retry returns the same assignment. Empty stock produces an immediate rejection. | AT-02, AT-03, AT-08, AT-11, AT-19 |
| UC-01–03 · Staff dashboard and API permissions | Ömer Kılınç | Viewers inspect stock, Operators manage items and customer assignments, and Administrators maintain product types and policies. Direct API requests enforce the same permissions as the dashboard. | AT-05, AT-10, AT-17, AT-19 |
| UC-03 · Configure replenishment with Strategy | Ömer Kılınç | An Administrator saves a valid per-product policy. The worker uses it on the next evaluation. Invalid input preserves the previous policy. | AT-05, AT-06, AT-16 |
| UC-04 · Integrate the PA2 worker and supplier Adapters | Ömer Kılınç | Two simulated supplier contracts feed the same protected import path. Recovery and replay preserve stock accuracy. | AT-07, AT-09, AT-13, AT-18 |
| Run acceptance checks and prepare the Excel report | All members for their components | Each executed test has steps, an executor, time, environment, expected and actual results, logs, status and notes. Record measured performance and the independent setup checks. | Excel test report, including AT-14 and AT-15 |
| Task A · Import result filtering and independent setup | Deren Berk | Add totals and rejected-row filtering, verify setup on another machine. | AT-01, AT-10, AT-15 |
| Task B · Supplier identity during retry | Hasan Yiğit Sarı | Identify the recorded supplier and verify recovery for each simulator. | AT-07, AT-09 |
| Update the design and prepare the demo | Ömer Kılınç, then each reviewer | Extend the PA2 design and diagrams, map requirements to source and test results, and verify the README walkthrough against the demo commit. | [PA3 design document](PA3%20%E2%80%93%2005.12.2026/5_Software%20Design%20Document.md) and reviewer walkthrough |

## 2. Contributions by team member

File paths in the contribution records refer to the cited revisions. The [original PA3 evidence](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/tree/5e63ac5913f1d6467d5c9473f81f03dd45899a56/docs/pa3) is archived at `5e63ac5`.

Add a row for each contribution. Identify the task or use case, the file or component, and what the member implemented, wrote, reviewed or tested. Link the supporting commit or pull request. For test execution, identify the Excel row and its logs. Record document-specific authorship in [Appendix A of the design document](PA3%20%E2%80%93%2005.12.2026/5_Software%20Design%20Document.md#appendix-a--task-matrices).

| Team member | Student number | Task and actual contribution | Files, sections or test IDs | Evidence | Status |
| --- | --- | --- | --- | --- | --- |
| Ömer Kılınç | 261111011 | Task 1 staff enrollment, permissions, encrypted imports, State transitions, dashboard, migration and design (with Codex). | `backend/api/`, `frontend/src/`, migrations 0003–0005, architecture guides, PA3 design. | [Task 1 PR #8](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/pull/8), design Appendix B and acceptance workbook rows AT-01/05/12/13. | Verified locally |
| Ömer Kılınç | 261111011 | Task 2 customer records, atomic assignment, retry handling, shared history, protected code retrieval and verification (with Codex). | `backend/api/inventory/`, migration 0006, `CustomerAssignments.tsx`, README, design §§2–11 and Appendix B. | [Task 2 PR #9](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/pull/9), API `6482e2e`, dashboard `59c534c`, verified picker `47a0878`. Workbook sheet **Task 2**, AT-02/03/04/08/11/19 and UI. | Verified locally |
| Ömer Kılınç | 261111011 | Task 3 policy settings, demand evaluation, supplier adapters and design (with Codex). | Migration 0007, inventory services, worker, StockPolicy, InventoryDemo, SRS §10.4 and design §8. | Local `3f9db862c77d`. Workbook sheet **Task 3**, AT-05/06/07/09/13/16/18. | Verified locally |
| Ömer Kılınç | 261111011 | Fixed policy conflicts, retired the duplicate target action and documented State, Strategy and Adapter (with Codex). | Inventory serializers, views, services and pattern registries, StockPolicy and inventory guide. | Local `8858fa0`, **Task 4** rows 11–12. | Verified locally |
| Ömer Kılınç | 261111011 | Integrated checks and local HTTP benchmark executed by Codex. | [Workbook](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/blob/5e63ac5913f1d6467d5c9473f81f03dd45899a56/docs/pa3/PA3%20Acceptance%20Results.xlsx), [raw AT-14 data](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/blob/5e63ac5913f1d6467d5c9473f81f03dd45899a56/docs/pa3/AT-14.csv) and staff dashboard captures. | Local `104c8cd`, **Task 4** rows 9–16 tested at `8858fa0`. Row 17 awaits two members. | AT-15 pending |
| Ömer Kılınç | 261111011 | Reconciled the PA3 design, new diagrams, contribution record and reviewer walkthrough with the implemented app (with Codex). | Design §§1–17, Figures 1–8, Appendices A–B, README and architecture index. | Local `b46eabc`, [Word](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/blob/5e63ac5913f1d6467d5c9473f81f03dd45899a56/docs/pa3/PA3%20Software%20Design%20Document.docx) and [PDF](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/blob/5e63ac5913f1d6467d5c9473f81f03dd45899a56/docs/pa3/PA3%20Software%20Design%20Document.pdf), version 0.6. | Team review pending |
| Deren Berk | 221101068 | Task A batch import accepted/rejected totals, bilingual `Show rejected only` filter preserving original row numbers, reset/empty states, documentation updates, and second-computer AT-15 setup run (Apple M4). | `StockItems` in `frontend/src/components/StaffInventory.tsx`, `frontend/src/styles.css`, design §10 & Appendices A–B, `docs/architecture/inventory.md`, `README.md`, `docs/pa3/task-a-results.md`, `docs/pa3/figures/import-filter.png`. | Commit `2641cc1` (branch `pa3-task-a-import-filter`); [Task A results](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/blob/5e63ac5913f1d6467d5c9473f81f03dd45899a56/docs/pa3/task-a-results.md) (AT-01, AT-10 Pass; AT-15 Pass at `2641cc1` with Python PATH note; final common-SHA rerun pending integration). | Verified locally, [PR #16](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/pull/16) merged |
| Hasan Yiğit Sarı | 231101050 | Task B: exposed `provider_key` on `AcquisitionSerializer`, displayed recorded supplier (`Link`/`Voucher`) during retries in `InventoryDemo.tsx`, and verified `AT-07` / `AT-09` recovery. | `backend/api/inventory/serializers.py`, `frontend/src/lib/inventory.ts`, `frontend/src/components/InventoryDemo.tsx`, `docs/architecture/inventory.md`, `docs/5_Software Design Document.md`, `docs/pa3/task-b-results.md`, `AT-07`, `AT-09` | [PR #15](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/pull/15) (issue #12), [task-b-results.md](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/blob/5e63ac5913f1d6467d5c9473f81f03dd45899a56/docs/pa3/task-b-results.md) and figures `at07-link-retry.png`, `at09-voucher-retry.png`, `at07-at09-idle.png`. | Verified locally |

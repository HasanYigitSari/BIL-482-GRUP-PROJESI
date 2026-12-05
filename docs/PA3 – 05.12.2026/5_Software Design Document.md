PROJECT ASSIGNMENT 3     /     GROUP 1

# Software Design Document

## DAFS

Demand-Adaptive Inventory and Instant Order Fulfillment System

Version 0.7   /   4 December 2026   /   Local review copy

DAFS assigns a digital item from existing stock while a separate worker replenishes the product. All four use cases run locally with synthetic data. The application has no production deployment.

Baseline application revision `8858fa0`. Task A adds import filtering in `2641cc1` and Task B adds supplier display in `323db30`. Verification records and dashboard captures `104c8cd`. The team has yet to record the two-computer setup and publish the final demo revision.

### Document contributors

| Name | Student ID | Contribution |
| --- | --- | --- |
| Ömer Kılınç | 261111011 | PA3 implementation, revised design, figures and evidence, prepared with Codex. |
| Deren Berk | 221101068 | PA2 dashboard design and workflow descriptions. PA3 Task A import totals, rejected-row filter (`StockItems`), walkthrough updates, and second-computer AT-15 run (`2641cc1`). |
| Hasan Yiğit Sarı | 231101050 | PA2 architecture and data diagrams; PA3 Task B supplier status display during retry (`provider_key` on `AcquisitionSerializer` and `InventoryDemo`). |

### Reading guide

| Sections | Subject | Pages |
| --- | --- | --- |
| 1–7 | Staff roles, architecture, components and data | 2–4 |
| 8–11 | Patterns, assignment, dashboard and API | 5–9 |
| 12–17 | Performance, verification, setup and open work | 10–12 |
| Appendices A–B | Commit register and requirement-to-test mapping | 13–15 |

## 1. System overview

An Operator imports codes into shared stock and assigns one available item to a customer. The API records the item, recipient, staff member and time together. If the product is empty, the Operator gets an immediate rejection. Supplier delays do not hold up an in-stock assignment.

## 2. System context

Staff sign in with a passkey. A customer is a recipient identified by a number and optional email. Creating a customer never creates a login. Django checks the active staff role on each protected request.

| Operation | Viewer | Operator | Admin |
| --- | --- | --- | --- |
| Read catalog and item metadata | Yes | Yes | Yes |
| Import, invalidate, assign, reveal | — | Yes | Yes |
| Maintain customers and read shared assignment history | — | Yes | Yes |
| Manage staff, products, policies and supply simulation | — | — | Yes |

## 3. Key features and functionality

| Use case | Outcome | Implementation |
| --- | --- | --- |
| UC-01 | Import and invalidate protected items. | State, [e8d160c](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/commit/e8d160c7fb2a67cf1301ec3bed7fa3232f6f3823) |
| UC-02 | Assign once and retrieve on request. | State, [6482e2e](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/commit/6482e2e3664ce89021153cc26bfbec11ffaba71c) |
| UC-03 | Select a strategy, limits and supplier. | Strategy, `3f9db86` and `8858fa0` |
| UC-04 | Replenish and recover in the background. | Adapter, [09a14a4](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/commit/09a14a41e297807d8721fedaa1bf6a491f8569c3) and `3f9db86` |

## 4. Assumptions and dependencies

One organization shares the catalog. The PA2 self-order demo is separate from customer assignment. Both suppliers run locally and issue synthetic links. PostgreSQL preserves demo records across restarts. No payment, redemption or external supplier service is involved.

Staff activation and passkey enrollment changed in [f1f592b](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/commit/f1f592b083cee2d080af3c923f2515c4dcc997ff). See Task 4 rows 14–16.

## 5. Architectural design

![Figure 1. Local processes and communication paths. The browser reaches the API through Vite.](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/blob/5e63ac5913f1d6467d5c9473f81f03dd45899a56/docs/pa3/figures/system.png?raw=true)

Figure 1. Local processes and communication paths. The browser reaches the API through Vite.

DAFS uses a layered Django application with a separate worker process. Django REST Framework (DRF) reuses Django’s session checks, models and database transactions. Keeping these boundaries in one application avoids duplicating account and allocation logic in the FastAPI service proposed in PA1.

The API can commit a replenishment job together with an assignment. The worker discovers jobs in PostgreSQL, releases its product lock before contacting a supplier and opens a new transaction to store the result. A database session lock admits one worker.

## 6. Component design

| PA1 component | Responsibility | Source and change |
| --- | --- | --- |
| CMP-01 / 02 | React sends JSON. Views check permissions and validate input. | StaffInventory, PolicyView. [e8d160c](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/commit/e8d160c7fb2a67cf1301ec3bed7fa3232f6f3823), `8858fa0` |
| CMP-03 / 04 | Protect stock, manage customers and allocate items. | store_code, assign_item. [6482e2e](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/commit/6482e2e3664ce89021153cc26bfbec11ffaba71c), `3f9db86` |
| CMP-05 | Evaluate the product’s selected stock rule. | strategies.evaluate, `3f9db86` |
| CMP-06 / 07 | Claim work, call a supplier and translate its result. | claim_next, acquire. [09a14a4](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/commit/09a14a41e297807d8721fedaa1bf6a491f8569c3), `3f9db86` |
| CMP-08 | Enforce unique items, orders and unfinished jobs. | backend/api/models.py and migrations 0002–0007 |

Backend inventory symbols are in backend/api/inventory/. Dashboard components are in frontend/src/components/. The architecture guides describe the local process boundaries.

## 7. Data design

![Figure 2. Core records. An arrow runs from an owning or referenced record to its dependents.](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/blob/5e63ac5913f1d6467d5c9473f81f03dd45899a56/docs/pa3/figures/model.png?raw=true)

Figure 2. Core records. An arrow runs from an owning or referenced record to its dependents.

### Relationships and validation

| Record | Invariant |
| --- | --- |
| Product | A unique code identifies the type. Each order, job and item refers to one product. Minimum ≤ target ≤ maximum. An adaptive minimum is positive. |
| AcquisitionJob | The job UUID is also the supplier request ID. A product has at most one unfinished job. A successful job delivers one item. Manual items have no job. |
| InventoryItem | One lifecycle state, encrypted value and globally unique fingerprint. A supplier reference is unique within that supplier. |
| Order | Each staff/request pair is unique. An item can fulfill at most one order. A customer order must be fulfilled. A PA2 self-order has no customer and can wait. |
| Customer and User | A customer has creation and update times. A staff account holds its role and references public passkey records. |

### Schema evolution

Migrations 0003–0004 protect existing PA2 values and derive item states without discarding orders ([e8d160c](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/commit/e8d160c7fb2a67cf1301ec3bed7fa3232f6f3823)). Migration 0005 removes enrollment codes ([f1f592b](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/commit/f1f592b083cee2d080af3c923f2515c4dcc997ff)). Migration 0006 adds customers ([6482e2e](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/commit/6482e2e3664ce89021153cc26bfbec11ffaba71c)). Migration 0007 keeps existing targets fixed, adds policy clocks and indexes customer assignments by product and fulfillment time (`3f9db86`).

## 8. Design patterns

### State in UC-01 and UC-02

![Figure 3. Only an Available item can change state. Both terminal records retain their fingerprint.](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/blob/5e63ac5913f1d6467d5c9473f81f03dd45899a56/docs/pa3/figures/state.png?raw=true)

Figure 3. Only an Available item can change state. Both terminal records retain their fingerprint.

STATES selects an ItemState. Available implements assign and invalidate. Assigned and Invalidated inherit rejection of further transitions. Staff assignment and PA2 fulfillment share these rules under a product lock, so neither path can reuse a terminal item.

Manual entry accepts 1–100 rows. Each trimmed code must contain 1–2,000 printable characters without whitespace. store_code encrypts it with Fernet and derives a separate HMAC-SHA256 fingerprint. A unique index rejects duplicates across products and states. Each manual row commits independently.

State and protection [e8d160c](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/commit/e8d160c7fb2a67cf1301ec3bed7fa3232f6f3823). Customer allocation [6482e2e](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/commit/6482e2e3664ce89021153cc26bfbec11ffaba71c). Shared supplier import `3f9db86`.

### Strategy in UC-03 and UC-04

evaluate selects FixedTarget or DemandAdaptive through ReplenishmentStrategy. The worker can change the stock rule without changing how it procures an item.

| Rule | Decision on the next worker visit |
| --- | --- |
| Fixed | Keep the saved target. Zero is valid. Existing items remain. |
| Peak | Count successful customer assignments in the trailing 24 hours and separately in the latest hour. If the hour exceeds 10 and available stock is below 20% of target, double up to the maximum. Allow one increase per hour. |
| Idle | With no assignments in 48 hours, halve and round down to at least the minimum. Wait 48 hours from activation, manual target change or the last automatic resize. |

FR-13 governs the conflicting PA1 §10.4 wording. A retry, rejected request or self-order adds no customer demand. At target 10, 11 assignments with 2 available leave the target unchanged. With 1 available and maximum 16, it rises to 16.

Strategy and SRS clarification `3f9db86`. Task 3 rows 11–14 and 20.

## 8. Design patterns continued

### Adapter in UC-04

![Figure 4. The job records the supplier and product reference when it is created.](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/blob/5e63ac5913f1d6467d5c9473f81f03dd45899a56/docs/pa3/figures/supplier.png?raw=true)

Figure 4. The job records the supplier and product reference when it is created.

A Link request sends a SKU and UUID string to issue_link. A Voucher request sends a catalog ID and hexadecimal reservation to reserve_voucher. Each adapter implements Provider.acquire. Both supply a ProviderItem, so the worker has one validation, storage and recovery path.

| Adapter | Successful response | Failure translation |
| --- | --- | --- |
| LinkAdapter | Converts a reference and HTTPS link into a ProviderItem. | Timeout becomes temporary. An invalid product or response is permanent. |
| VoucherAdapter | Verifies an issued serial and path, then constructs a synthetic HTTPS link. | Busy becomes temporary. An unexpected status, path or serial is permanent. |

### What happens after a failed call

claim_next rotates between products so a large target cannot monopolize the worker. It marks one job running and commits. A temporary error adds no stock. Retries wait 5, 10, 20, 40 and then 60 seconds, capped at 60. A permanent error blocks the job until an Administrator retries it.

After restart, a running job uses the same UUID and supplier (`mock` → `Link`, `voucher` → `Voucher`). For example, a `Link` job failing on attempt 1 displays `retry · Link` even if the product policy switches to `Voucher`, and a `Voucher` job displays `retry · Voucher` if switched to `Link`. complete_acquisition stores the protected item, marks success and serves waiting PA2 orders in one transaction. Replaying a completed job returns without another insert.

Durable worker [09a14a4](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/commit/09a14a41e297807d8721fedaa1bf6a491f8569c3). Both adapters and shared storage `3f9db86`. Recovery evidence `9052abe`, Task 3 rows 15–18.

## 9. Implementation notes

### One transaction per customer assignment

![Figure 5. Successful UC-02 request. Supplier acquisition runs after the product lock is released.](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/blob/5e63ac5913f1d6467d5c9473f81f03dd45899a56/docs/pa3/figures/assign-flow.png?raw=true)

Figure 5. Successful UC-02 request. Supplier acquisition runs after the product lock is released.

The dashboard stores the customer, product and request UUID in tab-scoped session storage before sending the assignment. An ambiguous response leaves the request available for retry, even after reload. Closing the tab can remove this retry aid.

| Branch | API and database behavior |
| --- | --- |
| Matching retry | Lock the staff record first. Return the original assignment with 200 even when the product is now empty. |
| Reused request ID | Changing the product or recipient, or reusing a self-order ID, returns 409 request_conflict. |
| New assignment | Lock the product. Select the oldest available item by creation time and ID. Commit its state, the fulfilled order and any needed job together. |
| Empty stock or failure | Empty stock returns 409 out_of_stock without an order. An interruption before commit rolls back the writes. |

PA2 self-orders may wait in a first-in, first-out queue and consume only supplier items. UC-02 can use either supplier stock or staff imports. The two routes share item uniqueness but have different empty-stock behavior.

Service [6482e2e](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/commit/6482e2e3664ce89021153cc26bfbec11ffaba71c). Dashboard [59c534c](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/commit/59c534caae7a2b66128f3f17b177c75a26631819) and [47a0878](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/commit/47a0878f295f01e4b722f78cbc4b0882b58f71d9). Task 2 rows 9–13 and 15.

## 10. User interface design

### Operator workflow

Choose a product in Stock inventory, import a batch and inspect its totals and numbered outcomes. `StockItems` computes accepted and rejected totals across the full batch (counting both `duplicate` and `invalid` statuses as rejected) without adding any endpoint or database field. All rows appear by default; enabling the English/Turkish **Show rejected only** (`Sadece reddedilenleri göster`) filter keeps the batch totals unchanged while preserving each rejected item’s original 1-based row number (`<li value={row.row}>` and an explicit `Row N` / `Satır N` label) and rejection reason. When an all-valid batch is filtered, the panel displays an empty-result notice (`No rejected rows in this batch.` / `Bu grupta reddedilen satır yok.`). Starting a new batch or switching products resets the filter and clears previous outcomes. Create or select a customer, then choose Assign one item. Staff can reveal the code separately and hide it again. The shared history shows metadata by default.

![Figure 6. The batch contained one valid entry, a duplicate and an invalid entry.](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/blob/5e63ac5913f1d6467d5c9473f81f03dd45899a56/docs/pa3/figures/results.png?raw=true)

Figure 6. The batch contained one valid entry, a duplicate and an invalid entry.

![Figure 6b. Filtered import outcomes showing full-batch totals (2 accepted, 2 rejected) and preserved original row numbers (Row 3 duplicate, Row 4 invalid) with Show rejected only enabled.](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/blob/5e63ac5913f1d6467d5c9473f81f03dd45899a56/docs/pa3/figures/import-filter.png?raw=true)

Figure 6b. Filtered import outcomes showing full-batch totals (2 accepted, 2 rejected) and preserved original row numbers (Row 3 duplicate, Row 4 invalid) with Show rejected only enabled.

![Figure 7. The resulting assignment links customer 1 to item 4. The code remains hidden.](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/blob/5e63ac5913f1d6467d5c9473f81f03dd45899a56/docs/pa3/figures/assign.png?raw=true)

Figure 7. The resulting assignment links customer 1 to item 4. The code remains hidden.

The Viewer sees quantities and item metadata only; import controls, totals, rejected-row filtering and customer assignment remain hidden, and imported codes are never echoed. The Administrator also sees product editing, staff activation and a replenishment policy for the selected product. Under PA2 demo orders, the simulation lets an Administrator inspect a job’s state, recorded supplier (`Link` or `Voucher`), attempt count and next retry time, pause both suppliers or fail the next attempt.

Stock screen [e8d160c](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/commit/e8d160c7fb2a67cf1301ec3bed7fa3232f6f3823). Import totals and rejected-row filter `2641cc1` (`docs/pa3/task-a-results.md`). Assignment screen [59c534c](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/commit/59c534caae7a2b66128f3f17b177c75a26631819). Picker label [47a0878](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/commit/47a0878f295f01e4b722f78cbc4b0882b58f71d9). Captures from `8858fa0` in `104c8cd`, Task 4 row 10; filtered import capture from `2641cc1` in `docs/pa3/figures/import-filter.png`.

## 11. External interfaces

The browser uses /api/v1/ with a Django session and CSRF token for writes. Inventory responses disable caching. Handled errors include a code and a message.

| Route | Contract |
| --- | --- |
| products/ and products/&lt;id&gt;/ | GET the catalog. Administrators POST product names and codes. |
| products/&lt;id&gt;/import/ | POST codes for ordered row results. GET items/ under the product for metadata. POST items/&lt;item&gt;/invalidate/ to retire an item. |
| customers/ and assignments/ | Maintain customers. POST product_id, customer_id and request_id to assign. GET paginated history. POST assignments/&lt;id&gt;/code/ to reveal. |
| products/&lt;id&gt;/policy/ | Administrator GET returns policy, hour and day counts and last resize time. POST all five settings and expected_policy. |
| demo/inventory/ | Local Administrator controls pause, resume, fail_next and retry. The old set_target action returns 400. |

### Protecting an edit from a concurrent change

Demo acquisition responses (`GET/POST /api/v1/demo/inventory/`) include the job's snapshotted `provider_key` (`mock` or `voucher`) alongside `state`, `attempts`, and `retry_at` without exposing URLs or UUIDs. Copy the last GET policy into expected_policy. Send strategy, provider_key, min_stock, target_stock and max_stock as the replacement. PolicyView locks the product and compares the five editable values. A mismatch returns 409 policy_conflict. The editor reloads and asks the Administrator to review the settings.

![Figure 8. Eleven assignments raised the target from 10 to 20 while a supplier edit was open.](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/blob/5e63ac5913f1d6467d5c9473f81f03dd45899a56/docs/pa3/figures/conflict.png?raw=true)

Figure 8. Eleven assignments raised the target from 10 to 20 while a supplier edit was open.

Policy API `3f9db86`. Conflict check and retired action `8858fa0`. Task 4 rows 11–12.

## 12. Performance considerations

### AT-14 local HTTP benchmark

Both latency limits held in a 20-second run on `8858fa0`. Chrome alternated a catalog read and an in-stock assignment every 20 ms, for 50 total requests per second. The product started with 1,000 available items and a fixed target of zero.

| Operation | Samples | Metric | Measured | Limit |
| --- | --- | --- | --- | --- |
| GET products/ | 500 | p95 | 9.2 ms | < 50 ms |
| POST assignments/ | 500 | p99 | 19.8 ms | < 150 ms |

All reads returned 200 and all assignments returned 201. Final available stock was 500. To reproduce the percentiles, sort elapsed_ms by operation in AT-14.csv and use ranks 475 and 495 respectively, counting from one.

One signed-in browser issued requests through the Vite proxy. Timing ran from the fetch call through JSON parsing. Login, CSRF token retrieval, form rendering and data preparation were outside the timed interval. This short run establishes local performance for this workload only.

Apple M5, 24 GiB, macOS 27.2.1, Chrome 158, Python 3.14.2, Django 5.2.18 and PostgreSQL 17.11. Raw samples and Task 4 row 13 in `104c8cd`.

### Limits on throughput

In AT-18 a read and an assignment took 5.53 ms together while the Voucher job was still running. This single ordering check on `3f9db86` is separate from AT-14. A single worker and per-product locks constrain throughput. A partial index supports demand queries.

## 13. Error handling and logging

Supplier failures expose fixed error codes and job IDs. A failed code reveal returns 503 and preserves the assignment. Invalid policies return 400. A conflicting save returns 409. Neither changes the saved policy.

The temporary run logs and `AcquisitionSerializer` responses contained none of the checked synthetic item values, URLs, provider references, request UUIDs, or generated key values (`AT-07` `Link` retry and `AT-09` `Voucher` retry verified in `docs/pa3/task-b-results.md`). Staff passwords are unusable. Private passkey material stays with the authenticator.

Recovery [09a14a4](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/commit/09a14a41e297807d8721fedaa1bf6a491f8569c3) and `3f9db86`. Reveal [6482e2e](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/commit/6482e2e3664ce89021153cc26bfbec11ffaba71c). Conflict `8858fa0`. Task 4 rows 14–16.

## 14. Design for testability

The implementation and verification revisions can differ. Column J gives the tested commit on each executed row. Appendix B connects those rows to the implementing symbols. Status applies to the stated scenario only.

| Sheet | Tested revision | Conditions and observation |
| --- | --- | --- |
| Task 1 | [e8d160c](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/commit/e8d160c7fb2a67cf1301ec3bed7fa3232f6f3823) | Mixed import, invalidation, retained duplicates, migration and staff roles. This run preceded the enrollment change. |
| Task 2 | [47a0878](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/commit/47a0878f295f01e4b722f78cbc4b0882b58f71d9) | With supply paused, 20 concurrent requests consumed 10 items once each. The other 10 returned out of stock. |
| Task 3 | `3f9db86` | Synthetic timestamps exercised the idle window. Both suppliers recovered once after a failure and ignored completed-job replay. |
| Task 4 | `8858fa0` | Chrome used a virtual passkey. A temporary cluster and live worker supported role, policy and benchmark checks. AT-15 is blocked. |

## 15. Deployment and installation design

DAFS runs on a developer’s machine. The README specifies macOS, Python 3.14, Node.js 24, npm, Homebrew PostgreSQL 17, make and a passkey-capable browser. Dependency versions are pinned in backend/requirements.txt and frontend/package-lock.json.

### Reviewer walkthrough

1. Run make start. It prepares local configuration, applies migrations and launches PostgreSQL, the worker, Django and Vite. Open http://localhost:5173.

2. Register a passkey. After checking the first username locally, run backend/.venv/bin/python backend/manage.py bootstrap_admin USERNAME. Activate separate Operator and Viewer accounts.

3. Follow §§10–11. Check the Viewer denial, then switch policy and observe a replacement. Run make stop to preserve the local records. make clear permanently removes this checkout’s local data and keys.

Runtime [09a14a4](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/commit/09a14a41e297807d8721fedaa1bf6a491f8569c3). Key setup [e8d160c](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/commit/e8d160c7fb2a67cf1301ec3bed7fa3232f6f3823). Enrollment [f1f592b](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/commit/f1f592b083cee2d080af3c923f2515c4dcc997ff). Keep backend/.env private and back up the inventory key separately if records must survive.

## 16. Change log

The PA3 version sequence follows the repository design. This copy supersedes the separate November planning draft. The PA2 design remains the historical record for the single-supplier prototype.

| Version | Date, 2026 | Change |
| --- | --- | --- |
| 0.1 | 18 Nov | PA3 scope and initial mapping from PA1 requirements. |
| 0.2–0.3 | 2 Dec | Staff roles and protected inventory, [e8d160c](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/commit/e8d160c7fb2a67cf1301ec3bed7fa3232f6f3823). Passkey activation without invitations, [f1f592b](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/commit/f1f592b083cee2d080af3c923f2515c4dcc997ff). [PR #8](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/pull/8) merged. |
| 0.4 | 2 Dec | Assignment API and dashboard. Design and evidence in [4a5e5d6](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/commit/4a5e5d67eee52c1adef7621c86debd69ce765bc4). [PR #9](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/pull/9) merged. |
| 0.5 | 3 Dec | Product strategies and two adapters in `3f9db86`. Verification summary in `9052abe`. |
| 0.6 | 3 Dec | Conflict handling in `8858fa0`. Integrated evidence in `104c8cd`. Updated figures and commit mapping in this edition. |
| 0.7 (Task A) | 4 Dec | Batch import totals, EN/TR rejected-row filter in `StockItems` (`2641cc1`), Figure 6b, and Deren’s independent second-computer AT-15 run (`docs/pa3/task-a-results.md`). |
| 0.7 (Task B) | 4 Dec | Recorded supplier in the acquisition summary and demo panel (`323db30`). [AT-07 and AT-09 results](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/blob/5e63ac5913f1d6467d5c9473f81f03dd45899a56/docs/pa3/task-b-results.md). |

## 17. Open issues and submission status

| PA2 issue | Resolution or remaining work |
| --- | --- |
| SDD-01 | FR-13 governs demand. Strategy rules and limits are in §8. |
| SDD-02 / 03 | Both adapters share protected storage. Task 3 rows 15–17 cover failure, recovery and duplicate rejection. |
| SDD-04 | Django/DRF implements staff roles and customer assignment. The PA2 queue remains separate. |
| SDD-05 | Local latency and delayed supply were measured on the revisions in §12. Repeat affected checks after integration. |
| SDD-06 | State, Strategy and Adapter have source comments and requirement mappings. Final GitHub links await publication. |

### Before the final demo

Record two members’ independent setup runs for AT-15. Include the [Task A](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/blob/5e63ac5913f1d6467d5c9473f81f03dd45899a56/docs/pa3/task-a-results.md) and [Task B](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/blob/5e63ac5913f1d6467d5c9473f81f03dd45899a56/docs/pa3/task-b-results.md) results in the final exports. Publish the reviewed source, update the commit references and rerun the walkthrough on the exact submitted revision.

## Appendix A — Task matrices

### Document-specific responsibility

| Contributor | Sections, figures and work | Evidence |
| --- | --- | --- |
| Ömer Kılınç | PA3 §§1–17, Figures 1–8, both appendices and verification, with Codex. PA2 service and worker design. | Register below |
| Deren Berk | PA2 interface and walkthrough. PA3 Task A import totals and rejected-row filter (`StockItems`), §10 and Figure 6b, inventory/README walkthrough updates, and second-computer AT-15 check (`docs/pa3/task-a-results.md`). | PA2 [d117699](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/commit/d11769911115db4af8f25a36a14d8f83faeee271); PA3 `2641cc1` |
| Hasan Yiğit Sarı | PA2 architecture, model and provider diagrams; PA3 Task B supplier display during retry and `AT-07` / `AT-09` verification. | PA2 [fc1539a](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/commit/fc1539a0d01eee001e3c705e1ac6488b00883246), PA3 [PR #15](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/pull/15) and [Task B results](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/blob/5e63ac5913f1d6467d5c9473f81f03dd45899a56/docs/pa3/task-b-results.md) |

### Commit register

Published hashes link to GitHub. Local hashes identify unpushed revisions on omer as of 3 December. Use git show followed by a hash to inspect the change. The [original workbook and figures](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/tree/5e63ac5913f1d6467d5c9473f81f03dd45899a56/docs/pa3) are archived at `5e63ac5`. Paths under `docs/pa3/` refer to that revision.

| Commit | Scope | Relevant change |
| --- | --- | --- |
| [09a14a4](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/commit/09a14a41e297807d8721fedaa1bf6a491f8569c3) | PA2 | Original worker, order model and recovery. |
| [e8d160c](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/commit/e8d160c7fb2a67cf1301ec3bed7fa3232f6f3823) | [PR #8](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/pull/8) | Roles, lifecycle, protected imports and migrations. |
| [f1f592b](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/commit/f1f592b083cee2d080af3c923f2515c4dcc997ff) | [PR #8](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/pull/8) | Username and passkey enrollment, staff activation. |
| [6482e2e](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/commit/6482e2e3664ce89021153cc26bfbec11ffaba71c) | [PR #9](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/pull/9) | Customer model and atomic assignment API. |
| [59c534c](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/commit/59c534caae7a2b66128f3f17b177c75a26631819) | [PR #9](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/pull/9) | Customer dashboard and code retrieval. |
| [47a0878](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/commit/47a0878f295f01e4b722f78cbc4b0882b58f71d9) | [PR #9](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/pull/9) | Accessible customer picker and Task 2 baseline. |
| [4a5e5d6](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/commit/4a5e5d67eee52c1adef7621c86debd69ce765bc4) | [PR #9](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/pull/9) | UC-02 design and verification summary. |
| `3f9db86` | Local | Strategies, suppliers, migration and policy editor. |
| `9052abe` | Local | Task 3 acceptance summary. |
| `8858fa0` | Local | Stale-edit prevention and pattern comments. |
| `104c8cd` | Local | Workbook, screenshots and benchmark samples. |
| `2641cc1` | Task A (`pa3-task-a-import-filter`) | Batch accepted/rejected totals and EN/TR `Show rejected only` filter in `StockItems` (`StaffInventory.tsx`, `styles.css`). |
| `323db30` | Task B ([PR #15](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/pull/15)) | Read-only `provider_key` on `AcquisitionSerializer` and supplier labels in `InventoryDemo`. Verification record in `bc9d8c1`. |

The repository task matrix tracks contributions across all deliverables. PA2 credit does not imply completion of a PA3 task.

## Appendix B — Requirements and test traceability

### Staff, inventory and assignment

Each row connects a PA1 requirement to its implementing symbol, commit and acceptance evidence. T1–T4 are the workbook sheets Task 1 through Task 4. The numbers following a sheet name are Excel row numbers. Column J identifies the tested revision, which can be later than the implementation commit.

| Requirement | Source and implementing commit | Check and workbook location |
| --- | --- | --- |
| FR-01–02, NFR-S02 | StaffView, StaffDetailView, AdministratorAccess and OperatorAccess. [e8d160c](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/commit/e8d160c7fb2a67cf1301ec3bed7fa3232f6f3823), [f1f592b](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/commit/f1f592b083cee2d080af3c923f2515c4dcc997ff) | AT-05 and AT-17. T1 r10, T3 r9, T4 r14–15. Role change, logout and disabled access. |
| FR-03 | save_product and ProductDetailView. [e8d160c](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/commit/e8d160c7fb2a67cf1301ec3bed7fa3232f6f3823) | AT-19. T4 r10. Administrator renamed the product. Operator write returned 403. |
| FR-04–05, NFR-S01 | import_codes, protect, ProductsView, store_code, and StockItems. [e8d160c](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/commit/e8d160c7fb2a67cf1301ec3bed7fa3232f6f3823), `3f9db86`, `2641cc1` | AT-01, AT-04, AT-13, AT-17. T1 r9, r12, T4 r9, r16, and `docs/pa3/task-a-results.md` (AT-01, `import-filter.png`). Counts, totals, encryption, duplicates and logs. |
| FR-06 | invalidate_item and Available.invalidate. [e8d160c](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/commit/e8d160c7fb2a67cf1301ec3bed7fa3232f6f3823) | AT-12. T1 r11. Stock fell by one and the terminal record remained. |
| FR-07 | CustomerSerializer and CustomerDetailView. [6482e2e](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/commit/6482e2e3664ce89021153cc26bfbec11ffaba71c) | AT-19. T2 r14. Editing optional email preserved the ID and assignment. |
| FR-08, FR-11, NFR-R01 | assign_item and Available.assign. [e8d160c](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/commit/e8d160c7fb2a67cf1301ec3bed7fa3232f6f3823), [6482e2e](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/commit/6482e2e3664ce89021153cc26bfbec11ffaba71c) | AT-02, AT-03, AT-08. T2 r9–10, r12. Allocation, empty stock and rollback. |
| FR-09 | assign_item and CustomerAssignments. [6482e2e](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/commit/6482e2e3664ce89021153cc26bfbec11ffaba71c), [59c534c](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/commit/59c534caae7a2b66128f3f17b177c75a26631819) | AT-11. T2 r13, r15. Matching retries returned one assignment. |
| FR-10 | AssignmentsView and AssignmentCodeView. [6482e2e](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/commit/6482e2e3664ce89021153cc26bfbec11ffaba71c), [59c534c](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/commit/59c534caae7a2b66128f3f17b177c75a26631819) | AT-02, AT-04. T2 r9, r11. History omits the value. Staff reveal it separately. |

UC-01 uses CMP-01, 02, 03 and 08. UC-02 also uses CMP-04. Role checks apply to all four use cases.

## Appendix B — Requirements and test traceability continued

### Replenishment and operational checks

| Requirement | Source and implementing commit | Check and workbook location |
| --- | --- | --- |
| FR-12 | PolicyView, PolicySerializer and StockPolicy. `3f9db86`, `8858fa0` | AT-05, AT-16. T3 r9–10, r19. T4 r11–12. A conflicting edit cannot replace an active policy. |
| FR-13 | demand, evaluate, FixedTarget and DemandAdaptive. `3f9db86` | AT-06, AT-16. T3 r11–13, r20. T4 r11. Boundaries, cooldown and idle reduction. |
| FR-14–15, NFR-R02 | LinkAdapter, VoucherAdapter, store_code, complete_acquisition, AcquisitionSerializer.provider_key and InventoryDemo. [09a14a4](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/commit/09a14a41e297807d8721fedaa1bf6a491f8569c3), `3f9db86`, `323db30` | AT-07, AT-09, AT-13. T3 r15–17, r20 and [task-b-results.md](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/blob/5e63ac5913f1d6467d5c9473f81f03dd45899a56/docs/pa3/task-b-results.md). Two distinct contracts, supplier identity preserved across retries. |
| FR-16 | PolicyView and claim_next. `3f9db86` | AT-06, AT-16. T3 r13–14. Lowering the target retained items and orders. |
| NFR-U01 | StaffInventory (`StockItems`) and CustomerAssignments. [e8d160c](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/commit/e8d160c7fb2a67cf1301ec3bed7fa3232f6f3823), [59c534c](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/commit/59c534caae7a2b66128f3f17b177c75a26631819), [47a0878](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/commit/47a0878f295f01e4b722f78cbc4b0882b58f71d9), `2641cc1` | AT-10. T4 r10 and `docs/pa3/task-a-results.md` (AT-10, `import-filter.png`). Operator walkthrough, EN/TR rejected-row filter, reset rules and restricted Viewer action. |
| NFR-P01 | ProductsView and assign_item. [e8d160c](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/commit/e8d160c7fb2a67cf1301ec3bed7fa3232f6f3823), [6482e2e](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/commit/6482e2e3664ce89021153cc26bfbec11ffaba71c) | AT-14. T4 r13. Per-request samples in AT-14.csv, `104c8cd`. |
| NFR-P02 | run_worker and claim_next. [09a14a4](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/commit/09a14a41e297807d8721fedaa1bf6a491f8569c3), `3f9db86` | AT-18. T3 r18. Both calls finished before supplier delivery. |
| NFR-PT01 | README and local lifecycle scripts. [09a14a4](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/commit/09a14a41e297807d8721fedaa1bf6a491f8569c3), [f1f592b](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/commit/f1f592b083cee2d080af3c923f2515c4dcc997ff), `8858fa0`, `2641cc1` | AT-15. T4 r17 and `docs/pa3/task-a-results.md` (AT-15). Second-computer fresh setup passed on Deren’s Apple M4 at `2641cc1` with macOS Python PATH note; common final-SHA run pending integration. |

UC-03 uses CMP-01, 02, 05 and 08. UC-04 uses CMP-03, 05, 06, 07 and 08.

### Source references

PA1 Project Plan, acceptance tests AT-01–10. PA1 Software Requirements Specification, §§6–7, 10–11 and AT-11–19. PA2 Software Design Document, 8 November 2026, §§1–17 and Appendices A–B.

Repository [BIL-482-GRUP-PROJESI](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI). Full application revision 8858fa0d136ebc1f38fff11764f23a1d046712b0.

### Files for review

[Editable Word copy](Software%20Design%20Document.docx) · [PDF](Software%20Design%20Document.pdf) · [Acceptance workbook](Test%20Report.xlsx) · [AT-14 samples](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/blob/5e63ac5913f1d6467d5c9473f81f03dd45899a56/docs/pa3/AT-14.csv)

[PA1 requirements](../PA1%20%E2%80%93%2011.10.2026/3_Software%20Requirements%20Specification%20Document.md) · [PA1 project plan](../PA1%20%E2%80%93%2011.10.2026/2_Project%20Plan%20Document.md) · [PA2 design](../PA2%20%E2%80%93%2008.11.2026/4_Software%20Design%20Document.md) · [Repository task matrix](../TASK_MATRIX.md) · [Architecture guides](../architecture/README.md)

[Inventory API and services](../../backend/api/inventory/) · [Models](../../backend/api/models.py) · [Dashboard components](../../frontend/src/components/) · [Local setup](../../README.md)

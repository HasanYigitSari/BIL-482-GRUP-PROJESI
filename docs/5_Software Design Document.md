# Software Design Document

**Project** · DAFS — Demand-Adaptive Inventory and Instant Order Fulfillment System
**Assignment** · PA3, due 5 December 2026
**Version** · PA3 draft 0.5, 3 December 2026
**Implementation baseline** · Task 3 on `omer`, built on [Task 2 PR #9](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/pull/9)

PA3 extends the PA2 supplier replenishment design (UC-04) to staff inventory management (UC-01), customer assignment (UC-02), and policy configuration (UC-03). The current implementation is a passkey-authenticated inventory prototype. Task 1 delivers UC-01 and staff permissions. Task 2 delivers UC-02. Task 3 delivers UC-03 and integrates both UC-04 suppliers.

The 8 November PA2 submission supplies the UC-04 architecture, component, ER, data-flow and provider diagrams, the dashboard screenshot and the previous contribution record. PA3 retains the PA2 section and issue numbers. [UC-04 diagram sources](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/tree/27210b01532d573d11647fa2507ce377cc6dcdca/docs/_assets)

## Document contributors

| Team member | Student number | PA3 contribution and evidence |
| --- | --- | --- |
| Ömer Kılınç | 261111011 | Tasks 1–3 implementation and design, prepared with Codex. See Appendix A. |
| Deren Berk | 221101068 | Pending |
| Hasan Yiğit Sarı | 231101050 | Pending |

## Table of contents

1. [System overview](#1-system-overview)
2. [System context](#2-system-context)
3. [Key features and functionality](#3-key-features-and-functionality)
4. [Assumptions and dependencies](#4-assumptions-and-dependencies)
5. [Architectural design](#5-architectural-design)
6. [Component design](#6-component-design)
7. [Data design](#7-data-design)
8. [Design patterns](#8-design-patterns)
9. [Implementation notes](#9-implementation-notes)
10. [User interface design](#10-user-interface-design)
11. [External interfaces](#11-external-interfaces)
12. [Performance considerations](#12-performance-considerations)
13. [Error handling and logging](#13-error-handling-and-logging)
14. [Design for testability](#14-design-for-testability)
15. [Deployment and installation design](#15-deployment-and-installation-design)
16. [Change log](#16-change-log)
17. [Open issues](#17-open-issues)

- [Appendix A — Task matrices](#appendix-a--task-matrices)
- [Appendix B — Requirements and test traceability](#appendix-b--requirements-and-test-traceability)

## 1. System overview

DAFS stores unique digital items for one organization. PA1 defines fulfillment as a staff member assigning an available item to a customer and retrieving its code. In the PA2 prototype, a signed-in user orders a mock link for their own account. The worker replenishes one product and fills waiting orders. [Inventory architecture](architecture/inventory.md)

## 2. System context

The PA3 actors are the Viewer, Operator and Administrator. A Viewer inspects stock. An Operator imports, invalidates and assigns items and retrieves assigned codes. An Administrator also maintains product types, staff access and policy settings. A customer is a recipient recorded by staff. Supplier simulators interact with the internal worker. [Requirements, §§5–6](3_Software%20Requirements%20Specification%20Document.md)

| Implemented action | Viewer | Operator | Administrator |
| --- | --- | --- | --- |
| Read product counts and item metadata | Yes | Yes | Yes |
| Import codes, invalidate available items, use own PA2 demo orders | — | Yes | Yes |
| Maintain customers, assign items, read shared assignment history and reveal assigned codes | — | Yes | Yes |
| Create or disable staff accounts, activate access and change roles, maintain products and policies, operate supply simulation | — | — | Yes |

## 3. Key features and functionality

| Use case | Required staff workflow | Current implementation |
| --- | --- | --- |
| UC-01 · Manage digital inventory items | Import a batch, inspect per-entry results and available stock, and invalidate an available item. | Operators import protected codes, receive row outcomes and invalidate available items. All staff can see status counts and item metadata. |
| UC-02 · Assign an item to a customer | Select a customer and product, assign one item, inspect history and retrieve the code after an access check. | Staff select or create a customer and assign an available item. History records the item, customer, staff and time. Authorized staff request the code separately. Empty stock returns an immediate rejection. |
| UC-03 · Configure replenishment policy | Select a per-product strategy and stock limits. The next worker evaluation uses the accepted settings. | Administrators select Fixed or Demand-adaptive, stock limits and the supplier for new jobs. |

## 4. Assumptions and dependencies

The design builds on React, TypeScript, Django REST Framework, PostgreSQL and the existing Python worker. Passkeys and sessions provide authentication. The API checks the active staff role on every protected operation. Demonstrations use synthetic item codes and local supplier simulators. [Authentication](architecture/authentication.md) · [Local runtime](architecture/local-runtime.md)

## 5. Architectural design

The browser calls Django through the Vite proxy. Django handles requests and stores records in PostgreSQL. The worker shares the inventory services and calls the provider outside allocation transactions. Task 1 keeps lifecycle transitions in the inventory service and retains the PA2 separation of procurement from the locking transaction. This lets an import and an assignment enforce the same item rules and lets the worker change policy independently of a supplier. [Implemented system diagram](architecture/README.md#system-map)

![PA2 deployment showing Vite, Django, PostgreSQL and the worker](_assets/uc04-system-architecture.png)

The worker retains a PostgreSQL advisory lock, claims a durable job, releases the transaction and calls the supplier. The item, job completion and any pending demo assignment commit together. This preserves the PA2 recovery behavior.

## 6. Component design

| PA1 component | PA3 design responsibility | Existing entry point |
| --- | --- | --- |
| CMP-01 and CMP-02 · Dashboard and API | Present role-appropriate actions and enforce permissions on direct API requests. | [Inventory dashboard](../frontend/src/components/Inventory.tsx) and [inventory views](../backend/api/inventory/views.py) |
| CMP-03 and CMP-04 · Inventory, customer and assignment services | Validate imports, enforce item transitions and record one customer assignment per item. | [Allocation services](../backend/api/inventory/services.py) |
| CMP-05, CMP-06 and CMP-07 · Policy, worker and suppliers | Select the saved policy, execute its decision, and translate supplier-specific responses. | [Worker](../backend/api/inventory/worker.py) and [provider interface](../backend/api/inventory/providers.py) |
| CMP-08 · Persistence | Preserve inventory, assignment history, request identity, policy settings and procurement records. | [Django models](../backend/api/models.py) |

## 7. Data design

The PA2 diagram below identifies the original product, acquisition, item and order references. In the current schema the acquisition is optional. Staff imports carry no supplier reference. A unique keyed fingerprint covers every retained row, allowing randomized Fernet ciphertext and duplicate detection across products and states.

![Original PA2 data model](_assets/uc04-data-model.png)

Migrations 0003 and 0004 encrypt each existing URL, derive the item state from its original order link, enforce unique fingerprints and remove the plaintext column. The original product, acquisition, item, account and order IDs and timestamps survive. Pending orders keep their place. Existing credentials remain bound to their owners, who start as Viewers. Administrators can promote an existing staff member before they resume legacy order activity.

Migration 0006 adds a customer with a generated ID, optional email and two timestamps. Staff identity and customer identity use separate tables. A customer assignment is a fulfilled `Order`. The existing one-to-one item link enforces uniqueness across the customer and PA2 workflows. A database check requires every order carrying a customer to be fulfilled. Earlier orders retain their original IDs and a null customer. They appear in the owner's PA2 history. [Current models](../backend/api/models.py)

```mermaid
erDiagram
    CUSTOMER o|--o{ ORDER : receives
    USER ||--o{ ORDER : records
    PRODUCT ||--o{ ACQUISITION_JOB : configures
    ACQUISITION_JOB o|--o| INVENTORY_ITEM : delivers
    PRODUCT ||--o{ ORDER : identifies
    PRODUCT ||--o{ INVENTORY_ITEM : contains
    INVENTORY_ITEM o|--o| ORDER : fulfills
```

## 8. Design patterns

| Pattern and use case | Participants and intended behavior |
| --- | --- |
| State · UC-01 and UC-02 | The inventory service delegates operations to the current item state. Available permits assignment or invalidation. Assigned and Invalidated reject further assignment and restoration. An Operator import and the supplier import must yield the same initial state. |
| Strategy · UC-03 and UC-04 | The policy service selects a fixed-target or demand-adaptive policy. Given stock, demand and validated limits, the selected policy returns a replenishment decision. The worker executes it and records the outcome. |
| Adapter · UC-04 carryover | LinkAdapter translates a pair or exception. VoucherAdapter translates a reservation envelope or busy status. Both implement Provider so recovery and protected storage are shared. |

`Available.assign` and `Available.invalidate` perform the permitted transitions. `Assigned` and `Invalidated` inherit the rejection behavior from `ItemState`. Both the staff API and the legacy allocator dispatch through `STATES` under the product lock. The same transition rules protect stock counts and order history. [State implementation](../backend/api/inventory/lifecycle.py)

```mermaid
stateDiagram-v2
    [*] --> Available : accepted import or supplier delivery
    Available --> Assigned : fulfill under product lock
    Available --> Invalidated : invalidate under product lock
```

*Task 1 item lifecycle. Both terminal states retain the encrypted record and its duplicate index.*

### Policy and supply decisions

Migration 0007 keeps existing product targets fixed and adds strategy, minimum, maximum, activation and resize times. An indexed query counts fulfilled customer orders. FR-13 governs the conflicting demand definitions in PA1 §10.4. Each successful assignment contributes once. Rejected requests, retries and PA2 self-orders add no demand.

`evaluate` delegates to [FixedTarget or DemandAdaptive](../backend/api/inventory/strategies.py). This keeps procurement independent of the stock rule. The dashboard reports 24-hour demand and its most recent hour. If the last hour exceeds ten assignments and available stock falls strictly below 20% of target, double the target at most once per hour. After 48 hours without an assignment, halve it and round down. The idle clock also requires 48 hours since activation, a manual target change or the last resize. Clamp to the saved limits. For example, 11 assignments and 1 available item at target 10 raise the target to 16 with a maximum of 16. Two available items would leave it at 10.

```mermaid
flowchart TD
    A[Administrator saves product policy] --> B[Worker locks product and evaluates Strategy]
    B --> C[Claim needed job with supplier snapshot and commit]
    C --> D{Provider registry}
    D --> E[LinkAdapter calls issue_link]
    D --> F[VoucherAdapter calls reserve_voucher]
    E --> G[Validate ProviderItem or classify failure]
    F --> G
    G -->|temporary| H[Retry same job and supplier]
    G -->|invalid| I[Block until explicit retry]
    G -->|valid| J[store_code and complete job atomically]
    H --> C
```

An attempted job keeps its UUID and supplier even after a policy change. Supplier waits hold no product lock. Completed-job replay returns without inserting again. The common fingerprint index also rejects a repeat code across jobs and staff imports.

## 9. Implementation notes

`assign_item` takes locks in staff-then-product order. It checks the authenticated staff member's request identity before inspecting available stock. The product lock serializes allocation with other staff, invalidation and the worker. The item State transition, fulfilled order and replenishment decision commit together. [Assignment service](../backend/api/inventory/services.py)

```mermaid
sequenceDiagram
    actor Staff
    participant API as Assignment API
    participant DB as PostgreSQL
    Staff->>API: Submit customer, product and request UUID
    API->>DB: Lock staff, verify role, look up UUID
    alt Matching committed request
        API-->>Staff: 200 original assignment
    else Conflicting inputs
        API-->>Staff: 409 request_conflict
    else New request
        API->>DB: Lock product and look up oldest available item
        alt Available
            API->>DB: Change item state, insert assignment, evaluate supply, commit
            API-->>Staff: 201 assignment metadata
        else Empty
            API-->>Staff: 409 out_of_stock
        end
    end
    Staff->>API: Request code for assignment ID
    API->>DB: Read linked item after role check
    API-->>Staff: Decrypted code, cache disabled
```

## 10. User interface design

The stock dashboard shows all product types, three state counts and paginated metadata. Operator controls add a multiline import and invalidation. Administrators also maintain product types and staff activation. Legacy orders and the supply simulation remain in the PA2 section. The customer panel uses the selected product, identifies recipients by ID and optional email, and retains an unconfirmed request across tab reloads. Authorized staff can reveal and hide codes in shared history. The selected product’s policy panel displays demand, limits and last resize. The simulation has its own product selector. Add screenshots of the implemented workflows alongside the PA2 dashboard figure. [Dashboard](../frontend/src/components/Inventory.tsx)

## 11. External interfaces

Under `/api/v1/`, an Operator posts `{codes: [...]}` to `products/<id>/import/`. A mixed batch returns three numbered results with the statuses accepted, duplicate and invalid. `GET products/<id>/items/` lists metadata. `POST products/<id>/items/<item>/invalidate/` returns the updated item or 409 for a terminal state. A Viewer receives 403 on either write. Staff enrollment and role updates live under `auth/staff/`. [HTTP contracts](architecture/inventory.md#http-contract)

For UC-02, `POST customers/` with `{}` creates a customer. Staff can update its email with `POST customers/12/`. An example assignment body is `{"product_id":3,"customer_id":12,"request_id":"5cf09416-4e25-45b2-9ffd-98cf61d54470"}` for `POST assignments/`. The response carries assignment and item IDs, the recipient, staff, product and assignment time. `GET assignments/` pages through the same metadata. `POST assignments/42/code/` with CSRF protection retrieves the code for assignment 42. A decryption failure returns 503 and permits another retrieval against the same assignment.

An Administrator sends the last read policy object as `expected_policy` alongside the replacement fields, for example `{"strategy":"adaptive","provider_key":"voucher","min_stock":1,"target_stock":3,"max_stock":8}` to `products/3/policy/`. A GET returns the active policy and demand counts. A 400 validation error or 409 policy conflict leaves the previous settings intact.

## 12. Performance considerations

NFR-P01 targets inventory-read p95 below 50 ms and in-stock assignment p99 below 150 ms at 50 requests per second with 1,000 items. AT-14 will measure these values. AT-18 checks that stock reads and an in-stock assignment finish while a supplier response is delayed. In the Task 3 check, a catalog read and assignment finished in 5.53 ms combined while the two-second Voucher call was still running. This single Django client observation establishes ordering. The AT-14 load test is pending.

## 13. Error handling and logging

A batch import should identify rejected entries while retaining accepted items. A failed assignment must leave stock and history consistent. An invalid policy update must preserve the prior configuration. Record identifiers and sanitized outcomes when investigating these flows. Exclude raw codes from evidence and logs. The existing worker distinguishes retryable supplier errors from blocked jobs. [Inventory recovery](architecture/inventory.md#worker-and-recovery)

## 14. Design for testability

Use synthetic codes, known starting stock, distinct staff roles and controlled supplier responses. For AT-03, pause replenishment, start with ten items and issue twenty simultaneous requests. For AT-16, save a valid policy, attempt an invalid update and inspect the next evaluation. Record the environment, executor, execution time, expected and actual results, status, logs and notes in the Excel test report. Appendix B records Tasks 1–3. Integrated PA3 execution remains scheduled for Task 4.

## 15. Deployment and installation design

The current local demo uses `make start` and `make stop`. The worker shares the project PostgreSQL cluster on port 5433 with Django. Before submission, verify the reviewer walkthrough against the demo commit and record the environment used for the test report. [Project setup](../README.md) · [Runtime guide](architecture/local-runtime.md)

## 16. Change log

| Version | Date | Change | Review |
| --- | --- | --- | --- |
| PA3 0.1 | 18 November 2026 | Extended the PA2 outline to UC-01–03 and recorded the implementation baseline, proposed pattern participants and acceptance-test mappings. | Pending |
| PA3 0.2 | 2 December 2026 | Implemented FR-01–06, retained PA2 history, and recorded Task 1 verification. | Local verification |
| PA3 0.3 | 2 December 2026 | Changed enrollment to username and passkey. Staff activation grants access after registration. | Local verification |
| PA3 0.4 | 2 December 2026 | Added the UC-02 data model, assignment sequence, API, dashboard and verification. | Local verification |
| PA3 0.5 | 3 December 2026 | Added per-product strategies, two simulator adapters and worker flow and acceptance evidence. | Local verification |

## 17. Open issues

| PA2 issue | PA3 decision or evidence needed |
| --- | --- |
| SDD-01 | Resolved in §8 and the repository SRS §10.4. Only successful customer assignments count. |
| SDD-02 | Both suppliers recovered on attempt two with the original job and supplier after a settings change. See AT-07/09. |
| SDD-03 | Both suppliers passed protected storage, replay and cross-product duplicate checks in AT-13. |
| SDD-04 | Task 1 retains Django/DRF for its established session, ORM and transaction boundaries. Staff roles are implemented. Task 2 implements customer assignment and immediate empty-stock rejection on the same stack. |
| SDD-05 | Record AT-14 and AT-18 results on the demo commit. |
| SDD-06 | Sections 8 and 9 and Appendix B map all three patterns to source and checks. Add the Task 3 permalink after publication. |

## Appendix A — Task matrices

Ömer Kılınç (with Codex) updated the staff role matrix, UC-01 workflows and API, migration design, item-state figure and Task 1 evidence. Ömer also authored the UC-02 data and sequence diagrams, dashboard and API descriptions, and Task 2 evidence. The PA2 architecture and data diagrams retain their original team attribution in the PA2 submission.

| PA3 document task | Sections | Actual contributor and evidence |
| --- | --- | --- |
| Describe the implemented workflows, diagrams and interfaces | §§1–11 | Ömer, Tasks 1–3 including the UC-03 policy and worker figure. |
| Record measured results, deployment and open issues | §§12–17 | Ömer, Tasks 1–3. Integrated checks pending. |
| Reconcile workload and requirement-to-test mappings | Appendices A–B | Ömer, Tasks 1–3. |

Record document-specific contributions here. The [PA3 task matrix](TASK_MATRIX.md) records assignment-wide contributions.

## Appendix B — Requirements and test traceability

The submission workbook **PA3 Acceptance Results.xlsx** records the tested revision in each row. Sheet **Task 1** covers inventory access and imports. Sheet **Task 2** covers customer assignment at local revision `47a0878f295f` on 2 December 2026. Sheet **Task 3** covers local revision `3f9db862c77d` on 3 December 2026. Codex ran the Django client and shell checks against a fresh PostgreSQL 17.11 cluster with the worker running. Chrome 158 used a temporary profile and virtual passkey.

| Requirement | Implemented symbol | Check and observation |
| --- | --- | --- |
| FR-01–02 | `StaffView`, `StaffDetailView`, `OperatorAccess`, `AdministratorAccess` | AT-05. Viewer stock 200 and import 403. Operator imported successfully and administration returned 403. Chrome verified role changes and disabled access. |
| FR-03–05 | `save_product`, `import_codes`, `protect`, `ProductsView` | AT-01. Three rows yielded accepted, duplicate and invalid. Available stock rose from 0 to 1. Ciphertext round trip and metadata-only responses verified. |
| FR-07 | `CustomerSerializer`, `CustomerDetailView` | AT-19, customer portion. Created customers with and without email, updated one after assignment, retained its ID and creation time, and verified the staff count stayed constant. |
| FR-08, FR-11 | `assign_item`, `Available.assign` | AT-02/03/08. Twenty simultaneous requests for ten items produced ten distinct assignments and ten out-of-stock responses. An interruption before insert rolled back the item transition. |
| FR-09 | `assign_item`, `CustomerAssignments` | AT-11. Six matching simultaneous requests returned one ID. Changed inputs conflicted. Chrome recovered the original ID after a dropped response and reload. |
| FR-10, NFR-S01 | `AssignmentsView`, `AssignmentCodeView` | AT-02/04. Shared history contained metadata. Authorized staff retrieved the original code, Viewer access returned 403 and signed-out access returned 401. A failed reveal left the assignment intact. |
| FR-06 | `invalidate_item`, `Available.invalidate` | AT-12. Available stock fell from 1 to 0. The invalidated row remained. Repeat invalidation and invalidation of an assigned item returned 409. |
| FR-04, FR-15 | `InventoryItem.fingerprint`, `complete_acquisition` | AT-13, Task 1 scope. Reimport against all three states added no item. Replaying one completed supplier job retained a single item. |


| Use case | Requirement | Implemented symbols | PA1 acceptance checks | PA3 evidence |
| --- | --- | --- | --- | --- |
| UC-01 · State | FR-03–06 | `InventoryItem`, `available_items`, `complete_acquisition` | AT-01, AT-04, AT-10, AT-12, AT-13, AT-19 | Task 1 evidence above. Integrated checks pending. |
| UC-02 · State | FR-07–11 | `Order`, `assign_item`, `Available.assign` | AT-02, AT-03, AT-04, AT-05, AT-08, AT-10, AT-11, AT-19 | Task 2 evidence above and workbook rows AT-02/03/04/08/11/19. Integrated walkthrough remains under Task 4. |
| UC-03 · Strategy | FR-12, FR-13, FR-16 | `PolicyView`, `FixedTarget`, `DemandAdaptive`, `claim_next` | AT-05, AT-06, AT-16 | Task 3 rows 9–14, 19–20. Unauthorized requests and eight invalid changes were rejected. The burst hit the cap at 16. Synthetic timestamps exercised 48-hour reductions from 9 to 4 to 3. Lowering targets retained items and assignments. |
| UC-04 integration · Adapter and Strategy | FR-04, FR-13–16 | `LinkAdapter`, `VoucherAdapter`, `store_code`, `AcquisitionJob` | AT-01, AT-06, AT-07, AT-09, AT-13, AT-18 | Task 1 imports and Task 3 rows 11–20. Each supplier failed without adding stock, recovered once and ignored completed-job replay. See §12 for delayed supply. |
| Staff access and operational checks | FR-01–02, NFR-S01–02, NFR-P01–02, NFR-PT01 | Passkey sessions, PostgreSQL and lifecycle scripts | AT-04, AT-05, AT-14, AT-15, AT-17, AT-18 | Tasks 1–3 cover role checks and delayed supply. Integrated checks remain under Task 4. |

[PA1 project plan and acceptance tests](2_Project%20Plan%20Document.md) · [Software requirements and traceability](3_Software%20Requirements%20Specification%20Document.md) · [PA2 software design draft](4_Software%20Design%20Document.md)

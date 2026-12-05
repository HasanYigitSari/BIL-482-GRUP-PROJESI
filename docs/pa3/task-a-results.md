# PA3 Task A — Acceptance Verification Results

**Owner** · Deren Berk (`221101068`)  
**Scope** · UC-01 (`FR-04`, `FR-05`), `NFR-U01`, and independent second-computer setup (`NFR-PT01`)  
**Baseline** · `main` `3a753dd` (PR [#10](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/pull/10), head `1fbe08f`)  
**Tested application revision** · `2641cc1e49829e5c771c80829d40324346051029` (`2641cc1`, branch `pa3-task-a-import-filter`)  
**Changed symbols** · `StockItems` in `frontend/src/components/StaffInventory.tsx` and import-result styles in `frontend/src/styles.css`  
**Executor** · Deren Berk (`221101068`)  
**Execution timestamp** · `2026-12-04 19:12:43+03:00` – `2026-12-04 19:24:35+03:00` (`UTC+03:00`, Europe/Istanbul)  
**Environment** · Apple M4 (`arm64`), 16 GiB RAM, macOS 27.0.1 (Build `26A434`), Google Chrome `158.0.8127.89` (with W3C/CDP virtual CTAP2 passkey authenticator per isolated browser profile), Homebrew Python `3.11.15` (system `/usr/bin/python3` is `3.9.6`), Node.js `v26.13.0`, npm `11.20.0`, Django `5.2.18`, PostgreSQL `17.11` (Homebrew)

> All runs used synthetic placeholder strings and isolated local databases. No imported codes, passkey private material, or `INVENTORY_MASTER_KEY` values appear in screenshots or logs.

---

## Summary

| Acceptance ID | Requirement(s) | Tested SHA | Status | Evidence |
| --- | --- | --- | --- | --- |
| AT-01 | UC-01, FR-04, FR-05 | `2641cc1` | **Pass** | [`docs/pa3/figures/import-filter.png`](figures/import-filter.png), `npm --prefix frontend run build` |
| AT-10 | UC-01, NFR-U01 | `2641cc1` | **Pass** | [`docs/pa3/figures/import-filter.png`](figures/import-filter.png), EN/TR filter & Viewer `403` verification |
| AT-15 | NFR-PT01 | `2641cc1` | **Pass (with setup note; rerun pending final agreed SHA)** | Fresh checkout run on second computer (Apple M4 vs. Ömer’s Apple M5); see setup correction below |

---

## AT-01 — Batch Import Totals, Duplicate/Invalid Rejection, and Non-Echoing

- **Tested SHA**: `2641cc1e49829e5c771c80829d40324346051029` (`2641cc1`)
- **Executor**: Deren Berk (`221101068`)
- **Date / Time**: `2026-12-04 19:24:20+03:00` – `2026-12-04 19:24:30+03:00`
- **Machine & Versions**: Apple M4, 16 GiB, macOS 27.0.1, Chrome 158.0.8127.89, Python 3.11.15, Node.js v26.13.0, Django 5.2.18, PostgreSQL 17.11
- **Status**: **Pass**

### Steps
1. Signed in as Administrator (`deren_admin`) and created a fresh product `Task A Workshop` (`task-a-workshop`) with fixed target `0`.
2. Enrolled and activated an Operator account (`deren_op`) in an isolated browser profile.
3. As Operator, selected `Task A Workshop (task-a-workshop)` (initial counts: `Available 0`, `Assigned 0`, `Invalidated 0`).
4. Imported four synthetic lines in exact order:
   - Row 1: distinct valid synthetic code #1
   - Row 2: distinct valid synthetic code #2
   - Row 3: exact repeat of Row 1
   - Row 4: synthetic string containing an internal space
5. Inspected batch totals, available stock count, ordered row results, and rendered DOM text.
6. Imported a second all-valid batch of two distinct synthetic codes and re-checked totals and stock counts.
7. Ran `npm --prefix frontend run typecheck` and `npm --prefix frontend run build`, plus scanned `.local/{startup,backend,inventory,postgres}.log` for any synthetic code string.

### Expected Results
- Batch 1 reports `2 accepted` and `2 rejected` (both duplicate and invalid count as rejected); available stock rises by `+2` (`0 → 2`).
- All four rows are visible by default with their 1-based original row numbers (`Row 1`–`Row 4`) and per-row statuses (`Accepted`, `Accepted`, `Rejected · duplicate code`, `Rejected · invalid format`).
- Batch 2 reports `2 accepted` and `0 rejected`; available stock rises by `+2` (`2 → 4`).
- None of the imported synthetic values are echoed in the DOM or written to any local log file.
- Frontend TypeScript check and production Vite build pass with exit code 0.

### Observed Results
- Batch 1 reported totals `2 accepted` and `2 rejected`; stock counts updated to `Available 2`, `Assigned 0`, `Invalidated 0` (`+2`).
- Default unfiltered view rendered all four items with `value=1..4`:
  - `Row 1 — Accepted`
  - `Row 2 — Accepted`
  - `Row 3 — Rejected · duplicate code`
  - `Row 4 — Rejected · invalid format`
- Batch 2 reported `2 accepted` and `0 rejected`; available stock rose to `4` (`+2`).
- DOM text scan confirmed `0` echoed synthetic codes; log scan across `startup.log`, `backend.log`, `inventory.log`, and `postgres.log` confirmed `0` synthetic code occurrences.
- `npm --prefix frontend run typecheck && npm --prefix frontend run build` passed cleanly (`125 modules transformed`, `0` errors).

### Sanitized Evidence
- Screenshot: [`docs/pa3/figures/import-filter.png`](figures/import-filter.png) (captured in EN while filtered, showing `2 accepted`, `2 rejected`, `Show rejected only` enabled, and original rows `Row 3 — Rejected · duplicate code` and `Row 4 — Rejected · invalid format`; no imported codes visible).

---

## AT-10 — Rejected-Row Filter Usability, Bilingual Labels, Reset Behavior, and Viewer Restriction

- **Tested SHA**: `2641cc1e49829e5c771c80829d40324346051029` (`2641cc1`)
- **Executor**: Deren Berk (`221101068`)
- **Date / Time**: `2026-12-04 19:24:25+03:00` – `2026-12-04 19:24:34+03:00`
- **Machine & Versions**: Apple M4, 16 GiB, macOS 27.0.1, Chrome 158.0.8127.89, Python 3.11.15, Node.js v26.13.0, Django 5.2.18, PostgreSQL 17.11
- **Status**: **Pass**

### Steps
1. Immediately after Batch 1 in AT-01 (default state: `Show rejected only` unchecked, 4 rows visible), enabled the `Show rejected only` checkbox.
2. Verified totals, visible list items, HTML `<li value>` attributes, and displayed row labels in English (`EN`).
3. Switched the dashboard language toggle to Turkish (`TR`) while the filter remained active and verified Turkish totals, filter label, and row labels.
4. Switched back to `EN`, disabled `Show rejected only`, and confirmed all four rows returned.
5. Re-enabled `Show rejected only`, submitted the all-valid Batch 2, confirmed the filter automatically reset to unchecked, then re-enabled `Show rejected only` to check the empty rejected state in both `EN` and `TR`.
6. Switched the selected product from `Task A Workshop` to `Demo digital link` and back, verifying that the filter and previous batch results reset cleanly.
7. Signed in as an activated Viewer (`deren_viewer`) in a separate isolated browser profile, selected `Task A Workshop`, checked the UI for hidden import/filter/assignment controls, and sent a CSRF-authenticated direct `POST /api/v1/products/2/import/` request.

### Expected Results
- Enabling `Show rejected only` keeps totals at `2 accepted` / `2 rejected` and displays only `Row 3 — Rejected · duplicate code` (`value=3`) and `Row 4 — Rejected · invalid format` (`value=4`).
- In Turkish (`TR`), the control reads `Sadece reddedilenleri göster`, totals read `2 kabul edildi` / `2 reddedildi`, and filtered rows show `Satır 3 — Reddedildi · yinelenen kod` and `Satır 4 — Reddedildi · geçersiz biçim`.
- Disabling the filter restores all four rows (`Row 1`–`Row 4`).
- Submitting a new batch resets `Show rejected only` to unchecked; enabling the filter on an all-valid batch keeps totals at `2 accepted` / `0 rejected` and displays an empty-state message (`No rejected rows in this batch.` / `Bu grupta reddedilen satır yok.`).
- Switching products clears batch results and resets the filter.
- Viewer sees only stock quantities and item metadata; import form, totals, and filter controls are absent from the DOM, and direct `POST /api/v1/products/2/import/` returns HTTP `403`.

### Observed Results
- All assertions passed:
  - Filtered EN: totals `["2 accepted", "2 rejected"]`, `checked: true`, rows `[{value: 3, text: "Row 3—Rejected · duplicate code"}, {value: 4, text: "Row 4—Rejected · invalid format"}]`.
  - Filtered TR: totals `["2 kabul edildi", "2 reddedildi"]`, label `"Sadece reddedilenleri göster"`, rows `[{value: 3, text: "Satır 3—Reddedildi · yinelenen kod"}, {value: 4, text: "Satır 4—Reddedildi · geçersiz biçim"}]`.
  - Unchecked filter: all 4 rows returned (`Row 1`–`Row 4`).
  - New all-valid batch: filter auto-reset (`checked: false`); re-checking displayed `"No rejected rows in this batch."` (EN) and `"Bu grupta reddedilen satır yok."` (TR) with totals unchanged (`2 accepted`, `0 rejected`).
  - Product switch to `demo-link` and back: `.import-results` unmounted and stayed cleared.
  - Viewer (`deren_viewer`): `hasImportTextarea: false`, `hasImportButton: false`, `hasImportResults: false`, `hasFilterToggle: false`, `hasAssignSection: false`; `itemRows: 4` metadata rows visible; direct CSRF-authenticated `POST /api/v1/products/2/import/` returned HTTP `403` (`{"code":"permission_denied","message":"You do not have permission to perform this action."}`).

### Sanitized Evidence
- Screenshot: [`docs/pa3/figures/import-filter.png`](figures/import-filter.png).

---

## AT-15 — Independent Second-Computer Setup Verification

- **Tested SHA**: `2641cc1e49829e5c771c80829d40324346051029` (`2641cc1`)
- **Executor**: Deren Berk (`221101068`) — independent machine from Ömer Kılınç (Apple M5, macOS 27.2.1)
- **Date / Time**: `2026-12-04 19:12:25+03:00` – `2026-12-04 19:25:01+03:00`
- **Machine & Versions**: Apple M4 (`arm64`), 16 GiB RAM, macOS 27.0.1 (`26A434`), Chrome 158.0.8127.89, Homebrew Python 3.11.15 (macOS system `/usr/bin/python3` is 3.9.6), Node.js v26.13.0, npm 11.20.0, Django 5.2.18, PostgreSQL 17.11 (Homebrew)
- **Status**: **Pass (on `2641cc1` with PATH setup note; final common-SHA rerun pending team integration)**

### Steps
1. Created a fresh clone of the repository at commit `2641cc1` in a separate temporary checkout (`/tmp/bil482-at15-fresh`) with no pre-existing `.local`, `backend/.env`, `backend/.venv`, or `frontend/node_modules`.
2. Ran `make start` per `README.md`.
3. Observed dependency installation failure when `python3` resolved to macOS system Python `3.9.6` (`/usr/bin/python3`); cleared with `make clear`, prepended Homebrew Python `3.11.15` (`/opt/homebrew/opt/python@3.11/libexec/bin`) to `PATH`, and re-ran `make start`.
4. Enrolled first staff account (`deren_admin`) via `/signup`, promoted it via `backend/.venv/bin/python backend/manage.py bootstrap_admin deren_admin`, and signed in via `/signin`.
5. Created product `Task A Workshop` (`task-a-workshop`), enrolled and activated `deren_op` (`Operator`) and `deren_viewer` (`Viewer`) from **Staff access**.
6. As `deren_op`, imported synthetic items into `Task A Workshop`, created a synthetic customer (`at15-customer@example.invalid`), assigned one item (`Assign one item`), verified **Assignment history** metadata (`#1`, `Task A Workshop · #4`, customer `#1`, staff `deren_op`, timestamp, code hidden by default), clicked **Reveal code** to confirm delivery of the oldest available synthetic item, and clicked **Hide code**.
7. Stopped services cleanly with `make stop` and verified no synthetic codes appeared in `.local/*.log`.

### Expected Results
- Fresh checkout initializes PostgreSQL, generates local secrets (`backend/.env`), runs migrations, and starts PostgreSQL (`5433`), inventory worker, Django API (`8000`), and Vite frontend (`5173`).
- Staff enrollment, administrator bootstrap/activation, synthetic import, customer assignment, and assignment history verification succeed end-to-end.
- Any environment-specific setup correction or blocker is documented.

### Observed Results
- **Setup correction observed**: On macOS with Command Line Tools installed, `/usr/bin/python3` (`3.9.6`) precedes Homebrew Python unless Homebrew’s `python@3.x/libexec/bin` is on `PATH`. Running `make start` directly with Python `3.9.6` failed during `pip install -r backend/requirements.txt` with `No matching distribution found for asgiref==3.13.0` (which requires Python >= 3.10). After running `make clear` and prepending `/opt/homebrew/opt/python@3.11/libexec/bin` to `PATH` (`Python 3.11.15`), `make start` installed all pinned backend and frontend dependencies, initialized the isolated PostgreSQL 17.11 cluster, applied migrations `0001`–`0007`, and passed all readiness checks cleanly.
- **End-to-end workflow**: Staff enrollment, `bootstrap_admin deren_admin`, Operator/Viewer activation, synthetic import, customer creation (`Customer #1`), atomic assignment (`Assignment #1 recorded for customer #1.`), stock decrement (`4 → 3 available`, `0 → 1 assigned`), shared history display (`#1 · Task A Workshop · #4 · #1 · deren_op · 12/4/2026, 7:24:32 PM`), explicit code reveal/hide, and clean `make stop` all passed.
- **Coordination note**: This independent run verified Deren’s second machine at commit `2641cc1` (Task A branch). Once Task A and Task B merge and Ömer confirms the final agreed team application SHA, Deren will repeat AT-15 on that exact SHA so both members’ runs share the same final commit before closing the issue.

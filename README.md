# Talebe Uyarlanabilir Envanter ve Anlık Sipariş Karşılama Sistemi

This course project develops a digital inventory and order fulfillment system for one organization. Its goal is to store unique digital products, assign them to customers, and replenish shared inventory according to demand. This repository includes the course documents and the runnable **Inventory Manager** prototype.

## Group 1 — Members

| Name             | Student Number |
| ---------------- | -------------- |
| Ömer Kılınç      | 261111011      |
| Deren Berk       | 221101068      |
| Hasan Yiğit Sarı | 231101050      |

## Current implementation

The prototype uses React, TypeScript, and Vite for the browser UI, Django REST Framework and WebAuthn for the API and passkey accounts, and PostgreSQL for persistent data. A separate Python worker fulfills pending orders and replenishes stock.

- Register a passkey with a username. An Administrator activates new staff access. Existing passkeys continue to sign in.
- View product quantities and paginated item metadata as a Viewer.
- Import a batch of digital codes and invalidate available items as an Operator. Accepted codes are encrypted and globally deduplicated across retained states.
- Create, activate or disable staff, assign roles, maintain product types and manage the local supply simulation as an Administrator.
- Use the PA2 demo to order a synthetic supplier link and explicitly reveal your own fulfilled order. The worker retries durable jobs with the original supplier.

Operators and Administrators can assign stock to customers and retrieve assigned codes. Administrators configure fixed or adaptive targets and select either local supplier per product. The [architecture guides](docs/architecture/README.md) describe the implemented Django/DRF system. Demo links use `example.invalid`. Retain the enrolled passkey for each development account.

## Prerequisites

Use Python 3.14 (or Homebrew Python 3.11+ on `PATH` ahead of macOS’s system `/usr/bin/python3` 3.9), Node.js 24 with npm, PostgreSQL 17, and a current browser with a passkey provider or compatible security key. The local setup uses macOS with Homebrew PostgreSQL and requires `make`, `bash`, `python3`, `node`, `npm`, `initdb`, `pg_ctl`, `ps`, and `lsof` on `PATH`. The lifecycle scripts use POSIX process management and Unix sockets.

The first startup needs internet access to install the pinned Python and Node dependencies. The frontend and backend dependencies, local secrets, and project database are prepared by `make start`.

## Run locally

From the directory containing this checkout, run the following commands.

```sh
cd BIL-482-GRUP-PROJESI
make start
```

If the original `inventory-manager` checkout is running, run `make stop` from that checkout first. Both checkouts use the same local ports. Each checkout creates its own database and configuration, so the first start here creates a fresh environment and accounts must be registered here.

Open [http://localhost:5173](http://localhost:5173) using that exact hostname and port for passkey authentication. The services run in the background and the command returns to your terminal.

Startup prints a concise service summary with process IDs and local addresses after readiness checks pass. Dependency installation, configuration, database initialization, and migration output go to `.local/startup.log`. A failed startup prints the failed step and the log location. Running `make start` again shows the status of healthy existing services.

Run all lifecycle commands from this repository's root.

| Command      | What it does                                                                                                                                                                                                               |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `make start` | Installs missing or changed dependencies, prepares local secrets and PostgreSQL, creates the database if needed, applies migrations, and starts the inventory worker, backend and frontend in the background.              |
| `make stop`  | Stops the worker, frontend and backend (including reload workers), then this project's PostgreSQL. Preserves accounts, inventory, orders, secrets, and installed dependencies. Safe to repeat.                             |
| `make clear` | Stops everything first, then permanently deletes this project's database, generated secrets, installed dependencies, logs, builds, and caches. Source, migrations, and dependency lockfiles are preserved. Safe to repeat. |

These commands invoke [start.sh](scripts/start.sh), [stop.sh](scripts/stop.sh), and [clear.sh](scripts/clear.sh), respectively. Each shell script also works when invoked directly from another directory.

`make start` works both after `make stop` and after `make clear`. It preserves an existing database, reuses healthy running services, and repairs partial startup by restarting the app processes. Startup failures stop the app processes and any database newly started by that invocation. Logs are retained for inspection.

| Component | Local address |
| --- | --- |
| Browser UI | `http://localhost:5173` |
| Django API | `http://127.0.0.1:8000` |
| PostgreSQL | `127.0.0.1:5433` |

Vite forwards browser requests under `/api/` to Django. The inventory worker runs as a separate process. An occupied port causes startup to report an error.

Database storage lives in `.local/postgres`, with process state and worker readiness under `.local/run`. Setup output goes to `.local/startup.log`, and service logs go to `.local/backend.log`, `.local/frontend.log`, `.local/inventory.log`, and `.local/postgres.log`. Dependencies and configuration live in `backend/.venv`, `frontend/node_modules`, and `backend/.env`. Git ignores these generated files, local `.env` variants, `.DS_Store`, and `AGENTS.md`. The placeholder `backend/.env.example` is tracked. The project manages its own PostgreSQL cluster using the installed PostgreSQL executables.

Stock fills asynchronously after startup, taking roughly ten seconds from empty under normal conditions. Use `make stop` followed by `make start` to load changes to worker code. The web servers hot reload.

**Clear is a full local reset:** it removes all accounts, inventory, orders, acquisition jobs and simulation settings, plus `backend/.env`, `backend/.venv`, `frontend/node_modules`, and `frontend/dist`. The next start recreates the environment with the default product and stock target. Passkeys saved in your device or password manager cannot be removed by a project script; after clearing, those old passkeys no longer have an account here.

## Checks and manual walkthrough

With dependencies and local configuration prepared, these checks work with all services stopped. After `make clear`, those prerequisites must be recreated first:

```sh
backend/.venv/bin/python backend/manage.py check
backend/.venv/bin/python -m compileall -q backend/config backend/api backend/manage.py backend/setup_local.py
for script in scripts/*.sh; do bash -n "$script"; done
npm --prefix frontend run typecheck
npm --prefix frontend run build
```

### PA3 demo revision

Check `git rev-parse HEAD` and record it with the walkthrough results. The integrated checks used application commit `8858fa0`. Run the three walkthroughs below in order. For AT-15, two members must each follow setup on their own computer and record the revision, environment, date, import and assignment results, and any corrections. Use synthetic data and keep revealed codes out of screenshots.

### Staff enrollment and Task 1 walkthrough

1. After `make start`, open [Register a passkey](http://localhost:5173/signup), enter your username (for example `omer_admin`) and approve your device prompt.
2. For the first administrator, verify that you just registered that username and run `backend/.venv/bin/python backend/manage.py bootstrap_admin omer_admin` in this checkout. Sign in with the registered passkey. Later staff register their own passkeys. In **Staff access**, refresh the list, verify the staff member, select the role and choose **Activate**. An administrator can also reserve a username and role using **Create staff** before the staff member registers.
3. Under **Manage product types**, create a product (for example, code `workshop`). New product types start with a target of zero, so the worker will leave its stock steady. Create an Operator and a Viewer. Use a separate browser profile for each.
4. As the Operator, select the new target-zero product. Import four synthetic lines in order: two distinct valid codes, a repeat of the first code, and an entry containing a space (`two words`). Expect totals of **2 accepted** and **2 rejected**, **+2** available items, and four numbered rows (`Row 1`–`Row 4`) with no imported code echoed. Enable **Show rejected only** (**Sadece reddedilenleri göster** in Turkish): totals remain `2 accepted` / `2 rejected`, and only `Row 3 — Rejected · duplicate code` and `Row 4 — Rejected · invalid format` remain visible. Disable the filter to confirm all four rows return. Next, import an all-valid batch and enable the filter to confirm it resets on submission and shows an empty rejected-rows message; switch products to confirm both filter and results reset. Invalidate an available row, then reimport its code to verify available drops by one, invalidated rises by one, and the reimport is rejected as duplicate.
5. As the Viewer, select the same product and inspect the retained row. Only stock controls are available. A CSRF-authenticated POST to the import endpoint returns 403. The Administrator can change this account's role or disable it from **Staff access**.

`make start` generates the inventory master key in the private `backend/.env` and prepares older PA2 environments before migration. Keep that file with your private backups. Restoring encrypted inventory requires the original key. [Key and upgrade details](docs/architecture/local-runtime.md#configuration-and-persistent-state)

### Customer assignment walkthrough

1. As an Operator or Administrator, select your target-zero workshop product under **Stock inventory** and import one fresh synthetic code.
2. Under **Assign to customer**, expand **Create or edit a customer**. Leave email empty and choose **Save customer**. The dashboard selects the new customer ID. To add an email later, choose **Edit selected customer**.
3. Choose **Assign one item**. Read the customer, product, item, staff and time in **Assignment history**. Choose **Reveal code** to verify delivery, then **Hide code**. The available count drops by one.
4. Assign again with zero stock. The dashboard reports that stock is empty and the original history row remains. If a request was interrupted, choose **Retry same assignment** to recover its original result.
5. Another Operator or Administrator can refresh shared history. The Viewer dashboard shows stock only. Existing personal orders remain under **PA2 demo orders**.

### Replenishment walkthrough

1. As Administrator, select a fresh product under **Stock inventory → Replenishment policy → Edit policy**. Choose **Fixed**, **Voucher**, minimum 0, target 2 and maximum 8. Save and wait for two available items. Under **PA2 demo orders → Local simulation**, choose the same **Supply product** to inspect its job.
2. Switch to **Demand-adaptive** with minimum 1. Try a maximum below the target. Expect a rejection and the previous policy to remain active. Save a valid maximum and lower the target to 1. If another edit or a worker resize changes the settings, review the refreshed policy and reapply your change. Both items remain.
3. For a burst, pause supply, import enough to have 11 available, set adaptive limits 1–8 and target 3, then assign all 11 to a customer within an hour. The worker still evaluates while paused. Expect a target of 6, unchanged on subsequent passes. Resume supply.
4. To check recovery, wait until all products are at target. Select **Link** for new jobs, arm **Fail next attempt**, then assign one item. Expect a retry followed by one replacement. Repeat with **Voucher**. Pause and fail-next are shared across all products. Existing jobs keep their original supplier.

### Inventory walkthrough

For the PA2 walkthrough, use an Administrator and expand **PA2 demo orders**. Operators can order and reveal their own demo links. Supply simulation requires an Administrator.

1. On the account page, wait for **Demo digital link** to show three available. Order once. The catalog’s assigned count should rise by one, **Reveal demo link** should appear in **My orders**, and replenishment should bring available stock back to three. Reveal and copy the link; it is deliberately nonfunctional.
2. Open **Local simulation**, pause supply, and wait for any underway attempt to finish. Order until stock is empty, then place two more orders. They should remain pending. Refresh: the orders and pause setting should remain.
3. Resume supply. The oldest pending order should become ready first, then the next; afterward available stock should return to three. Orders are displayed newest first, so compare their order numbers/timestamps.
4. With full stock, choose **Fail next attempt**, then order. The replacement should enter retry with a five-second delay, display its recorded supplier (`Link` or `Voucher`) even if the product policy changes mid-retry, and then succeed. The resulting stock count should be three, with no duplicate delivered item. Logs show sanitized acquisition IDs/statuses.
5. To check replay, use browser developer tools to resend an `orders/` POST with the same `product_id`, `request_id`, session and CSRF token. Expect `200` and the same order ID; a new UUID returns `201`. After an ambiguous network failure or refresh during submission, use **Retry last order** in the page. It retains the original UUID. An expired CSRF token requires a fresh token from `/api/v1/auth/csrf/` before a manual resend.
6. Use two browser profiles with different Operator or Administrator accounts and order concurrently. Each must receive a distinct URL and see only its own history. A signed-out `/api/v1/orders/` request must return `401`. Demo controls/counts are intentionally shared locally and never list other users' links.
7. During an acquisition, run `make stop`, then `make start`. A graceful stop may finish the attempt first; committed orders and items must survive. For an abrupt-interruption check, find the current `inventory` PID in `.local/run/processes.json`, terminate only that worker with `kill -KILL <worker-pid>` while an attempt is running, then use `make start`. Compare `acquisition_started` entries in `.local/inventory.log`: the interrupted job must resume with the same UUID and a higher attempt count. Already completed jobs must not be acquired again.
8. Lower the fixed target under **Stock inventory → Replenishment policy**. Existing inventory stays. With target zero, pending demand still causes acquisition. Restore target three afterward. Retry a blocked job with **Retry acquisition** if a permanent configuration/result error occurs; the fail-next control deliberately creates a temporary failure only.
9. `make stop` must stop the worker and both web servers before the project database. When you intentionally want a full reset, `make clear` must remove all inventory/runtime state; the next start seeds fresh defaults. Neither command manages the existing Homebrew cluster.

No automated tests or test dependencies are included. Browser/authenticator behavior, database constraints, concurrency and restart recovery require live manual verification after startup.

## Documentation

Each dated assignment folder contains the Markdown sources and their Word or PDF copies. The [task matrix](docs/TASK_MATRIX.md) records contributions and verification. Shared diagrams are in [docs/_assets/](docs/_assets/). Git ignores `docs/_misc/`.

| Document | Purpose |
| --- | --- |
| [Project summary](docs/assignments/project-summary.md) | Overall project goals and planned scope. |
| PA1 · [Project definition](docs/PA1%20%E2%80%93%2011.10.2026/1_Project%20Definition%20Document.md) · [Word](docs/PA1%20%E2%80%93%2011.10.2026/Project%20Definition%20Document.docx) | Objectives, audience, features, and success criteria. |
| PA1 · [Project plan](docs/PA1%20%E2%80%93%2011.10.2026/2_Project%20Plan%20Document.md) · [Word](docs/PA1%20%E2%80%93%2011.10.2026/Project%20Plan%20Document.docx) | Course delivery plan and responsibilities. |
| PA1 · [Software requirements](docs/PA1%20%E2%80%93%2011.10.2026/3_Software%20Requirements%20Specification%20Document.md) · [Word](docs/PA1%20%E2%80%93%2011.10.2026/Software%20Requirements%20Specification%20Document.docx) | Requirements, use cases, and diagrams. |
| PA2 · [Software design](docs/PA2%20%E2%80%93%2008.11.2026/4_Software%20Design%20Document.md) · [Word](docs/PA2%20%E2%80%93%2008.11.2026/Software%20Design%20Document.docx) · [PDF](docs/PA2%20%E2%80%93%2008.11.2026/Software%20Design%20Document.pdf) | Historical UC-04 prototype and requirements traceability. |
| PA3 · [Software design](docs/PA3%20%E2%80%93%2005.12.2026/5_Software%20Design%20Document.md) · [Word](docs/PA3%20%E2%80%93%2005.12.2026/Software%20Design%20Document.docx) · [PDF](docs/PA3%20%E2%80%93%2005.12.2026/Software%20Design%20Document.pdf) | The version 0.7 Markdown source covers UC-01–04. |
| PA3 · [Test report](docs/PA3%20%E2%80%93%2005.12.2026/Test%20Report.xlsx) · [PDF snapshot](docs/PA3%20%E2%80%93%2005.12.2026/Test%20Report%20-%20Snapshot.pdf) | Acceptance results and [archived AT-14 benchmark samples](https://github.com/HasanYigitSari/BIL-482-GRUP-PROJESI/blob/5e63ac5913f1d6467d5c9473f81f03dd45899a56/docs/pa3/AT-14.csv). |
| [PA1 assignment brief](docs/assignments/Project_Assignment_1.pdf) | Original planning and requirements assignment. |
| [PA2 assignment brief](docs/assignments/Project_Assignment_2.pdf) | Selected use case implementation and software design deliverables. |
| [Assignment policy](docs/assignments/assignment-policy.md) | Group contributions and evaluation requirements. |

Implementation documentation accompanies the application source.

| Document | Purpose |
| --- | --- |
| [Architecture index](docs/architecture/README.md) | Implemented system, component responsibilities, and source locations. |
| [Authentication](docs/architecture/authentication.md) | Account model, API, passkey flows, and sessions. |
| [Inventory](docs/architecture/inventory.md) | Allocation, replenishment, retries, and simulation controls. |
| [Local runtime](docs/architecture/local-runtime.md) | Configuration, processes, database storage, and maintenance. |

The imported [notes](docs/notes/) and [initial implementation plan](docs/architecture/1_initial-setup-plan.md) preserve exploratory designs and earlier planning. They may discuss ideas beyond the current implementation. Consult the architecture guides for current behavior.

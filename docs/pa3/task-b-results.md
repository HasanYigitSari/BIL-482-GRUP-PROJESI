# PA3 Task B — Supplier Identity During Retry (`#12`)

- **Executor:** Hasan Yiğit Sarı (`231101050`)
- **Tested SHA:** `bc9d8c1`
- **Date / Time:** 2026-12-04 22:10 +03:00
- **Environment:** GitHub Codespaces (`Ubuntu 24.04`, Python 3.12 / Django REST Framework, React / Vite)
- **Verification checks:**
  - `backend/.venv/bin/python backend/manage.py check` → `System check identified no issues (0 silenced).`
  - `npm --prefix frontend run build` → Clean TypeScript & Vite production build.

## Summary of Changes

1. **Backend (`backend/api/inventory/serializers.py`):** Added read-only `provider_key` to `AcquisitionSerializer.Meta.fields` so `GET /api/v1/demo/inventory/` and `POST /api/v1/demo/inventory/` expose the supplier mapped onto the active `AcquisitionJob` snapshot.
2. **Frontend API Types (`frontend/src/lib/inventory.ts`):** Extended `Acquisition` with `provider_key: string`.
3. **Frontend Simulation Panel (`frontend/src/components/InventoryDemo.tsx`):** Rendered the job's recorded supplier (`Link` for `mock`, `Voucher` for `voucher`, plus localized Turkish labels) alongside the job state, attempt count, and next retry timestamp, reverting cleanly to `idle` without carrying over a supplier when `acquisition` is `null`.

## Verification Runs (`AT-07` & `AT-09`)

| Check | Initial Supplier | Mid-Retry Policy Change | Observed Retry State | Recovery & Next Job | Status |
| --- | --- | --- | --- | --- | --- |
| **AT-07** (`Link` → `Voucher`) | `Link` (`mock`) | Switched product policy to `Voucher` (`voucher`) while attempt 1 was in `retry` | Job retained `retry · Link` (`1 attempt`, scheduled `retry_at`, stock `0`) | Recovered to `idle` (`Available: 1`, no supplier carried over); subsequent job used `Voucher` | Pass |
| **AT-09** (`Voucher` → `Link`) | `Voucher` (`voucher`) | Switched product policy to `Link` (`mock`) while attempt 1 was in `retry` | Job retained `retry · Voucher` (`1 attempt`, scheduled `retry_at`, stock `0`) | Recovered to `idle` (`Available: 1`, no supplier carried over); subsequent job used `Link` | Pass |

## Evidence Figures

- `docs/pa3/figures/at07-link-retry.png` — Active `retry` state displaying `Link` (`mock`) as the recorded supplier.
- `docs/pa3/figures/at09-voucher-retry.png` — Active `retry` state displaying `Voucher` (`voucher`) as the recorded supplier.
- `docs/pa3/figures/at07-at09-idle.png` — Post-recovery `idle` state with stock replenished (`1`) and no residual supplier label.

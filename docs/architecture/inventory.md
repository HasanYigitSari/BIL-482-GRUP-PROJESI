# Inventory and replenishment

The seeded product **Demo digital link** demonstrates delivery from stored inventory and automatic replacement. Each order requests one item. URLs under `https://example.invalid/items/` are nonfunctional demonstration data. There are no payments, real integrations, cancellations, redemption checks or expiry rules. Return to the [architecture index](README.md) for surrounding components.

## Ownership and storage

The existing Django `api` app owns the schema in [models.py](../../backend/api/models.py). [0002_inventory.py](../../backend/api/migrations/0002_inventory.py) adds the inventory tables and seeds product code `demo-link`, target stock `3`, and the singleton mock control. It does not modify existing accounts or passkeys.

| Record | Responsibility and database rules |
| --- | --- |
| `Product` | Unique code, display name, strategy, minimum, current target, maximum, policy start and last resize times, provider key and provider product reference. |
| `InventoryItem` | Product, lifecycle state, ciphertext, unique keyed fingerprint and creation time. Supplier rows also have a unique supplier reference and an acquisition. Staff imports have no acquisition. Stock is counted from stored states. |
| `Customer` | Generated ID, optional email and creation/update timestamps. Staff identify recipients by ID. |
| `Order` | Staff owner, optional customer, product, client request UUID, status, optional one-to-one item and timestamps. `(user, request_id)` is unique. A check requires pending orders to have no item/fulfillment time and fulfilled orders to have both. An item can belong to only one order. A customer reference requires fulfilled status. Migration 0006 leaves the customer empty for all PA2 orders. |
| `AcquisitionJob` | UUID doubles as the stable provider request ID. Stores the product, a snapshot of its provider mapping, state, attempt count, retry time and a sanitized error code. A partial unique constraint permits at most one unfinished job per product, including blocked jobs. |
| `MockProviderControl` | Singleton row `1`, holding shared pause and fail-next flags. Both survive process restarts. |

Items, orders and successful jobs remain stored. Protected foreign keys preserve their ownership/provenance chain; there is no deletion endpoint. Item/product consistency is maintained by the allocation service. Counts come from database queries, so polling summaries are advisory and can change between requests.

## Staff inventory

Viewer, Operator and Administrator can read the product catalog and paginated item metadata. Operator and Administrator can import and invalidate. Administrator maintains product types, staff and demo supply controls. New types have target zero. The catalog polls every four seconds and refreshes the current role after an external change.

`import_codes` accepts 1–100 rows, keeps their original order, and returns a 1-based row number and status. Each code is a case-sensitive string of 1–2,000 printable characters after trimming, with no internal whitespace. Rows commit independently. A database-unique HMAC-SHA256 fingerprint prevents duplicate inserts even across products, concurrent requests and terminal states. Fernet encrypts each code with randomized authenticated encryption. [Code protection](../../backend/api/inventory/protection.py)

`invalidate_item` and `fulfill_waiting` lock the product before invoking the current [item state](../../backend/api/inventory/lifecycle.py). Available permits assignment or invalidation. Both terminal states reject further transitions. Rejected rows, stock listings and transaction logs expose no item value. Legacy self-orders consume only supplier stock. Staff can assign either imported or supplier stock to customers.

## Customer assignment

`assign_item` locks the staff row and checks the request UUID before inspecting stock. A replay with matching customer and product returns the original assignment, including after stock reaches zero. Reusing the UUID for a different customer, product or legacy self-order returns a conflict. New assignments lock the product, select the oldest available item by creation time and ID, invoke its State transition, insert a fulfilled order with its customer and staff references, and evaluate replenishment. PostgreSQL commits these writes together. Empty stock returns 409 without an order or reservation. Failed transactions release the item for a subsequent attempt.

Operators and Administrators share assignment history across staff. History queries read item IDs from orders. Only the separate code action decrypts the assigned item. A failed decryption returns a generic 503 and leaves the assignment intact. The PA2 order endpoints operate only on records with no customer and restrict history and retrieval to the owner.

## Ordering and allocation

[services.py](../../backend/api/inventory/services.py) owns all allocation. Within one short transaction, `place_order`:

1. Locks the requesting user row and checks `(user, request_id)`. This serializes retries even when two requests specify different products. A matching replay returns the existing order; a different product returns `409 request_conflict`.
2. Locks the product row and creates the new pending order.
3. Uses the shared State transition to assign available supplier items to pending demo orders ordered by `(created_at, id)`. Existing waiting orders therefore precede a new request, even if new stock is available.
4. Ensures a durable acquisition job exists if any order is pending or available stock is below target, then commits before returning the order.

The worker and demo mutations also lock the product before changing allocation or acquisition state. The common lock order is user (ordering only), product, then mock control when needed. Provider calls never run inside these transactions. Database uniqueness constraints are the final guard against duplicate items, orders and unfinished jobs.

## Stock policy

[PolicyView](../../backend/api/inventory/views.py) atomically replaces the selected product’s validated settings under its row lock. Migration 0007 preserves all previous targets as fixed with limits 0–2147483647. Newly created products start at 0 with limits 0–100. Their initial code becomes the stable supplier SKU. A policy change applies on the next worker visit. Pause stops procurement while evaluation continues.

[STRATEGIES](../../backend/api/inventory/strategies.py) selects a `ReplenishmentStrategy`. `FixedTarget` retains the configured target. `DemandAdaptive` uses fulfilled customer orders from the partial product/time index. Unique staff/request IDs exclude retries. Stock rejections create no order. Legacy orders have no customer. Windows exclude the lower boundary and include the evaluation time.

- Report the trailing 24-hour total and its most recent hour. When the hour has at least 11 assignments and available stock is strictly below one fifth of target, double up to the maximum. A persisted resize time prevents another increase for one hour.
- With no customer assignment in 48 hours, halve the target, rounding down to a whole item and respecting the minimum. Wait at least 48 hours from activation, manual target change or last resize. A delayed worker applies one reduction on return. Supplier-only changes preserve both clocks.
- The minimum and maximum bound the target. Existing stock, pending legacy orders and attempted jobs can exceed it. A positive adaptive minimum prevents a zero target from becoming permanent.

## Worker and recovery

[inventory_worker.py](../../backend/api/management/commands/inventory_worker.py) runs [worker.py](../../backend/api/inventory/worker.py). One PostgreSQL **session advisory lock** allows only one active worker for this database. The worker retains its original database connection and verifies lock ownership before work and after provider calls. A lost session or lock terminates the process; it does not reconnect and continue without ownership. `make start` can restart a failed worker. There is no automatic process supervisor.

The worker rotates the starting product after every claim to prevent starvation. Each visit fulfills waiting orders from existing stock first. If supply is needed, it claims one acquisition, commits, calls the provider, and then performs one transaction to store the item, mark the job successful, fulfill waiting orders and enqueue the next acquisition if needed. The loop waits one second between passes; each mock attempt takes two seconds. Fresh stock therefore fills asynchronously after startup.

```text
queued → running → succeeded
             ├──→ retry → running
             └──→ blocked → explicit retry → running
```

Temporary failures retry the same job after 5, 10, 20, 40, then 60 seconds, capped at 60. Invalid responses, duplicate provider items and permanent/unexpected provider errors block the job. Only fixed error codes/messages are exposed or logged, never raw provider exceptions or delivered URLs. A blocked job prevents more acquisitions for that product until explicitly retried.

An interrupted `running` job is reclaimed with its original UUID after restart. If the provider returned an item but the database transaction did not commit, the same provider request recovers that item. Successful item storage, assignment and job completion commit together. SIGTERM/SIGINT let the current attempt finish before exit; forced termination leaves durable work for the next worker.

Pause prevents new provider attempts while existing inventory still fulfills orders. An underway attempt can finish. Lowering the target never removes inventory; an unattempted queued job can remain dormant until needed. An already attempted job is resolved with its original ID, including after restart or retry, even if the target was lowered. Pending demand always takes priority over the available-stock buffer, including when the target is zero.

## Provider boundary

[providers.py](../../backend/api/inventory/providers.py) defines `acquire(product_reference, request_id)` returning a `ProviderItem(reference, url)`. The registry maps the product's provider key to its adapter; jobs snapshot this mapping so later configuration changes cannot redirect retries.

Both simulators are local. `LinkAdapter` translates `issue_link(sku, token)` from a pair or timeout. It preserves the original `mock` mapping and UUID format. `VoucherAdapter` sends a catalog ID and hexadecimal reservation to `reserve_voucher`, maps busy to retry, and checks the returned serial and path. Both return deterministic HTTPS links from the job UUID. `store_code` handles normalization, encryption and duplicate detection for both supplier and staff inserts. The worker consumes the fail-next flag when claiming an attempt; that attempt raises a temporary error after the normal two-second delay. A process interruption can consume the flag before the simulated error is recorded. Adapter output must have a nonempty bounded reference and an HTTPS URL without embedded credentials.

Future real adapters must support equivalent durable idempotency or reconciliation before they are usable here. No claim of exactly-once purchasing is made for a provider without that capability. The current mock URLs are not secrets with real value; handling real digital products will require a separate security and retention review.

## HTTP contract

[urls.py](../../backend/api/inventory/urls.py), [views.py](../../backend/api/inventory/views.py) and [serializers.py](../../backend/api/inventory/serializers.py) define these routes under `/api/v1/`. All require an active session and return `Cache-Control: no-store`; POSTs use the existing CSRF enforcement. Handled errors use the shared `{code, message}` shape.

| Method and path | Contract |
| --- | --- |
| `GET products/` | `{role, products: [{id, code, name, available_count, assigned_count, invalidated_count}]}`. Each count is per product across accounts. Counts follow the retained lifecycle states. Pending orders contribute to neither count. |
| `POST products/` and `POST products/<id>/` | Administrator creates or updates product `code` and `name`. IDs remain stable. |
| `GET/POST products/<id>/policy/` | Administrator only. POST the last read `policy` object as `expected_policy` plus all five replacement fields `strategy` (fixed/adaptive), `provider_key` (mock/voucher), `min_stock`, `target_stock`, `max_stock`. Require ordered integers 0–2147483647 and positive adaptive minimum. Both methods return `policy`, `assignments_hour`, `assignments_day`, `resized_at`. Unsupported fields, a missing snapshot or inconsistent limits return 400. A differing snapshot returns 409 policy_conflict under the product lock. Neither error writes settings. |
| `GET products/<id>/items/` | All staff. Page of 20 items with ID, product ID, state and creation time. |
| `POST products/<id>/import/` | Operator or Administrator. Input `{codes: [...]}`, output `{rows: [{row, status}]}` with accepted, duplicate or invalid status. |
| `POST products/<id>/items/<item_id>/invalidate/` | Operator or Administrator. Returns item metadata on success, 409 for a terminal item. |
| `GET customers/`, `POST customers/`, `POST customers/<id>/` | Operator or Administrator. List customers, create with an optional email (empty body object allowed), or update email. Returns ID, email and both timestamps. |
| `POST assignments/` | Send `{product_id, customer_id, request_id}`. Returns assignment metadata with 201 for creation or 200 for replay. Empty stock and conflicting requests return 409 with distinct error codes. |
| `GET assignments/?page=1` | Shared staff history, 20 per page, newest first. Each record includes assignment, item, product, staff and customer IDs, product and staff names, and assignment time. |
| `POST assignments/<id>/code/` | Operator or Administrator, CSRF required. Returns `{code}` for the linked item. Unknown or legacy assignment IDs return 404. |
| `POST orders/<id>/link/` | Operator or Administrator. Reveals the owner's fulfilled synthetic supplier link on request. |
| `POST orders/` | Operator or Administrator. Accepts `{product_id, request_id}` (UUID). Returns `{order}` with `201` for a new order or `200` for a replay. Unknown product: `404`; invalid input: `400`; request/product conflict: `409`. |
| `GET orders/?page=1` | Operator or Administrator, own orders only, newest `(created_at, id)` first, 20 per page: `{count, next, previous, results}`. |
| `GET demo/inventory/` | `{paused, fail_next, products}`. Each product has `id`, `name`, `target_stock`, `available_count`, `pending_count`, `fulfilled_count`, and `acquisition` or `null`. |
| `POST demo/inventory/` | Accepts `{product_id, action}`; returns the same summary. Actions: `pause`, `resume`, `fail_next`, `retry`. Target changes go through the policy endpoint. `retry` returns `409` unless a job is blocked. |

An order has `id`, `product_id`, `product_name`, `status`, `created_at`, and `fulfilled_at`. Fulfillment time is null while pending. Order queries and replay lookup are always scoped to the authenticated owner. Summaries contain no URLs, provider request IDs or other users' order records.

Acquisition summaries expose `state`, `provider_key`, `attempts`, `retry_at`, `error_code`, `message`, and `updated_at` for the unfinished job. The read-only `provider_key` identifies the supplier saved when the job was created. Changing the product policy affects future jobs. During retries the panel still shows the saved supplier, Link (`mock`) or Voucher (`voucher`). When `acquisition` is null, the panel shows idle without a supplier. Demo endpoints return `404` unless `LOCAL_DEVELOPMENT=true`. Only Administrators can read or change the simulation.

## Frontend and local verification

[StaffInventory.tsx](../../frontend/src/components/StaffInventory.tsx) owns the product selector, metadata, row results and permitted item actions. `StockItems` computes accepted and rejected totals across the full import batch (counting both `duplicate` and `invalid` as rejected) and exposes a bilingual **Show rejected only** (`Sadece reddedilenleri göster`) filter while hiding import and filter controls from Viewers and never echoing imported codes. All rows remain visible by default; filtering preserves each rejected row’s original 1-based row number (`<li value={row.row}>` and an explicit row label) and reason without changing batch totals, shows an empty notice when a batch has no rejected rows, and resets automatically on a new batch or product switch. [StaffAdmin.tsx](../../frontend/src/components/StaffAdmin.tsx) manages accounts. [Inventory.tsx](../../frontend/src/components/Inventory.tsx) preserves personal demo orders under the PA2 section. [InventoryDemo.tsx](../../frontend/src/components/InventoryDemo.tsx) selects a product for job status, recorded supplier (`Link` or `Voucher`), and retry. Pause and fail-next cover both simulators globally. [StockPolicy.tsx](../../frontend/src/components/StockPolicy.tsx) edits the selected stock product. Its open summary refreshes every four seconds and pauses while editing. A conflicting save closes the editor, reloads the active settings and asks the Administrator to reapply the change. Demand counts are outside the comparison. [lib/inventory.ts](../../frontend/src/lib/inventory.ts) defines API types and calls the shared [api.ts](../../frontend/src/lib/api.ts) helper.

[CustomerAssignments.tsx](../../frontend/src/components/CustomerAssignments.tsx) uses the selected stock product. Operators and Administrators select a customer by ID, optionally create or update an email, and submit one assignment. Before posting, the panel saves the product, customer and UUID in tab-scoped session storage keyed by staff ID. A retry reuses those exact inputs across reloads. Confirmed results refresh stock and history. Staff can refresh shared history and reveal or hide individual codes. Revealed codes live only in component memory.

Legacy demo data refreshes two seconds after the preceding batch settles. Requests within a batch run together; batches do not overlap, including on failure. Hiding or unmounting the page cancels requests and polling; returning to the page refreshes immediately. A `404` demo response hides the panel. Session expiry uses the shared authentication event and redirects to signin.

Before submitting, the component persists `{product_id, request_id}` in `sessionStorage` under `inventory-manager:order-request:<userId>`. An ambiguous failure or refresh preserves it and shows **Retry last order**. A successful response clears it; a later explicit order click creates a new UUID. Definitive `400`/`404`/`409` responses clear the rejected request. Writable session storage is required to submit. Storage is tab-scoped: closing/clearing the tab loses this retry aid, while committed orders remain in the database and order history.

Explicitly revealed demo URLs are shown as copyable text, labeled nonfunctional, rather than navigation links. Runtime integration, readiness and logs are documented in [local-runtime.md](local-runtime.md). Static checks and the manual scenarios to run after authorized startup are in the [README](../../README.md#inventory-walkthrough). Automated tests remain deferred.

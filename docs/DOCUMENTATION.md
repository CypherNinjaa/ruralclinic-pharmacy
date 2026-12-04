# RuralClinic Pharmacy — Technical Documentation

Comprehensive engineering reference for the **RuralClinic Pharmacy** prescription dispensing, inventory safety, and stock-alert platform.

---

## Table of Contents

1. [System Architecture](#1-system-architecture)
2. [Database Design & Dual-Driver Fallback](#2-database-design--dual-driver-fallback)
3. [Complete REST API Reference](#3-complete-rest-api-reference)
4. [Validation & Business Logic](#4-validation--business-logic)
5. [Frontend Architecture & Component Catalog](#5-frontend-architecture--component-catalog)
6. [Design System, i18n & Accessibility](#6-design-system-i18n--accessibility)

---

## 1. System Architecture

RuralClinic Pharmacy is structured as a decoupled single-page application (`React 19` + `Vite 7`) communicating over JSON HTTP (`/api/*`) with an `Express 5` backend (`backend/server.js`). During local development, `vite.config.js` proxies `/api` requests from `localhost:5173` to `127.0.0.1:5000`. In production or split deployments, `VITE_API_URL` directs the client (`src/lib/api.js`) to an external API origin, with optional CORS headers enabled via `CORS_ORIGIN`.

```mermaid
flowchart LR
    Browser["Browser Client - React 19 SPA"] -->|"fetch /api/* via src/lib/api.js"| Proxy["Vite Dev Proxy /api to 127.0.0.1:5000"]
    Browser -.->|"Optional VITE_API_URL"| API
    Proxy --> API["Express 5 REST API - backend/server.js"]
    API --> Validators["Input Validators - backend/validators.js"]
    API --> Matching["4-Tier Matching and Dispense Guard"]
    API --> AlertsSync["Alert Sync Engine - syncStockAlert"]
    API --> DB["Dual DB Layer - backend/db.js"]
    DB -->|"Primary when DB_DRIVER != sqlite"| Mongo["MongoDB - ruralclinic_pharmacy"]
    DB -->|"Fallback or DB_DRIVER=sqlite"| SQLite["SQLite WAL - backend/data/pharmacy.db"]
    API -.->|"Startup seed if empty"| Seed["backend/seed.js and backend/demo.js"]
```

### Startup & Request Lifecycle

1. **Database Initialization (`initDb`)**: `backend/server.js` initializes `backend/db.js`, selecting MongoDB (3-second connection/selection timeout) or falling back to `node:sqlite`.
2. **Inventory Seeding (`seedInventory`)**: If `Inventory.count() === 0`, `backend/seed.js` inserts 10 sample medicines.
3. **HTTP Server Boot**: Express listens on `HOST:PORT` (`127.0.0.1:5000` by default).
4. **Alert & Demo Seeding**:
   - If `Alerts.count() === 0`, `syncStockAlert` runs for all low-stock inventory items.
   - If `Prescriptions.count() === 0`, `seedDemo` replays 5 demo prescriptions (`DEMO-RX-001`–`DEMO-RX-005`) against the live local API (`POST /prescriptions`, `/match`, `/dispense`) so inventory balances, dispensing records, activities, and alerts remain consistent.
5. **Graceful Shutdown**: `SIGINT` and `SIGTERM` close the HTTP server and invoke `closeDb()` before exiting.

---

## 2. Database Design & Dual-Driver Fallback

Implemented in `backend/db.js`, the persistence layer provides an identical asynchronous CRUD interface across both MongoDB (`mongodb` `^7.9.1`) and Node.js built-in SQLite (`node:sqlite` `DatabaseSync`, requiring Node.js `>= 22.5`).

### Driver Selection (`DB_DRIVER`)

| `DB_DRIVER` Value | Behavior |
|---|---|
| `auto` *(default)* | Attempts `MongoClient` connection to `MONGO_URI` (`serverSelectionTimeoutMS: 3000`, `connectTimeoutMS: 3000`) + `ping`. If MongoDB fails, logs a warning and opens SQLite at `DB_FILE` (`backend/data/pharmacy.db`). |
| `mongodb` | Strictly requires MongoDB; throws `MongoDB connection failed: <err>` without falling back to SQLite. |
| `sqlite` | Skips MongoDB and immediately initializes SQLite (`PRAGMA journal_mode = WAL`). |

### Collections & Storage Pattern

`COLLECTIONS = ["prescriptions", "records", "inventory", "alerts", "activities", "users", "sessions", "push_subscriptions", "settings", "reset_requests"]`

- **Upsert Pattern with String `_id`**: Every document uses an explicit string `_id` passed to `save(id, doc)`, which injects `{ ...doc, _id: String(id) }`.
  - **MongoDB**: Calls `collection.replaceOne({ _id: key }, payload, { upsert: true })`.
  - **SQLite**: Stores each collection in its own table (`CREATE TABLE IF NOT EXISTS <name> (id TEXT PRIMARY KEY, doc TEXT NOT NULL)`) and upserts via `INSERT INTO <name> (id, doc) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET doc = excluded.doc`.
- **ID Generation (`newId()`)**: `randomUUID().replace(/-/g, "").slice(0, 24)` produces 24-character hex string IDs for `inventory`, `alerts`, and `activities`. `prescriptions` and `records` use the normalized `prescriptionId` string directly as `_id` (enforcing a 1:1 relationship between a prescription and its matching/dispensing record).
- **Collection API**: Each exported wrapper (`Prescriptions`, `Records`, `Inventory`, `Alerts`, `Activities`) exposes `get(id)`, `all()`, `save(id, doc)`, `count()`, and `remove(id)`.
  - `all()` sorts `{ createdAt: -1, _id: -1 }` in MongoDB and `ORDER BY rowid DESC` in SQLite.

### Collection Schemas & MongoDB Indexes

| Collection | `_id` Strategy | Key Document Fields | MongoDB Indexes |
|---|---|---|---|
| `inventory` | `newId()` | `name`, `genericName`, `category`, `dosageForm`, `strength`, `stockQuantity`, `reorderThreshold`, `unit`, `shelfLocation`, `batchNumber`, `expiryDate`, `createdAt`, `updatedAt` | `{ name: 1 }` |
| `prescriptions` | `prescriptionId` | `prescriptionId`, `patientName`, `patientAge`, `patientId`, `doctorName`, `clinicName`, `prescribedAt`, `diagnosis`, `status`, `notes`, `items[]`, `createdAt`, `updatedAt` | `{ status: 1, createdAt: -1 }` |
| `records` | `prescriptionId` | `prescriptionId`, `matchedItems[]`, `fulfilment`, `overallStatus`, `matchedAt`, `dispensedAt`, `dispensedBy`, `itemDecisions[]`, `deductions[]`, `alerts[]` | `_id` (primary) |
| `alerts` | `newId()` | `inventoryId`, `medicineName`, `genericName`, `dosage`, `currentStock`, `reorderLevel`, `severity`, `alertType`, `message`, `resolved`, `autoResolved`, `resolvedAt`, `notifications[]`, `createdAt`, `updatedAt` | `{ resolved: 1, createdAt: -1 }` |
| `activities` | `newId()` | `type`, `title`, `details`, `status`, `refId`, `createdAt` | `{ createdAt: -1 }` |
| `users` | `newId()` | `role` (`"admin" \| "patient"`), `username`, `patientId`, `name`, `age`, `phone`, `passwordHash`, `createdAt` | `{ username: 1 }`, `{ patientId: 1 }` |
| `sessions` | `token` | `userId`, `role`, `patientId`, `createdAt`, `expiresAt` | `{ expiresAt: 1 }` |
| `push_subscriptions` | `sha256(endpoint)` | `endpoint`, `keys`, `userId`, `role`, `patientId`, `deviceLabel`, `createdAt` | `{ role: 1 }` |
| `settings` | key string | e.g., `"vapid_keys"` (`publicKey`, `privateKey`, `createdAt`) | `_id` (primary) |
| `reset_requests` | `newId()` | `userId`, `userRole`, `userName`, `identifier`, `phone`, `note`, `status` (`"pending" \| "resolved" \| "dismissed"`), `resolvedBy`, `createdAt`, `updatedAt` | `{ status: 1, createdAt: -1 }` |

---

## 3. Complete REST API Reference

All routes are mounted in `backend/server.js`. Request bodies are parsed by `express.json({ limit: "200kb" })`.

### Conventions, Pagination & Global Error Handling

- **Error Envelope (`fail`)**:
  ```json
  {
    "success": false,
    "message": "Human-readable summary",
    "errors": [{ "field": "patientName", "message": "Patient name must be 2–100 characters.", "value": "" }]
  }
  ```
- **Pagination Envelope (`paginate`)**: Accepts `?page` (min `1`, default `1`) and `?limit` (clamped `1..200`; default `20` on inventory/prescriptions, `50` on alerts/dispensing logs):
  ```json
  {
    "success": true,
    "total": 10,
    "page": 1,
    "pages": 1,
    "pagination": { "total": 10, "page": 1, "pages": 1, "limit": 20 },
    "data": []
  }
  ```
- **Global Status Codes**:
  - `204` — `OPTIONS` preflight when `CORS_ORIGIN` is configured
  - `400` — Malformed JSON body (`err.type === "entity.parse.failed"` -> `"Invalid JSON body."`)
  - `404` — Unmatched route (`"Route <originalUrl> not found"`) or missing resource ID
  - `500` — Unhandled server exception (`"An unexpected error occurred. Please try again."`)

---

### 3.1 Inventory Endpoints

#### `GET /api/inventory`

Lists inventory items sorted alphabetically by `name`, augmented with legacy/alias view fields via `invView` (`medicineName`, `quantityInStock`, `reorderLevel`, `form`, `dosage`).

- **Query Parameters**:
  - `search` — Case-insensitive substring match against `name`, `genericName`, `category`, or `batchNumber`
  - `form` — Case-insensitive exact match against `dosageForm`
  - `lowStock` — `"true"` filters items where `stockQuantity <= reorderThreshold`
  - `outOfStock` — `"true"` filters items where `stockQuantity === 0`
  - `page`, `limit` (default `20`, max `200`)
- **Responses**: `200` paginated list of `invView` items; `500` on unexpected error.

#### `POST /api/inventory`

Creates a new medicine batch, runs `syncStockAlert`, and logs an `inventory` activity.

- **Request Body**:
  - `name` *(string, required, 2–150 chars)*
  - `genericName` *(string, optional, max 150)*
  - `category` *(string, optional, max 80, default `"General"`)*
  - `dosageForm` *(string, optional, max 50, default `"tablet"`)*
  - `strength` *(string, optional, max 60)*
  - `stockQuantity` *(integer, required, `0..1000000`)*
  - `reorderThreshold` *(integer, optional, `0..100000`, default `10`)*
  - `unit` *(string, optional, max 30, defaults to `"bottles"` for `"syrup"`, otherwise `"units"`)*
  - `shelfLocation` *(string, optional, max 60, default `"Shelf A-1"`)*
  - `batchNumber` *(string, optional, max 60, default `"BATCH-NEW"`)*
  - `expiryDate` *(date string, optional, max 30, default `"2027-12-31"`)*
- **Responses**:
  - `201` — `{ success: true, data: invView(doc) }`
  - `409` — Duplicate `(name, strength)` pair already exists (case-insensitive)
  - `422` — Validation failure (`errors` array)
  - `400` / `500`

#### `PUT /api/inventory/:id`

Updates an existing inventory item by merging request fields over the stored record, calls `syncStockAlert`, and logs an activity.

- **Request Body**: Any fields supported by `cleanInventory` (missing fields preserve `existing` values).
- **Responses**: `200` `{ success: true, data: invView(doc) }`; `404` if `:id` not found; `422` on validation failure; `400` / `500`.

#### `PUT /api/inventory/:id/threshold`

Updates `reorderThreshold` for an inventory item and executes `syncStockAlert` (auto-creating or auto-resolving alerts).

- **Request Body**: `{ "threshold": 15 }` *(integer `0..100000`)*
- **Responses**: `200` `{ success: true, data: invView(saved) }`; `404` if not found; `422` if `threshold` is invalid; `400` / `500`.

#### `PUT /api/inventory/:id/restock`

Adds stock (`stockQuantity += quantity`), optionally updates `batchNumber` and `expiryDate`, calls `syncStockAlert`, and logs an activity.

- **Request Body**:
  - `quantity` *(integer, required, `1..100000`)*
  - `batchNumber` *(string, optional, max 60)*
  - `expiryDate` *(valid date string, optional, max 30)*
- **Responses**: `200` `{ success: true, data: invView(saved) }`; `404` if not found; `422` on invalid `quantity` or `expiryDate`; `400` / `500`.

#### `DELETE /api/inventory/:id`

Deletes an inventory item, auto-resolves any unresolved alerts referencing `inventoryId`, and logs an activity.

- **Responses**: `200` `{ success: true, message: "Inventory item deleted." }`; `404` if not found; `500`.

---

### 3.2 Alerts & Notification Endpoints

#### `GET /api/prescriptions/alerts/inventory`

Computes a live snapshot of all inventory items satisfying `isLow(item)` (`stockQuantity <= reorderThreshold`), sorted ascending by `currentStock`.

- **Responses**: `200` `{ success: true, total, data: [{ _id, medicineName, genericName, dosage, currentStock, reorderLevel, severity, alertType, message }] }`; `500`.

#### `GET /api/alerts/log`

Returns stored alert documents sorted descending by `createdAt`.

- **Query Parameters**:
  - `resolved` — `"true"` or `"false"` (omit for all)
  - `severity` — `"critical"` | `"warning"` | `"info"`
  - `alertType` — `"out_of_stock"` | `"low_stock"`
  - `page`, `limit` (default `50`, max `200`)
- **Responses**: `200` paginated list of alert records; `500`.

#### `PUT /api/alerts/log/:id/resolve`

Marks an alert as manually resolved (`resolved: true`, sets `resolvedAt` and `updatedAt`) and logs an `alert` activity.

- **Responses**: `200` `{ success: true, data: saved }`; `404` if alert not found; `500`.

#### `PUT /api/alerts/log/:id/channel`

Updates notification delivery state for a single alert channel inside `alert.notifications`.

- **Request Body**:
  - `channel` *(enum, required)*: `"slack"` | `"email"` | `"sms"`
  - `status` *(enum, required)*: `"success"` | `"failed"` | `"pending"`
  - `error` *(string, optional, max 300; persisted only when `status === "failed"`, otherwise `null`)*
- **Responses**: `200` `{ success: true, data: alert }`; `404` if alert not found; `422` `"Invalid channel or status."`; `400` / `500`.

---

### 3.3 Prescription Endpoints

#### `GET /api/prescriptions`

Lists prescriptions sorted descending by `updatedAt || createdAt`.

- **Query Parameters**:
  - `status` — `"all"` or `"pending"` | `"matched"` | `"dispensed"` | `"cancelled"`
  - `search` — Case-insensitive substring match against `prescriptionId`, `patientName`, `doctorName`, or `diagnosis`
  - `page`, `limit` (default `20`, max `200`)
- **Responses**: `200` paginated list of prescriptions; `500`.

#### `POST /api/prescriptions`

Creates a new prescription keyed by `prescriptionId` and logs a `prescription` activity.

- **Request Body**:
  - `prescriptionId` *(string, required, `/^[A-Za-z0-9-_]{3,50}$/`)*
  - `patientName` *(string, required, 2–100 chars)*
  - `patientAge` *(integer `0..150`, optional / `null`)*
  - `patientId` *(string, optional, max 50)*
  - `doctorName` *(string, required, 2–100 chars)*
  - `clinicName` *(string, optional, max 150)*
  - `prescribedAt` *(valid date string, optional, max 30)*
  - `diagnosis` *(string, optional, max 500)*
  - `status` *(enum `"pending" | "matched" | "dispensed" | "cancelled"`, defaults to `"pending"`)*
  - `notes` *(string, optional, max 1000)*
  - `items` *(array, required, 1–50 elements)*:
    - `medicineName` *(string, required, max 200)*
    - `genericName` *(string, optional, max 200)*
    - `dosage` *(number `> 0`, required)*
    - `dosageUnit` *(string, optional, max 20, default `"mg"`)*
    - `quantity` *(integer `> 0`, required)*
    - `frequency` *(string, optional, max 100)*
    - `duration` *(string, optional, max 100)*
    - `instructions` *(string, optional, max 500)*
- **Responses**:
  - `201` — `{ success: true, message: "Prescription saved.", data: saved }`
  - `409` — `prescriptionId` already exists
  - `422` — Validation errors
  - `400` / `500`

#### `GET /api/prescriptions/:id`

Retrieves a single prescription by `prescriptionId`.

- **Responses**: `200` `{ success: true, data: prescription }`; `404` if not found; `500`.

#### `PUT /api/prescriptions/:id`

Updates an un-dispensed prescription (preserving `existing.prescriptionId`), clears any stale un-dispensed matching record in `Records`, and logs an activity.

- **Request Body**: Same schema as `POST /api/prescriptions` (`prescriptionId` in body is overridden with `:id`).
- **Responses**:
  - `200` — `{ success: true, message: "Prescription updated.", data: saved }`
  - `404` — Prescription not found
  - `409` — `"This prescription has already been dispensed and can no longer be edited."`
  - `422` — Validation errors
  - `400` / `500`

#### `DELETE /api/prescriptions/:id`

Deletes an un-dispensed prescription along with any un-dispensed matching record, and logs an activity.

- **Responses**:
  - `200` — `{ success: true, message: "Prescription deleted." }`
  - `404` — Prescription not found
  - `409` — `"Dispensed prescriptions cannot be deleted from audit records."`
  - `500`

---

### 3.4 Matching & Dispensing Endpoints

#### `POST /api/prescriptions/:id/match`

Runs the 4-tier matching engine across all prescribed items against current `Inventory`, saves a dispensing record (`dispensedAt: null`) into `Records`, and sets the prescription's `status` to `"matched"`.

- **Request Body**: None required.
- **Responses**:
  - `200`:
    ```json
    {
      "success": true,
      "data": {
        "prescriptionId": "DEMO-RX-003",
        "overallStatus": "partially_matched",
        "requiresStaffReview": true,
        "matchSummary": { "exactMatches": 2, "genericMatches": 0, "alternativeMatches": 0, "unmatchedItems": 0 },
        "summary": {
          "overallStatus": { "value": "partially_matched", "icon": "!", "label": "Partially Matched" },
          "fulfilment": { "label": "Partially Matched", "averageConfidence": 100 },
          "counts": { "exact": 2, "generic": 0, "alternative": 0, "unmatched": 0 },
          "totalItems": 2,
          "fullyMatched": 1,
          "partiallyMatched": 1,
          "unmatched": 0
        },
        "fulfilment": { "label": "Partially Matched", "averageConfidence": 100 },
        "actionHints": [{ "type": "warning", "message": "Amlodipine: Only 0 in stock, 30 prescribed." }],
        "matchedItems": []
      }
    }
    ```
  - `404` — Prescription not found
  - `409` — `"This prescription has already been dispensed."`
  - `500`

#### `GET /api/prescriptions/:id/record`

Fetches the stored matching/dispensing record for a prescription.

- **Responses**: `200` `{ success: true, data: record }`; `404` `"No dispensing record yet. Run matching first."`; `500`.

#### `POST /api/prescriptions/:id/dispense`

Atomically validates staff authorization and stock availability for all `confirmed` items, deducts inventory, synchronizes stock alerts, finalizes the audit record, updates prescription status, and logs a `dispense` activity.

- **Request Body**:
  - `staffId` *(string, required, max 50)*
  - `itemDecisions` *(array)*:
    - `index` *(number, item index)* / `prescriptionItemName` *(string fallback)*
    - `matchedMedicineName` *(string, optional)*
    - `matchType` *(string, optional)*
    - `decision` *(enum `"confirmed" | "flagged" | "skipped"`, defaults to `"skipped"`)*
    - `flagReason` *(string, optional, max 300)*
- **Responses**:
  - `200` — `{ success: true, message: "Dispensing recorded.", data: record }`
  - `404` — Prescription or matching record missing (`"No dispensing record found. Run matching first."`)
  - `409` — Already dispensed (`"This prescription has already been dispensed."`)
  - `422` — Missing `staffId`, or any `confirmed` item has no `matchedInventory._id` or `stockQuantity <= 0`
  - `400` / `500`

#### `GET /api/dispensing/logs`

Returns enriched dispensing audit logs by joining dispensed `Records` (`Boolean(r.dispensedAt)`) with `Prescriptions`, sorted descending by `dispensedAt`.

- **Query Parameters**:
  - `status` — `"all"` | `"completed"` (`flaggedCount === 0`) | `"flagged"` (`flaggedCount > 0`)
  - `search` — Case-insensitive match against `logId`, `prescriptionId`, `patientName`, `doctorName`, or `dispensedBy`
  - `date` — `YYYY-MM-DD` prefix match on `dispensedAt`
  - `page`, `limit` (default `50`, max `200`)
- **Responses**: `200` paginated log entries containing `_id`, `logId` (`LOG-<prescriptionId>`), `prescriptionId`, `patientName`, `patientId`, `doctorName`, `clinicName`, `diagnosis`, `dispensedBy`, `dispensedAt`, `fulfilmentLabel`, `status`, `itemsCount`, `confirmedCount`, `flaggedCount`, `skippedCount`, `itemDecisions`, `deductions`, `alerts`; `500`.

---

### 3.5 Dashboard & Health Endpoints

#### `GET /api/dashboard/summary`

Aggregates operational state across `Inventory`, `Prescriptions`, `Alerts`, and `Activities`.

- **Responses**:
  - `200`:
    ```json
    {
      "success": true,
      "data": {
        "inventory": { "totalItems": 10, "lowStock": 2, "outOfStock": 1, "healthy": 7 },
        "prescriptions": { "total": 5, "pending": 2, "matched": 1, "dispensed": 2 },
        "alerts": { "total": 3, "critical": 1, "warning": 2, "info": 0 },
        "queue": [],
        "watchlist": [],
        "activities": []
      }
    }
    ```
    - `queue`: up to 8 most recently updated `pending` or `matched` prescriptions.
    - `watchlist`: up to 6 out-of-stock and low-stock items sorted ascending by `stockQuantity` (`invView` format).
    - `activities`: up to 12 most recent `Activities` (falls back to derived entries from recent prescriptions and open alerts if `activities` is empty).
  - `500`

#### `GET /api/health`

Reports server readiness and active database driver status.

- **Responses**:
  - `200`:
    ```json
    {
      "status": "ok",
      "message": "RuralClinic Pharmacy backend is running",
      "dbState": "connected",
      "db": "mongodb",
      "target": "mongodb://127.0.0.1:27017/ruralclinic_pharmacy",
      "timestamp": "2026-12-02T07:53:08.000Z"
    }
    ```

---

## 4. Validation & Business Logic

### 4.1 Server & Client Validation

#### Backend (`backend/validators.js`)
- `norm(s)`: trims whitespace and lowercases strings.
- `str(v, max = 500)`: converts nullish to `""`, trims, and truncates to `max` characters.
- `VALID_RX_STATUSES`: `["pending", "matched", "dispensed", "cancelled"]`.
- `cleanPrescription(body)`: validates `prescriptionId` (`/^[A-Za-z0-9-_]{3,50}$/`), `patientName` (`>= 2` chars, max 100), `doctorName` (`>= 2` chars, max 100), `patientAge` (`null` or integer `0..150`), `prescribedAt` (parseable date), and `items` (1–50 items, each requiring non-empty `medicineName`, `dosage > 0`, integer `quantity > 0`, defaulting `dosageUnit` to `"mg"`).
- `cleanInventory(body, existing)`: validates `name` (`>= 2` chars, max 150), integer `stockQuantity` (`0..1000000`), integer `reorderThreshold` (`0..100000`, default `10`), and valid `expiryDate` (default `"2027-12-31"`). Defaults `unit` to `"bottles"` when `dosageForm` normalizes to `"syrup"`, otherwise `"units"`, `shelfLocation` to `"Shelf A-1"`, and `batchNumber` to `"BATCH-NEW"`.

#### Frontend (`src/lib/validation.js`)
- `rules`: `required`, `minLength`, `maxLength`, `positiveNumber`, `nonNegativeInt`, `dateNotFuture` (rejects dates after `23:59:59.999` today), `alphanumericId` (`/^[a-zA-Z0-9_-]+$/`).
- `validateHeader(header)`: validates prescription header fields before advancing from Step 1 to Step 2 or saving edits.
- `validateItems(items)`: validates non-empty medicine array, `medicineName`, positive `dosage`, and positive whole-number `quantity`.
- `validateNewMedicine(form)`: validates `name`, `stockQuantity`, and `reorderThreshold` in `InventoryPage`.

### 4.2 Smart Inventory Matching (`matchItem`)

Defined in `backend/server.js`:

```js
const CONFIDENCE = { exact: 100, generic: 85, alternative: 60, unmatched: 0 };
```

For each prescribed item (`medicineName`, `genericName`, `quantity`), `matchItem` evaluates inventory candidates in 4 sequential tiers:

| Tier | `matchType` | Confidence | Matching Condition |
|---|---|---|---|
| 1 | `exact` | `100` | `norm(inv.name) === norm(item.medicineName)` |
| 2 | `generic` | `85` | `inv.genericName` exists and `norm(inv.genericName)` equals `norm(item.medicineName)` or `norm(item.genericName)` |
| 3 | `alternative` | `60` | Substring overlap: `name.includes(norm(inv.name))` or `norm(inv.name).includes(name)` |
| 4 | `unmatched` | `0` | No matching inventory item |

**Candidate Tie-Breaking (`pick(fn)`)**: When multiple inventory records match a tier, selection prioritizes:
1. First record with `stockQuantity >= item.quantity`
2. First record with `stockQuantity > 0`
3. First matching record (`hits[0]`)

**Review & Overall Status Calculation**:
- `requiresStaffReview` is `true` if `matchType === "unmatched"`, `matchType !== "exact"` (substitution confirmation), or `available < item.quantity` (insufficient stock).
- `overallStatus`:
  - `"fully_matched"` (`✓ Fully Matched`) — Every item matched via `exact` or `generic` **and** `sufficientStock === true`.
  - `"unmatched"` (`✕ Unmatched`) — Every item is `unmatched`.
  - `"partially_matched"` (`! Partially Matched`) — All remaining combinations.

### 4.3 Pre-Dispense Out-of-Stock Atomic Guard

In `POST /api/prescriptions/:id/dispense`, the backend performs a two-phase loop over `record.matchedItems`:

1. **Pre-Validation Pass**: Resolves every item's decision (`confirmed`, `flagged`, or `skipped`). For every `confirmed` item, it verifies `m.matchedInventory?._id` exists and fetches the live inventory record to ensure `inv && inv.stockQuantity > 0`. If **any** confirmed item fails this check, the handler immediately returns HTTP `422` without mutating any inventory balances or records.
2. **Mutation Pass**: Deducts `Math.min(m.prescriptionItem.quantity, latestInv.stockQuantity)` from each confirmed item, triggers `syncStockAlert(latestInv)` if post-deduction `isLow(latestInv)` is true, computes `fulfilment.label` (`"Not Dispensed"` | `"Partially Dispensed"` | `"Fully Dispensed"`), updates `Records` (`dispensedAt`, `dispensedBy`, `itemDecisions`, `deductions`, `alerts`), and updates `Prescriptions` (`"dispensed"` if `confirmed > 0`, else `"pending"`).

### 4.4 Stock Alert Synchronization (`syncStockAlert`)

Defined in `backend/server.js`:
- `isLow(item)` is `item.stockQuantity <= (item.reorderThreshold ?? 10)`.
- `stockAlert(item)` classifies `stockQuantity === 0` as `severity: "critical"` / `alertType: "out_of_stock"`, and `0 < stockQuantity <= reorderThreshold` as `severity: "warning"` / `alertType: "low_stock"`.
- **Auto-Creation & Update**: Whenever an inventory item is added (`POST /api/inventory`), edited (`PUT /api/inventory/:id`), threshold-adjusted (`PUT /api/inventory/:id/threshold`), restocked (`PUT /api/inventory/:id/restock`), or dispensed (`POST /api/prescriptions/:id/dispense`), `syncStockAlert(item)` searches for an existing open alert (`!a.resolved && a.inventoryId === item._id`):
  - If `isLow(item)` is `true`: creates a new alert with `DEFAULT_CHANNELS = ["sms", "email", "slack"]` initialized to `status: "pending"`, or updates the existing open alert's stock counts, severity, and message while preserving `createdAt` and existing `notifications`.
  - If `isLow(item)` is `false` and an open alert exists (e.g., after restocking above `reorderThreshold` or lowering the threshold): marks the alert `resolved: true`, `autoResolved: true`, with `resolvedAt` and `updatedAt`.
- **Deletion Auto-Resolve**: `DELETE /api/inventory/:id` also auto-resolves any open alerts tied to the removed `inventoryId`.

---

## 5. Frontend Architecture & Component Catalog

### 5.1 Application Shell & Routing (`src/main.jsx`, `src/App.jsx`)

- `src/main.jsx` initializes `i18n`, restores persisted accessibility body classes (`large-text-mode`, `high-contrast-mode`), and mounts `<App />`.
- `src/App.jsx` manages authentication state (`token`, `user`, `clinic-auth-expired` listener, `LoginPage`), role-based navigation (`admin`: `"overview" | "new" | "edit" | "dispense" | "inventory" | "history" | "alerts" | "users"`; `patient`: `"patient-dashboard" | "patient-history"`), cross-tab prescription handoff (`selectedRxId`), live unresolved `alertCount`, and `dbInfo` from `GET /api/health`.

### 5.2 Pages (`src/pages/`)

| File | Export | Responsibilities |
|---|---|---|
| `LoginPage.jsx` | `LoginPage` | Tabbed authentication (`Patient Login`, `Admin Login`, `Register`, and `Forgot Password?` reset request) plus one-click demo quick-login access (`PT-1003`, `PT-1001`, `admin`). |
| `UsersPage.jsx` | `UsersPage` | Admin-only `Users & Access` management: create Patient or Admin/Staff users, view/resolve pending Forgot Password requests, and reset any user's password. |
| `PatientDashboardPage.jsx` | `PatientDashboardPage` | Patient KPIs, active prescriptions with `WindowStatusBadge`, live medicine stock badges (`In Stock`, `Low Stock`, `Out of Stock`), and `PushNotificationCard`. |
| `PatientHistoryPage.jsx` | `PatientHistoryPage` | Searchable and status-filtered (`All History`, `3-Day Window Open`, `Dispensed`, `Expired`) expandable prescription timeline for the signed-in patient. |
| `OverviewPage.jsx` | `OverviewPage` | 4-card KPI `MetricStrip`, ready-to-dispense queue with `Append` modal & 3-day window badges, recent clinic activity feed, low/out-of-stock watchlist with inline `RestockDialog`, clinic hero card. |
| `NewPrescriptionPage.jsx` | `NewPrescriptionPage` | 3-step creation wizard (`StepProgress` + Step 4 success view) with header/item validation (`ValidationSummary`), catalog `<datalist>` autocomplete, inline `Run Auto-Match Engine`, and direct handoff to Dispense. |
| `EditPrescriptionPage.jsx` | `EditPrescriptionPage` | Lookup or select non-dispensed prescriptions, `WindowStatusBadge` + **Reopen 3-Day Window**, **Append Medicines** dialog trigger, live field-level diff counter (`changedCount`), `Reset Changes` / `Undo`, read-only protection when `status === "dispensed"`. |
| `DispensePage.jsx` | `DispensePage` | 4-step guided dispensing workflow with 3-day window expiry guard & one-click reopen recovery, inline `Append` button, physical verification, `Staff ID` authorization, atomic stock deduction, and printable receipt `Dialog`. |
| `InventoryPage.jsx` | `InventoryPage` | Inventory banner (`/medicine-inventory-banner.jpg`) with tracked/low/out counts, search + `All Stock` / `Low Stock` / `Out of Stock` tabs, inline `reorderThreshold` editor, `RestockDialog`, `Add Medicine` modal, and delete action. |
| `HistoryPage.jsx` | `HistoryPage` | Audit log table filtered by `all` / `completed` / `flagged`, text search, and date picker; expandable rows showing per-item decisions and inventory deductions. |
| `AlertsPage.jsx` | `AlertsPage` | `Out of Stock` & `Low Stock` metrics strip, `PushNotificationCard` with manual `Push Stock Summary` broadcast, 30-second `Auto-Refresh` switch, active alert cards, channel status logs, and low/out-of-stock inventory table. |

### 5.3 Layout Components (`src/components/layout/`)

| File | Exports | Description |
|---|---|---|
| `AppShell.jsx` | `AppShell`, `LanguageSwitcher` | Responsive layout with sticky desktop sidebar (`lg:w-64`), mobile top header + bottom tab bar, live DB status indicator (`MongoDB Connected` green / `SQLite Local` amber), unresolved alerts badge, `LanguageSwitcher` (`compact` mode on mobile), and `AccessibilityDialog` trigger. |
| `AccessibilityDialog.jsx` | `AccessibilityDialog` | Modal dialog toggling `large-text-mode` and `high-contrast-mode` classes on `document.body` and persisting preferences to `localStorage`. |

### 5.4 Reusable Shared Components (`src/components/shared/`)

| File | Export | Purpose |
|---|---|---|
| `AppendPrescriptionDialog.jsx` | `AppendPrescriptionDialog` | Modal dialog reusing `PrescriptionItemCard` & `validateItems` to append follow-up medicines via `POST /api/prescriptions/:id/append`. |
| `EmptyState.jsx` | `EmptyState` | Dashed empty-state card with optional icon, title, description, and action slot. |
| `LoadingSkeleton.jsx` | `LoadingSkeleton` | Animated pulse placeholder card with configurable `rows` (default `3`). |
| `MetricStrip.jsx` | `MetricStrip` | Responsive 4-column KPI grid supporting `neutral`, `success`, `warning`, `destructive`, and `info` tones and optional click navigation. |
| `PageHeader.jsx` | `PageHeader` | Consistent page header with display title, muted subtitle, and right-aligned action buttons. |
| `PrescriptionItemCard.jsx` | `PrescriptionItemCard` | Medicine line-item editor with `DOSAGE_UNITS`, `FREQUENCIES` datalist, catalog autocomplete auto-populating `genericName`, inline field errors, and `showDiff` highlighting (`+ new` / `Edited`). |
| `PrescriptionQueueCard.jsx` | `PrescriptionQueueCard` | Compact queue row displaying `prescriptionId`, `StatusBadge`, `WindowStatusBadge`, item count, patient/age/diagnosis, doctor/date, and primary/secondary actions. |
| `PushNotificationCard.jsx` | `PushNotificationCard` | Browser/mobile Web Push subscription card (`Enable`, `Disable`, `Send Test`, and custom `extraAction` slot). |
| `RestockDialog.jsx` | `RestockDialog` | Modal form wrapping `restockInventoryItem` for adding stock quantity and updating batch number / expiry date. |
| `StatusBadge.jsx` | `StatusBadge` | Maps 20 domain statuses (`pending`, `matched`, `dispensed`, `cancelled`, `completed`, `flagged`, `confirmed`, `skipped`, `exact`, `generic`, `alternative`, `unmatched`, `critical`, `warning`, `info`, `out_of_stock`, `low_stock`, `healthy`, `resolved`) to semantic `Badge` variants. |
| `StepProgress.jsx` | `StepProgress` | Multi-step progress indicator showing numbered steps, active ring highlight, and checkmarks for completed steps. |
| `StockLevelBar.jsx` | `StockLevelBar` | Progress bar visualizing `current` stock relative to `Math.max(reorder * 2, 10)` (red at `0`, amber `<= reorder`, emerald above). |
| `ValidationSummary.jsx` | `ValidationSummary` | Collapsible `role="alert"` error banner mapping field paths (including `items[i].<field>`) to localized labels with click-to-scroll/focus (`resolveTargetId`). |
| `WindowStatusBadge.jsx` | `WindowStatusBadge` | Renders 3-day (72h) dispensing window countdown (`open`, `expiring_soon`, `expired`, `dispensed`, `cancelled`). |

### 5.5 UI Primitives (`src/components/ui/`)

13 composable primitives styled with Tailwind CSS v4 tokens, `class-variance-authority` (`cva`), and `cn()`:

| File | Exports | Notes |
|---|---|---|
| `alert.jsx` | `Alert` | Variants: `default`, `success`, `warning`, `destructive`, `info`; optional `title`, `message`, `errors[]`. |
| `badge.jsx` | `Badge` | Variants: `default`, `secondary`, `outline`, `success`, `warning`, `destructive`, `info`. |
| `button.jsx` | `Button`, `buttonVariants` | Variants: `default`, `destructive`, `outline`, `secondary`, `ghost`, `link`; sizes: `default`, `sm`, `lg`, `icon`, `icon-sm`. |
| `card.jsx` | `Card`, `CardHeader`, `CardTitle`, `CardDescription`, `CardContent`, `CardFooter` | Rounded border surface containers. |
| `dialog.jsx` | `Dialog` | Accessible modal (`role="dialog"`, `aria-modal="true"`), backdrop click & `Escape` dismissal, scrollable body, optional `footer`. |
| `input.jsx` | `Input` | Text/number/date input with `error` state (`aria-invalid` + destructive focus ring). |
| `label.jsx` | `Label` | Form label appending a destructive `*` indicator when `required` is set. |
| `select.jsx` | `Select` | Native `<select>` styled consistently with `Input` and `error` support. |
| `separator.jsx` | `Separator` | Accessible `role="separator"` supporting `horizontal` and `vertical` orientations. |
| `switch.jsx` | `Switch` | Accessible `role="switch"` toggle button (`checked`, `onCheckedChange`). |
| `table.jsx` | `Table`, `TableHeader`, `TableBody`, `TableRow`, `TableHead`, `TableCell` | Responsive horizontally scrollable data table primitives. |
| `tabs.jsx` | `TabsList`, `TabsTrigger` | Accessible `tablist` / `tab` controls with `aria-selected`. |
| `textarea.jsx` | `Textarea` | Multi-line input with `error` state (`aria-invalid` + destructive focus ring). |

### 5.6 Client Libraries (`src/lib/`)

- **`api.js`**: Exports 21 endpoint helper functions built on `request(path, options)` targeting `import.meta.env.VITE_API_URL || "/api"` and throwing enriched errors (`err.status`, `err.errors`).
- **`utils.js`**: Exports `cn(...inputs)` (`clsx` + `tailwind-merge`) and date formatters `formatDateTime`, `formatShortDate`, `formatMonthYear`, `formatRelativeTime`.
- **`i18n.js`**: Configures `i18next` with `LanguageDetector` and `initReactI18next`.
- **`validation.js`**: Client-side validation rules and schema helpers (`rules`, `validateHeader`, `validateItems`, `validateNewMedicine`).

---

## 6. Design System, i18n & Accessibility

### 6.1 *Clinical Daylight Apothecary* Design System (`index.html`, `src/index.css`)

Defined using Tailwind CSS v4 `@theme inline` CSS custom properties for crisp daylight legibility in bright clinic environments:

- **Typography**:
  - `--font-sans`: `"IBM Plex Sans", "Noto Sans Devanagari", "Noto Sans Telugu", system-ui, -apple-system, sans-serif`
  - `--font-display` (`h1`, `h2`, `h3` with `-0.02em` tracking): `"Bricolage Grotesque", "Noto Sans Devanagari", "Noto Sans Telugu", system-ui, sans-serif`
  - `--font-mono` (`.tabular-nums`, RX IDs, stock counts, batch numbers): `"IBM Plex Mono", ui-monospace, SFMono-Regular, monospace`
- **Daylight Color Tokens (`:root`)**:
  - Surfaces & Text: `--background: #f6f8f7`, `--foreground: #10201c`, `--card: #ffffff`, `--secondary: #ecf2ef`, `--muted: #eef3f0`, `--muted-foreground: #516660`
  - Brand & Accent: `--primary: #0f5c4d`, `--primary-foreground: #ffffff`, `--accent: #e3efe9`, `--accent-foreground: #0d4a3e`
  - Borders & Rings: `--border: #dce5e1`, `--input: #cbd8d2`, `--ring: #0f5c4d`
  - Semantic Status: `--destructive: #b91c1c`, `--warning: #b45309`, `--success: #15803d`, `--info: #1d4ed8`

### 6.2 Multi-Language Internationalization (`src/lib/i18n.js`)

- **Supported Languages**: English (`en`), Hindi (`hi` — हिन्दी), and Telugu (`te` — తెలుగు), with `fallbackLng: "en"`.
- **Font Support**: Google Fonts loaded in `index.html` include `Noto Sans Devanagari` and `Noto Sans Telugu` for native script rendering.
- **Detection & Persistence**: Uses `i18next-browser-languagedetector` with order `["localStorage", "cookie", "navigator"]`, caching under key `clinic_lang` (`cookieMinutes: 525600`).
- **Interpolation**: Uses single-brace placeholders (`prefix: "{"`, `suffix: "}"`), e.g. `"{count} items"`.

### 6.3 Accessibility & Print Support (`src/index.css`, `src/main.jsx`, `AccessibilityDialog.jsx`)

- **Large-Text Mode (`body.large-text-mode`)**: Sets base body `font-size` to `18px` and normalizes `input, select, textarea, button` to `1rem`. Persisted in `localStorage` under `"accessibility_large_text"`.
- **High-Contrast Mode (`body.high-contrast-mode`)**: Switches to pure black background (`#000000`), stark near-black cards (`#0a0d0c`), white text (`#ffffff`), high-visibility borders (`#72857f`), and high-contrast yellow primary accents (`#facc15` / `#000000` foreground). Persisted in `localStorage` under `"accessibility_high_contrast"`.
- **Keyboard Focus**: Global `:focus-visible` rule applies a `2px solid var(--ring)` outline with `2px` offset.
- **Reduced Motion**: `@media (prefers-reduced-motion: reduce)` minimizes animations and transitions.
- **Receipt Printing**: `@media print` hides `aside`, `nav`, `header`, and `.no-print` elements while forcing `#ffffff` background and `#000000` ink for dispensing receipts.

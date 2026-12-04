# RuralClinic Pharmacy

A clinical prescription dispensing, inventory safety, and stock-alert portal built for rural clinics. It pairs a **React 19 + Vite 7 + Tailwind CSS v4** frontend with an **Express 5** REST API backed by a **dual-driver store** (MongoDB primary with automatic `node:sqlite` fallback).

> Looking for step-by-step usage instructions (user signup, password reset, patient & admin guides)? See [USERS_GUIDE.md](USERS_GUIDE.md).
>
> Looking for architecture diagrams, full REST payload schemas, validation rules, and the component catalog? See [docs/DOCUMENTATION.md](docs/DOCUMENTATION.md).

---

## Core Capabilities

- **Role-Based Authentication & Admin User Management**: Dedicated login, self-registration (`Register`), and `"Forgot Password?"` recovery requests (`LoginPage`) supporting **Admin / Pharmacist** staff (`admin` / `admin123`) and **Patient** accounts (`PT-1001`–`PT-1005` / `1234`) backed by scrypt hashing and Bearer sessions (`backend/auth.js`). Admins can create new Patient or Admin accounts and reset/change any user's password in `UsersPage`.
- **Patient Dashboard, Profile & Always-Open History**: Patients view their KPIs, manage personal details & PIN (**`My Profile`** via `PUT /api/auth/profile` & `PUT /api/auth/password`), track active 3-day windows & live clinic medicine stock (`In Stock`, `Low Stock`, `Out of Stock`), and see their **complete Prescription & Dispensing History automatically** right on `PatientDashboardPage` (plus standalone `PatientHistoryPage`).
- **Prescription Management & Append**: Multi-step prescription creation (`NewPrescriptionPage`), diff-tracking editing (`EditPrescriptionPage`), and an **Append Medicines** workflow (`POST /api/prescriptions/:id/append`, `AppendPrescriptionDialog`) to add follow-up medicines to existing non-dispensed prescriptions without overwriting history.
- **3-Day (72-Hour) Dispensing Window**: Prescriptions include an enforced 72-hour active window (`WindowStatusBadge`), automatic `422` protection against expired matching/dispensing, and an Admin **Reopen 3-Day Window** action (`POST /api/prescriptions/:id/reopen-window`).
- **Smart Inventory Matching & Dispensing**: 4-tier matching engine (`exact`, `generic`, `alternative`, `unmatched`), 4-step physical verification & `Staff ID` authorization (`DispensePage`), printable receipts, and searchable audit logs (`HistoryPage`).
- **Low Stock, Out of Stock & Mobile Web Push**: Real-time low-stock (`warning`) and out-of-stock (`critical`) badges across Admin and Patient portals, plus PWA Service Worker (`public/sw.js`) & `web-push` notifications (`backend/push.js`) for stock alerts, manual stock summary broadcasts (`POST /api/alerts/push-summary`), and new patient prescriptions.
- **Multi-Language & Accessibility**: Built-in **English (`en`)**, **Hindi (`hi`)**, and **Telugu (`te`)** translations (`i18next`), plus **Large-Text Mode** and **High-Contrast Mode** persisted in `localStorage`.

---

## Tech Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React 19 (`react` `^19.2.0`), Vite 7 (`^7.0.0`), Tailwind CSS v4 (`@tailwindcss/vite` `^4.3.5`), shadcn/ui-style primitives (`class-variance-authority`, `clsx`, `tailwind-merge`), Lucide icons (`lucide-react` `^1.86.0`) |
| **Internationalization** | `i18next` (`^27.2.10`), `react-i18next` (`^18.0.3`), `i18next-browser-languagedetector` (`^8.3.1`) |
| **Backend** | Express 5 (`express` `^5.3.0`), ESM (`"type": "module"`), `web-push` (VAPID Web Push notifications) |
| **Database** | **MongoDB** primary (`mongodb` Node.js driver `^7.9.1`) + **`node:sqlite`** (`DatabaseSync` WAL mode) automatic fallback |

---

## Prerequisites

1. **Node.js `>= 22.5`** — Required for Node's built-in `node:sqlite` module (`DatabaseSync`) and enforced by `start.bat`.
2. **MongoDB Server & `mongosh` (Optional)** — Recommended on Windows (for example, via **WinGet** or the official MongoDB Community installer) when running with MongoDB as the primary store at `mongodb://127.0.0.1:27017`.
   - When `DB_DRIVER=auto` (the default), if MongoDB is not installed or stopped, the backend automatically falls back to a local SQLite file at `backend/data/pharmacy.db`.

---

## Quick Start & Scripts

### Option 1: Windows One-Click Launcher

Double-click or run `start.bat` from the project root. It verifies `node >= 22.5`, runs `npm install` on first launch if `node_modules` is missing, and executes `npm start`.

### Option 2: CLI

```bash
# 1. Install dependencies
npm install

# 2. Optional: configure environment variables
copy .env.example .env

# 3. Start backend API (127.0.0.1:5000) + Vite dev server (localhost:5173)
npm run dev
```

- **Web App**: `http://localhost:5173`
- **API Base**: `http://127.0.0.1:5000/api` (Vite forwards `/api/*` automatically in dev mode)

---

## Running on Another System (Easy Step-by-Step Guide)

Follow these simple steps to copy and run RuralClinic Pharmacy on any brand-new Windows, macOS, or Linux computer.

### Step 1: Clone or Copy the Project Files
- **Clone from GitHub (recommended)**:
  ```bash
  git clone https://github.com/CypherNinjaa/ruralclinic-pharmacy.git
  cd ruralclinic-pharmacy
  ```
- **Or copy the folder manually** onto the new computer (for example, `D:\ruralclinic-pharmacy` or `~/ruralclinic-pharmacy`). You do **not** need to copy `node_modules/`, `dist/`, `backend/data/`, or `.env` — those are generated automatically on the new machine.

### Step 2: Install Node.js (`22.5` or newer)
1. Check if Node.js is already installed:
   ```bash
   node -v
   ```
2. If missing or older than `v22.5`, install the latest Node.js LTS:
   - **Windows (WinGet)**:
     ```powershell
     winget install OpenJS.NodeJS.LTS
     ```
     *(Or download the installer from `https://nodejs.org`, then reopen your terminal.)*
   - **macOS (Homebrew)**:
     ```bash
     brew install node
     ```
   - **Linux (Ubuntu/Debian)**: Install Node.js 22+ from `https://nodejs.org` or NodeSource.

### Step 3: Install MongoDB (Optional — Works Without It Too!)
The app uses **MongoDB by default** and **automatically falls back to built-in SQLite** if MongoDB is not installed (`DB_DRIVER=auto`).

- **Option A — With MongoDB (Recommended for clinics)**:
  - **Windows (WinGet)**:
    ```powershell
    winget install --id MongoDB.Server -e --source winget --accept-source-agreements --accept-package-agreements
    winget install --id MongoDB.Shell -e --source winget --accept-source-agreements --accept-package-agreements
    ```
    After installing, the `MongoDB` Windows service starts automatically on `127.0.0.1:27017`. Verify with:
    ```powershell
    mongosh --quiet --eval "db.runCommand({ ping: 1 })"
    ```
  - **macOS**: `brew tap mongodb/brew && brew install mongodb-community && brew services start mongodb-community`
  - **Linux**: Install `mongodb-org` and run `sudo systemctl enable --now mongod`.
- **Option B — Zero-Setup SQLite Fallback (Skip installing MongoDB)**:
  - Do nothing extra! When you start the project without MongoDB running, the backend automatically saves data locally to `backend/data/pharmacy.db`.

### Step 4: Install Dependencies & Start the App
Open a terminal inside the `ruralclinic-pharmacy` folder and run:

```bash
npm install
npm run dev
```

*(On Windows, you can also just double-click **`start.bat`** — it automatically checks Node.js, installs `node_modules` on the first run, starts both backend and frontend, and opens your browser!)*

On first launch against an empty database, the backend automatically seeds **10 sample medicines** and **5 demo prescriptions** (`DEMO-RX-001` to `DEMO-RX-005`).

### Step 5: Verify Everything Is Working
1. Open **`http://localhost:5173`** in any browser to reach the **Login Page**.
2. Sign in using the one-click demo buttons or enter:
   - **Admin / Pharmacist**: Username `admin` · Password `admin123`
   - **Patient Portal**: Patient ID `PT-1003` (Suresh Patel — shows In Stock + Out of Stock items) or `PT-1001` (Ramesh Kumar — shows dispensed history) · Password `1234`
3. Check the bottom-left sidebar badge (when logged in):
   - **MongoDB Connected** (green dot) means it is reading/writing to MongoDB.
   - **SQLite Local** (amber dot) means it is running in built-in SQLite fallback mode.
4. Optional health check URL: open **`http://127.0.0.1:5000/api/health`** — you should see `"status": "ok"` and `"dbState": "connected"`.

### Optional: Open from Another Device on the Same Clinic Wi-Fi/LAN
1. Copy `.env.example` to `.env` and set `HOST=0.0.0.0`.
2. Start the server (`npm run server`) and run the frontend with host exposure (`npx vite --host`).
3. Access the app from other tablets/PCs on the clinic network using `http://<host-pc-local-ip>:5173`.

### Available npm Scripts

| Script | Command | Description |
|---|---|---|
| `npm run dev` | `concurrently -n api,web -c green,cyan "npm:server" "vite"` | Starts Express API and Vite dev server concurrently |
| `npm start` | `concurrently -n api,web -c green,cyan "npm:server" "vite --open"` | Starts API + Vite dev server and opens the browser |
| `npm run server` | `node backend/server.js` | Runs the Express 5 API server only |
| `npm run client` | `vite` | Runs the Vite frontend dev server only |
| `npm run build` | `vite build` | Builds production frontend bundle into `dist/` |
| `npm run preview` | `vite preview` | Previews the production frontend build locally |

---

## Environment Variables

Copy `.env.example` to configure settings. Vite reads `VITE_*` variables from `.env` automatically; backend variables are read from `process.env` (pass via shell or `node --env-file=.env backend/server.js`).

| Variable | Default | Description |
|---|---|---|
| `VITE_API_URL` | `""` (uses `/api`) | Frontend API base URL. Leave empty in local dev to use Vite's `/api` proxy; set to a full URL (e.g., `https://api.example.com/api`) for external deployments. |
| `PORT` | `5000` | Port for the Express HTTP server. |
| `HOST` | `127.0.0.1` | Host interface bound by the Express server. |
| `DB_DRIVER` | `auto` | Database mode: `"auto"` (MongoDB primary with SQLite fallback), `"mongodb"` (require MongoDB), or `"sqlite"` (force local SQLite). |
| `MONGO_URI` | `mongodb://127.0.0.1:27017` | MongoDB connection string. |
| `MONGO_DB` | `ruralclinic_pharmacy` | MongoDB database name. |
| `DB_FILE` | `backend/data/pharmacy.db` | SQLite file path used in `sqlite` or fallback mode. |
| `CORS_ORIGIN` | *(unset)* | Allowed `Access-Control-Allow-Origin` value (e.g., `http://localhost:5173`). Omit when using the same-origin Vite proxy. |
| `VAPID_SUBJECT` | `mailto:pharmacy@ruralclinic.local` | Contact `mailto:` or origin URI used in VAPID headers for Web Push. |
| `VAPID_PUBLIC_KEY` | *(auto-generated)* | Optional fixed VAPID public key. When unset, keys are generated once and stored in MongoDB/SQLite `settings`. |
| `VAPID_PRIVATE_KEY` | *(auto-generated)* | Optional fixed VAPID private key matching `VAPID_PUBLIC_KEY`. |

---

## Project Directory Layout

```text
ruralclinic-pharmacy/
├── .env.example
├── index.html
├── package.json
├── README.md
├── start.bat
├── USERS_GUIDE.md                   # Role-by-role guide: signup, password reset, Admin & Patient features
├── vite.config.js
├── docs/
│   └── DOCUMENTATION.md             # Full architecture, DB, API & component docs
├── public/
│   ├── clinic-hero-banner.jpg
│   ├── favicon.svg
│   ├── manifest.webmanifest         # PWA manifest for mobile installation & push
│   ├── medicine-inventory-banner.jpg
│   └── sw.js                        # Service Worker for background Web Push notifications
├── backend/
│   ├── auth.js                      # scrypt auth, Bearer sessions, seeded Admin/Patient users
│   ├── data/                        # Runtime SQLite storage (pharmacy.db)
│   ├── db.js                        # Dual-driver store (MongoDB + node:sqlite)
│   ├── demo.js                      # Seeds 5 demo prescriptions via API
│   ├── push.js                      # web-push integration & VAPID key management
│   ├── seed.js                      # Seeds 10 sample medicines into inventory
│   ├── server.js                    # Express 5 REST API (/api/*) & bootstrap
│   └── validators.js                # Shared prescription, item-append & inventory validators
└── src/
    ├── App.jsx                      # Auth gate, role-based router & top-level shell state
    ├── index.css                    # Clinical Daylight Apothecary tokens & modes
    ├── main.jsx                     # React root & persisted accessibility classes
    ├── components/
    │   ├── layout/
    │   │   ├── AccessibilityDialog.jsx
    │   │   └── AppShell.jsx         # Role-aware sidebar, mobile nav, LanguageSwitcher, logout
    │   ├── shared/
    │   │   ├── AppendPrescriptionDialog.jsx
    │   │   ├── EmptyState.jsx
    │   │   ├── LoadingSkeleton.jsx
    │   │   ├── MetricStrip.jsx
    │   │   ├── PageHeader.jsx
    │   │   ├── PrescriptionItemCard.jsx
    │   │   ├── PrescriptionQueueCard.jsx
    │   │   ├── PushNotificationCard.jsx
    │   │   ├── RestockDialog.jsx
    │   │   ├── StatusBadge.jsx
    │   │   ├── StepProgress.jsx
    │   │   ├── StockLevelBar.jsx
    │   │   ├── ValidationSummary.jsx
    │   │   └── WindowStatusBadge.jsx
    │   └── ui/
    │       ├── alert.jsx
    │       ├── badge.jsx
    │       ├── button.jsx
    │       ├── card.jsx
    │       ├── dialog.jsx
    │       ├── input.jsx
    │       ├── label.jsx
    │       ├── select.jsx
    │       ├── separator.jsx
    │       ├── switch.jsx
    │       ├── table.jsx
    │       ├── tabs.jsx
    │       └── textarea.jsx
    ├── lib/
    │   ├── api.js                   # Typed fetch wrapper & Bearer session helpers
    │   ├── i18n.js                  # EN / HI / TE translations & detector
    │   ├── push.js                  # Browser Service Worker & PushManager helpers
    │   ├── utils.js                 # cn() & date/time formatters
    │   └── validation.js            # Client-side form validation rules
    └── pages/
        ├── AlertsPage.jsx
        ├── DispensePage.jsx
        ├── EditPrescriptionPage.jsx
        ├── HistoryPage.jsx
        ├── InventoryPage.jsx
        ├── LoginPage.jsx
        ├── NewPrescriptionPage.jsx
        ├── OverviewPage.jsx
        ├── PatientDashboardPage.jsx
        ├── PatientHistoryPage.jsx
        ├── PatientListPage.jsx
        └── UsersPage.jsx
```

---

## API Endpoints Summary

All endpoints are served under `/api`. See [docs/DOCUMENTATION.md](docs/DOCUMENTATION.md#3-complete-rest-api-reference) for full query parameters, request bodies, and response schemas.

| Group | Method & Path | Purpose |
|---|---|---|
| **Health & Summary** | `GET /api/health` | Backend status, active DB driver (`mongodb` / `sqlite`), and target |
| | `GET /api/dashboard/summary` | Inventory/prescription/alert metrics, queue, watchlist, recent activity *(Admin)* |
| **Auth & Accounts** | `POST /api/auth/login` | Sign in with Admin (`admin`) or Patient ID (`PT-1001`) credentials |
| | `POST /api/auth/register` | Register a new Patient self-service account |
| | `GET /api/auth/me` | Return current authenticated user profile |
| | `PUT /api/auth/profile` | Update signed-in user profile (`name`, `phone`, `age`, `gender`, `address`) |
| | `PUT /api/auth/password` | Change password/PIN for signed-in user after verifying current PIN |
| | `POST /api/auth/logout` | Invalidate the active Bearer session |
| | `POST /api/auth/forgot-password` | Submit an admin-assisted password reset request for a Patient or Admin account |
| **Admin Users** | `GET /api/admin/users` | List all user accounts with role, search filters & prescription counts *(Admin)* |
| | `GET /api/admin/users/:id/details` | View user profile, demographic info, prescription history & activities *(Admin)* |
| | `PUT /api/admin/users/:id/profile` | Update any user's demographic/contact profile details *(Admin)* |
| | `PUT /api/admin/users/:id/block` | Block or unblock a user account and revoke active sessions *(Admin)* |
| | `DELETE /api/admin/users/:id` | Permanently delete a user account *(Admin)* |
| | `GET /api/admin/dispensed-patients` | List patients who received dispensed medicines, grouped with medicines & Staff ID *(Admin)* |
| | `POST /api/admin/users` | Create a new Patient or Admin / Pharmacist account *(Admin)* |
| | `PUT /api/admin/users/:id/password` | Change/reset password for any user & resolve pending reset requests *(Admin)* |
| | `GET /api/admin/reset-requests` | List Forgot Password recovery requests *(Admin)* |
| | `PUT /api/admin/reset-requests/:id/dismiss` | Dismiss a pending password reset request *(Admin)* |
| **Patient Portal** | `GET /api/patient/dashboard` | Patient summary KPIs, 3-day window statuses, and live stock availability |
| | `GET /api/patient/history` | Filterable/searchable prescription & dispensing history for the signed-in patient |
| **Web Push** | `GET /api/push/vapid-public-key` | Return VAPID public key for browser/mobile `PushManager` subscription |
| | `POST /api/push/subscribe` | Save browser/mobile Web Push subscription for current user |
| | `POST /api/push/unsubscribe` | Remove a push subscription endpoint |
| | `POST /api/push/test` | Send a live test Web Push notification to the current user's devices |
| **Inventory** | `GET /api/inventory` | Paginated inventory list with `search`, `form`, `lowStock`, `outOfStock` filters |
| | `POST /api/inventory` | Add a new medicine batch (returns `409` on duplicate name + strength) |
| | `PUT /api/inventory/:id` | Update inventory details and synchronize stock alerts |
| | `PUT /api/inventory/:id/threshold` | Update `reorderThreshold` and auto-sync/resolve stock alerts |
| | `PUT /api/inventory/:id/restock` | Increment stock quantity (and optional batch/expiry) & sync alerts |
| | `DELETE /api/inventory/:id` | Remove an inventory item and auto-resolve its open alerts |
| **Prescriptions** | `GET /api/prescriptions` | Paginated prescriptions (scoped to patient for `patient` role) with filters |
| | `POST /api/prescriptions` | Create a new prescription (`409` if `prescriptionId` already exists) |
| | `GET /api/prescriptions/:id` | Fetch a single prescription with 3-day window metadata |
| | `PUT /api/prescriptions/:id` | Update a non-dispensed prescription (clears stale match record) |
| | `POST /api/prescriptions/:id/append` | Append follow-up medicines & optional note to a non-dispensed prescription |
| | `POST /api/prescriptions/:id/reopen-window` | Reopen an expired 72-hour dispensing window for 3 more days *(Admin)* |
| | `DELETE /api/prescriptions/:id` | Delete a non-dispensed prescription and un-dispensed match record |
| **Matching & Dispensing** | `POST /api/prescriptions/:id/match` | Run 4-tier inventory matching (`422` if 3-day window expired) |
| | `GET /api/prescriptions/:id/record` | Retrieve stored matching/dispensing record |
| | `POST /api/prescriptions/:id/dispense` | Atomically validate window/stock, deduct stock, update alerts, finalize dispense |
| | `GET /api/dispensing/logs` | Paginated audit logs of completed/flagged dispenses *(Admin)* |
| **Alerts** | `GET /api/prescriptions/alerts/inventory` | Live list of low-stock and out-of-stock inventory items |
| | `GET /api/alerts/log` | Paginated alert history filtered by `resolved`, `severity`, `alertType` |
| | `PUT /api/alerts/log/:id/resolve` | Manually mark an open alert as resolved |
| | `PUT /api/alerts/log/:id/channel` | Update `sms` / `email` / `slack` notification delivery status |
| | `POST /api/alerts/push-summary` | Broadcast Out-of-Stock & Low-Stock summary Web Push to subscribed Admin devices |

---

## Demo Data Overview

When the backend starts against an empty database, `backend/seed.js` and `backend/demo.js` automatically populate sample data once:

### 10 Sample Inventory Medicines (`backend/seed.js`)

Default `reorderThreshold` is `10` and `expiryDate` is `2027-12-31`.

| Medicine | Generic Name | Form & Strength | Initial Stock | Shelf / Batch |
|---|---|---|---|---|
| **Paracetamol** | Acetaminophen | Tablet `500mg` | `240` units *(230 after demo)* | `Shelf A-1` / `BATCH-A-1` |
| **Amoxicillin** | Amoxicillin | Capsule `500mg` | `6` units *(3 after demo — low stock)* | `Shelf A-2` / `BATCH-A-2` |
| **Ibuprofen** | Ibuprofen | Tablet `400mg` | `120` units | `Shelf A-3` / `BATCH-A-3` |
| **Metformin** | Metformin Hydrochloride | Tablet `500mg` | `90` units | `Shelf B-1` / `BATCH-B-1` |
| **Amlodipine** | Amlodipine Besylate | Tablet `5mg` | `0` units *(out of stock)* | `Shelf B-2` / `BATCH-B-2` |
| **Cetirizine** | Cetirizine Hydrochloride | Tablet `10mg` | `60` units *(55 after demo)* | `Shelf B-3` / `BATCH-B-3` |
| **Omeprazole** | Omeprazole | Capsule `20mg` | `8` units *(low stock)* | `Shelf C-1` / `BATCH-C-1` |
| **ORS** | Oral Rehydration Salts | Powder `21g` | `150` units *(145 after demo)* | `Shelf C-2` / `BATCH-C-2` |
| **Azithromycin** | Azithromycin | Tablet `500mg` | `30` units | `Shelf C-3` / `BATCH-C-3` |
| **Salbutamol Syrup** | Salbutamol | Syrup `2mg/5ml` | `12` bottles | `Shelf D-1` / `BATCH-D-1` |

### 5 Demo Prescriptions (`backend/demo.js`)

| ID | Patient | Doctor & Diagnosis | Items | Initial Workflow State |
|---|---|---|---|---|
| `DEMO-RX-001` | Ramesh Kumar (42y, `PT-1001`) | Dr. Anita Sharma — Viral fever with dehydration | Paracetamol 500mg (`10`), ORS 21g (`5`) | **Dispensed** (`STAFF-01`) |
| `DEMO-RX-002` | Lakshmi Devi (35y, `PT-1002`) | Dr. Anita Sharma — Throat infection | Amoxicillin 500mg (`3`), Cetirizine 10mg (`5`) | **Dispensed** (`STAFF-01`) |
| `DEMO-RX-003` | Suresh Patel (58y, `PT-1003`) | Dr. Vikram Rao — Type 2 diabetes, hypertension | Metformin 500mg (`60`), Amlodipine 5mg (`30`) | **Matched** (Amlodipine out of stock) |
| `DEMO-RX-004` | Priya Reddy (29y, `PT-1004`) | Dr. Vikram Rao — Acid reflux | Omeprazole 20mg (`14`) | **Pending** |
| `DEMO-RX-005` | Mohan Singh (9y, `PT-1005`) | Dr. Anita Sharma — Wheezing, chest infection | Salbutamol Syrup 2ml (`1`), Azithromycin 500mg (`3`) | **Pending** |

---

## Troubleshooting

- **Node.js version error (`node:sqlite` missing)**: Ensure Node.js `>= 22.5` is installed (`node -v`). Earlier Node releases do not include `node:sqlite`.
- **SQLite fallback active instead of MongoDB**: If the sidebar footer reads **SQLite Local** instead of **MongoDB Connected**, MongoDB was unreachable at `MONGO_URI` (`mongodb://127.0.0.1:27017`) within the 3-second timeout. Start the MongoDB service or set `DB_DRIVER=mongodb` to fail fast with the exact connection error.
- **API connection refused / proxy `ECONNREFUSED` in Vite**: Start both processes together with `npm run dev`, or ensure `npm run server` is running on `127.0.0.1:5000` before starting `npm run client`.
- **Resetting demo & inventory data**: Stop the server, delete `backend/data/pharmacy.db` (and `-wal`/`-shm` files) in SQLite mode or drop the `ruralclinic_pharmacy` database in MongoDB, then restart `npm run server` to re-run `seedInventory()` and `seedDemo()`.
- **Backend `.env` values not picked up**: `backend/server.js` reads `process.env` directly without `dotenv`. Export variables in your shell or run `node --env-file=.env backend/server.js`.

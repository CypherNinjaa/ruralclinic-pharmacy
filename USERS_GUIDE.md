# RuralClinic Pharmacy — Users Guide

A practical, role-by-role guide explaining how accounts are created, how the admin-assisted password reset flow works, and every feature available to **Patients** and **Admins / Pharmacists** in **RuralClinic Pharmacy**.

---

## 1. Test / Demo User Credentials

Open the web application at **`http://localhost:5173`** (with the Express API running on `http://127.0.0.1:5000`).

On first launch against an empty database, the backend (`backend/auth.js`) seeds the following test accounts automatically. All of them can be typed manually on the Login screen or triggered via the **Demo accounts** buttons:

| Role | Name | Login ID / Username | Phone *(alternative login)* | Password / PIN | What This Test Account Shows |
|---|---|---|---|---|---|
| **Admin / Pharmacist** | Dr. Anita Sharma | `admin` *(or `STAFF-01`)* | — | `admin123` | Full clinic workbench, dispensing, stock alerts, and `Users & Access` |
| **Patient** | Ramesh Kumar | `PT-1001` | `9800001001` | `1234` | Completed & dispensed prescription history (`DEMO-RX-001`) |
| **Patient** | Lakshmi Devi | `PT-1002` | `9800001002` | `1234` | Completed & dispensed throat-infection prescription (`DEMO-RX-002`) |
| **Patient** | Suresh Patel | `PT-1003` | `9800001003` | `1234` | Active 3-day open window (`DEMO-RX-003`) with `In Stock` (Metformin) & `Out of Stock` (Amlodipine) items |
| **Patient** | Priya Reddy | `PT-1004` | `9800001004` | `1234` | Active pending prescription (`DEMO-RX-004`) with `Low Stock` (Omeprazole) item |
| **Patient** | Mohan Singh | `PT-1005` | `9800001005` | `1234` | Active pending prescription (`DEMO-RX-005`) with `In Stock` items (ready for Append/Dispense testing) |

---

## 2. How New Users Are Created

RuralClinic Pharmacy supports two account creation paths: **self-service signup for Patients**, and **Admin provisioning for both Patients and Admin/Pharmacist staff**.

### Option A — Patient Self-Registration (`Register` Tab)
Patients can create their own portal account directly from the Login screen (`src/pages/LoginPage.jsx` → `POST /api/auth/register`) without manually entering a Patient ID:

1. On the Login page, click the **`Register`** tab.
2. Fill in only 3 fields:
   - **Full Name** *(required)*: At least 2 characters.
   - **Phone Number** *(required)*: 6–25 characters (used to sign in alongside your Patient ID; must be unique).
   - **PIN / Password** *(required)*: Minimum 4 characters.
3. Click **`Create Patient Account`**.
4. The backend automatically generates the next sequential **`Patient ID`** (e.g., `PT-1006`), hashes the password using Node `crypto.scryptSync` with a random 16-byte salt, displays the newly generated Patient ID right on screen after signup, and lets the user continue straight to **Patient Dashboard** (or sign in using that Patient ID / Phone + Password to redirect automatically to their dashboard).

> **Security Note:** Public self-registration creates **Patient** accounts only. Staff/Admin accounts cannot be created through the public `Register` tab.

### Option B — Admin Creating Any User (`Users & Access` → `Create User`)
Only authenticated **Admin / Pharmacist** users can create staff accounts or manually provision patient accounts (`src/pages/UsersPage.jsx` → `POST /api/admin/users`):

1. Sign in as **Admin** and open **`Users & Access`** in the sidebar.
2. Click **`Create User`** (`#create-user-open-btn`).
3. Choose **Account Role**:
   - **`Patient Portal User`**: Enter `Patient ID` (e.g. `PT-1006`), `Full Name`, optional `Phone`, and `Initial Password / PIN` (min 4 chars).
   - **`Admin / Pharmacist`**: Enter `Admin Username` (3–50 lowercase letters/numbers/`.`/`-`/`_`), optional `Staff ID` (e.g. `STAFF-02`), `Full Name`, optional `Phone`, and `Initial Password`.
4. Click **`Create User`**. Duplicate usernames, Patient IDs, or Staff IDs are rejected cleanly (`409`), and an audit entry is recorded in Recent Clinic Activity.

---

## 3. How Password Reset Works

Because RuralClinic Pharmacy operates in rural primary health clinics without external SMTP/email dependencies, forgotten passwords use an **Admin-Assisted Password Recovery** workflow:

```mermaid
flowchart LR
    User["Patient or Staff clicks 'Forgot password?'"] -->|"POST /api/auth/forgot-password"| Ticket["Pending Reset Request stored in reset_requests"]
    Ticket -->|"Web Push Alert sent to Admin devices"| Admin["Admin opens 'Users & Access' tab"]
    Admin -->|"Clicks 'Set New Password' (PUT /api/admin/users/:id/password)"| Hash["scrypt passwordHash updated + Request resolved + Old sessions revoked"]
    Hash --> Login["User signs in with new password / PIN"]
```

### Step 1 — Request a Reset from the Login Screen
1. On `Patient Login` or `Admin Login`, click **`Forgot password?`** next to the password label.
2. Enter your **Patient ID, Phone, or Admin Username** (and an optional note such as `"Waiting at pharmacy counter"`).
3. Click **`Request Admin Password Reset`** (`POST /api/auth/forgot-password`).
4. The system verifies the account exists, saves a `pending` reset request in MongoDB/SQLite (`reset_requests`), logs an auth warning in clinic activity, and dispatches a **Mobile Web-Push notification** to subscribed Admin devices.

### Step 2 — Admin Sets the New Password
Admin has full authority to reset or change the password for **any user (Patient or Admin)** at any time—whether or not a Forgot Password request was submitted:

1. Admin opens **`Users & Access`** from the sidebar (`src/pages/UsersPage.jsx`).
2. Any pending requests appear at the top under **Pending Password Reset Requests** with the user's name, ID, role, timestamp, and note:
   - Click **`Set New Password`** to open the reset dialog directly for that account, or click **`Dismiss`** to clear the ticket.
3. Alternatively, search or filter (**All Users**, **Patients**, **Admins**) in the directory table and click **`Reset Password`** on **any user row**.
4. Enter and confirm the new Password / PIN (minimum 4 characters) and click **`Save New Password`** (`PUT /api/admin/users/:id/password`).
5. **What happens automatically on save:**
   - The user's `passwordHash` is updated with a new `scrypt` salt + hash.
   - Any open `pending` reset requests for that user are marked `resolved`.
   - All other active Bearer login sessions for that user are revoked immediately (if an Admin resets their own password, their current session remains active).
   - An audit entry (`Admin reset password for <user>`) is logged.

---

## 4. Patient (User) Features

When signed in with a `patient` role account, navigation is scoped strictly to the Patient Portal (`403 Forbidden` if attempting to access Admin endpoints):

| Feature / Page | What Patients Can Do |
|---|---|
| **Login, Registration & Recovery** (`LoginPage.jsx`) | Sign in via Patient ID or Phone + PIN, register new Patient Portal accounts, request admin password resets via `Forgot password?`, or switch languages (`EN / हिं / ते`). |
| **Patient Dashboard** (`PatientDashboardPage.jsx`) | View 4 live KPIs (**Total Prescriptions**, **3-Day Window Open**, **Dispensed**, **Window Expired**), **My Profile** (manage Full Name, Phone Number, Age, Gender, Village/Address, and Change PIN directly via `Edit Profile` & `Change PIN` dialogs), active prescriptions with 3-day window badges and shelf locations (`In Stock`, `Low Stock`, `Out of Stock`), plus the **always-visible Prescription & Dispensing History** timeline right on the dashboard (complete with filters, search, medicine stock state, and dispensing details without needing a separate click). |
| **Mobile Web-Push Alerts** (`PushNotificationCard.jsx`) | Subscribe mobile phones or desktop browsers (`Enable Mobile Push`), disable subscriptions, or send a test notification (`Test Push`). Receives push alerts when a new prescription is issued, medicines are appended, a 3-day window is reopened, or dispensing completes. |
| **My History** (`PatientHistoryPage.jsx`) | Browse complete prescription & dispensing timeline, filter by **All History**, **3-Day Window Open**, **Dispensed**, or **Expired**, search by RX ID/doctor/diagnosis/medicine, and expand rows for per-medicine stock status, dispensing decisions, pharmacist Staff ID, and prescription notes. |
| **Accessibility & Multi-Language** (`AppShell.jsx`) | Switch interface language (**English**, **Hindi**, **Telugu**) and toggle **Large-Text Mode** or **High-Contrast Mode**. |

---

## 5. Admin / Pharmacist Features

When signed in with an `admin` role account, staff access all 8 clinical & operational modules:

| Module / Tab | Key Capabilities |
|---|---|
| **Overview / Workbench** (`OverviewPage.jsx`) | 4-column Stock KPI strip (**Total Medicines**, **Low Stock**, **Out of Stock**, **Open Alerts**), **Prescriptions Ready to Dispense** queue with 3-day window badges and **`+ Append`**, **`Edit`**, and **`Dispense`** actions, **Stock Safety Watchlist** with live progress bars and inline **`Restock`**, and **Recent Clinic Activity** audit stream. |
| **New Prescription** (`NewPrescriptionPage.jsx`) | 3-step guided creation wizard with client/server validation, medicine catalog autocomplete (auto-filling generic names), inline **Auto-Match Inventory** check, automatic 72-hour window initialization, and optional patient Web Push notification. |
| **Edit Prescription & 3-Day Window** (`EditPrescriptionPage.jsx`) | **Automatic instant search** as you type by **Phone Number**, **Patient Name**, **Patient ID**, or **Prescription ID** (no search click required). If a registered patient has not been issued any prescriptions yet, displays a clear notice (*"No prescriptions have been issued to <Name> (<PT-ID>) yet"*). Review field diffs (`changedCount`), view/reopen expired 3-day windows (**`Reopen 3-Day Window`**), and add follow-up medicines via **`Append Medicines`**. |
| **Append Option** (`AppendPrescriptionDialog.jsx`) | Add one or more new medicines plus an optional clinical follow-up note to an existing non-dispensed prescription (`POST /api/prescriptions/:id/append`) from **Overview**, **Edit Prescription**, or **Dispense**. Re-evaluates match readiness without losing prior items. |
| **Dispense Workflow** (`DispensePage.jsx`) | 4-step dispensing flow: (1) Load & 4-tier auto-match (`exact`, `generic`, `alternative`, `unmatched`) protected by a **`422` 3-day expired window guard** with one-click Admin reopen & retry; (2) Item-by-item physical verification (`Confirm Dispense` disabled if out of stock, or `Flag for Review` with reason) + inline **`Append Medicine`**; (3) `Staff ID` authorization; (4) Atomic stock deduction, alert sync, printable receipt, and Patient Web Push confirmation. |
| **Stock & Levels** (`InventoryPage.jsx`) | Track medicines, batch numbers, shelf locations, and expiry dates; filter by **All Stock**, **Low Stock**, and **Out of Stock**; edit reorder thresholds inline; restock quantities/batches; add new medicines; or delete items (auto-resolving linked alerts). |
| **Dispensing Logs** (`HistoryPage.jsx`) | Audit trail of all completed and flagged dispenses filterable by status, search keyword, and date, with expandable per-item decisions and stock deductions. |
| **Patient List** (`PatientListPage.jsx`) | Dedicated list of **all patients who have received dispensed medicines** (`GET /api/admin/dispensed-patients`), featuring automatic instant search by name, phone, ID, RX ID, or medicine, summary metrics, and expandable per-visit medicine & Staff ID records. |
| **Alerts & Mobile Web Push** (`AlertsPage.jsx`) | Dedicated **Out of Stock** (`critical`) and **Low Stock** (`warning`) metrics, active alert cards with progress bars and **`Restock`** action, **`Mobile Web-Push Stock & Clinic Alerts`** subscription card, manual **`Push Stock Summary`** broadcast (`POST /api/alerts/push-summary`), automatic Admin Web Push when items drop low/out of stock, 30-second auto-refresh toggle, and `SMS` / `EMAIL` / `SLACK` delivery logs. |
| **Users & Access** (`UsersPage.jsx`) | View all Patient and Admin/Staff accounts with live prescription counts (`X rx`), click **`View Data`** to inspect demographics, prescription history, & activities (with **`Edit Details`**), **Block / Unblock** accounts immediately (`PUT /api/admin/users/:id/block`), **Delete** accounts (`DELETE /api/admin/users/:id`), create new Patient or Admin users, resolve **Pending Password Reset Requests**, and reset any user's password. |

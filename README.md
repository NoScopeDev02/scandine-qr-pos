# ScanDine — Multi-Tenant QR Ordering & Kitchen POS SaaS

ScanDine is a full-stack, multi-tenant QR-code restaurant ordering, kitchen management, and digital billing web application built with **React 19**, **Vite 7**, **Tailwind CSS v4**, and **Firebase (Authentication, Firestore, Hosting)**.

Guests scan a table-specific QR code to browse an up-to-date digital menu, ask an AI Menu Concierge for dish recommendations, place orders without installing an app, track live kitchen status, split bills, and pay in 1 tap via UPI apps—while restaurant staff manage everything in real time from a live Kitchen Kanban Board.

- **Live Deployment:** https://scandine-app.web.app
- **1-Click Interactive Demo:** `/demo/table/1` (zero login or Firestore setup required)

---

## Table of Contents

1. [Key Features](#key-features)
2. [Tech Stack](#tech-stack)
3. [Architecture & Security Model](#architecture--security-model)
4. [Project Structure](#project-structure)
5. [Application Routes](#application-routes)
6. [Firestore Data Model & Indexes](#firestore-data-model--indexes)
7. [Local Setup & Environment Variables](#local-setup--environment-variables)
8. [Available Scripts](#available-scripts)
9. [Firebase Deployment](#firebase-deployment)
10. [Production Hardening Roadmap](#production-hardening-roadmap)

---

## Key Features

### Customer Experience (No App Download)
- **Zero-Login Table QR Ordering:** Guests open `/:restaurant_slug/table/:table_token` directly in any mobile browser.
- **Dietary & Availability Indicators:** Displays Veg / Non-Veg / Egg badges (`dietary_type`) and `Sold Out` overlays (`is_available: false`).
- **Interactive Cart & Tax Calculation:** Append-only order creation with real-time Subtotal, GST, and Service Charge breakdown plus chef notes.
- **Live 4-Stage Token Tracker:** Real-time Firestore `onSnapshot` tracker (`Pending` → `In Kitchen` → `Ready` → `Served`), with guest cancellation allowed while `pending`.
- **1-Tap Solo & Group UPI Checkout:**
  - Direct **`Pay ₹X in UPI App`** button (`upi://pay?...`) plus quick-launch links for **GPay** (`tez://`), **PhonePe** (`phonepe://`), and **Paytm** (`paytmmp://`).
  - 1-tap **Copy UPI ID** fallback and embedded dynamic QR code (`qrcode.react`) for group or second-phone scanning.
  - **Cash**, **UPI**, and **Split (Cash + UPI)** payment modes, plus **1–10 Guest Equal Per-Person Bill Split**.
- **AI Menu Concierge (`TasteBot`):** Gemini-powered dish recommendation drawer (Pro / active trial feature, with demo fallback).
- **Zero-Login Live Demo (`/demo/table/1`):** Client-side interactive cafe demo with simulated Kitchen Kanban stage progression, 1-click `+ Add` AI Concierge picks, and Bill/UPI preview.

### Restaurant Admin & Kitchen POS
- **Live Kitchen Kanban Board (`KanbanBoard`):** Real-time columns (`New Orders`, `Preparing`, `Ready`), audio + speech synthesis order alerts (with Sound On / Muted toggle), Order History, Table Grid view, and thermal-width (`300px`) receipt printing.
- **Table Check-In, Store Toggle & Anti-Fake-Order Protection:**
  - **Store Open / Closed** toggle in `KanbanBoard` and `Settings` to pause incoming QR orders off-hours while keeping menus browsable.
  - **Table Open / Lock** controls with **rotating 4-digit Session PINs** displayed to staff on open tables.
  - Automatic table locking, `last_cleared_at` stamping, and PIN rotation on checkout or End-of-Day reset.
- **Menu Manager (`MenuManager`):** Full Create, Read, Update (`Edit2`), Delete, category filtering, search, availability toggle, and Veg/Non-Veg/Egg selector.
- **QR & Store Settings (`Settings`):** Configure slug, table count, merchant UPI ID, GST %, Service Charge %, QR security mode (`pin` / `unlock_only` / `open`), legacy numeric URL toggle, per-table QR token regeneration, single-table JPG/PDF export, and bulk multi-page PDF QR printing (`html2canvas` + `jsPDF`).
- **AI Business Analytics (`Analytics`):** Period filters (`7 Days`, `Monthly`, `3 Months`, `Yearly`, `All Time`), Recharts revenue & top-items charts, and Gemini-powered sales trend/tip insights (guarded by `FeatureGuard` & `ProOnlyGuard`).
- **Multi-Tenant Onboarding & Super Admin Command Center:**
  - Email/Password and Google OAuth signup (`SignupPage`) → slug claim (`SetupWizard`) → 14-day Pro trial.
  - Super Admin Portal (`/super-admin-portal`) tracking active hotels, Pro/Trial status, live aggregated order volume & revenue, account suspension, and plan duration overrides.
- **PWA & Dark/Light Theme:** Installable Progressive Web App (`vite-plugin-pwa`) with `ThemeToggle` across the app.

---

## Tech Stack

| Layer | Technology | Version |
| :--- | :--- | :--- |
| **UI Framework** | React (`react`, `react-dom`) | `^19.2.0` |
| **Build Tool** | Vite (`vite`, `@vitejs/plugin-react`) | `^7.3.1` |
| **Routing** | React Router (`react-router-dom`) | `^7.13.1` |
| **Styling** | Tailwind CSS (`tailwindcss`, `@tailwindcss/postcss`) | `^4.2.1` |
| **Animations** | Framer Motion (`framer-motion`) | `^12.35.1` |
| **Icons** | Lucide React (`lucide-react`) | `^0.576.0` |
| **Charts** | Recharts (`recharts`) | `^3.8.0` |
| **QR & PDF Export** | `qrcode.react`, `html2canvas`, `jspdf` | `^4.2.0`, `^1.4.1`, `^4.2.1` |
| **AI SDK** | `@google/generative-ai` | `^0.24.1` |
| **Backend / BaaS** | Firebase JS SDK (`firebase` — Auth, Firestore, Hosting) | `^12.10.0` |
| **PWA** | `vite-plugin-pwa` (Workbox `autoUpdate`) | `^1.2.0` |
| **Linting** | ESLint (`eslint`, `eslint-plugin-react-hooks`, `react-refresh`) | `^9.39.1` |

---

## Architecture & Security Model

### Multi-Tenant Isolation & Anti-Fake-Order Defense
1. **Opaque Per-Table QR Tokens:** Each table URL uses a cryptographically random `tbl_<12-hex>` token (`generateTableToken()`) instead of sequential `/table/1`, `/table/2` numbers. Numeric guessing is blocked unless `allow_legacy_table_urls` is explicitly enabled in `Settings`. Staff can rotate any table's token individually to invalidate a leaked QR sticker.
2. **Server-Enforced Firestore Rules (`isValidTableWrite` in `firestore.rules`):** Every order or service-request write is validated server-side against:
   - `is_accepting_orders != false` (Store Open)
   - `table_token == restaurants/{id}.tables[tableId].token` (or `allow_legacy_table_urls == true`)
   - `tables[tableId].is_open == true` (when `table_security_mode` is `"pin"` or `"unlock_only"`)
   - `table_pin == restaurants/{id}/private/secrets.pins[tableId]` (when `table_security_mode == "pin"`). Because `private/secrets` is readable only by the owning restaurant (`isOwner(restaurantId)`), remote attackers cannot read the active table PIN from Firestore.
3. **Append-Only Guest Orders:** Guest clients only `create` new `orders` documents (`status == "pending"`, `is_archived == false`, non-empty `items`, non-negative numeric `total_amount`) and may only `update` a `pending` order to `cancelled` (`affectedKeys().hasOnly(['status', 'cancelled_at'])`).
4. **Route-Level Code Splitting & PWA Cache Control:** Heavy admin bundles (`recharts`, `jspdf`, `html2canvas`) are lazy-loaded via `React.lazy`, while `firebase.json` configures `Cache-Control: no-cache, no-store, must-revalidate` for `sw.js`, `registerSW.js`, `index.html`, and `manifest.webmanifest`.

---

## Project Structure

```text
multi-tenant-qr-pos/
├── public/                             # Static assets & PWA icons (hero-card.png, icon-192x192.png, etc.)
├── scripts/
│   ├── seed_emulator.cjs               # Local Firestore emulator sample seeder
│   └── seed_plans.js                   # Reference subscription plan definitions
├── src/
│   ├── components/
│   │   ├── admin/
│   │   │   ├── ProtectedRoute.jsx      # Auth guard with loading spinner
│   │   │   ├── SuperAdminRoute.jsx     # UID + email guard for Super Admin Portal
│   │   │   └── ProOnlyGuard.jsx        # Subscription / trial access wall
│   │   ├── common/
│   │   │   ├── FeatureGuard.jsx        # Route-level Pro access guard
│   │   │   └── ThemeToggle.jsx         # Dark / Light mode switch
│   │   └── customer/
│   │       ├── BillModal.jsx           # Itemized receipt, equal split, UPI trigger
│   │       ├── CartModal.jsx           # Append-only order submission + Table PIN input
│   │       ├── CheckoutModal.jsx       # 1-tap UPI app launch, Copy UPI ID, Split/Cash & QR
│   │       ├── LiveTokenTracker.jsx    # Real-time 4-stage order tracker + cancellation
│   │       ├── MenuItemCard.jsx        # Menu item card with Veg/Non-Veg/Egg & Sold Out UI
│   │       └── TasteBot.jsx            # Gemini AI Menu Concierge modal
│   ├── contexts/
│   │   ├── AuthContext.jsx             # Firebase Auth state provider
│   │   ├── CartContext.jsx             # Path-isolated shopping cart state
│   │   └── ThemeContext.jsx            # Theme persistence (`data-theme`)
│   ├── hooks/
│   │   └── useSubscription.js          # Real-time plan & trial status hook
│   ├── pages/
│   │   ├── LandingPage.jsx / .css      # Optimized landing page + Bento Grid + Lead Form
│   │   ├── SignupPage.jsx / .css       # Email & Google restaurant registration
│   │   ├── SetupWizard.jsx             # Slug availability check & table token initialization
│   │   ├── admin/
│   │   │   ├── DashboardLayout.jsx     # Responsive sidebar + mobile bottom nav bar
│   │   │   ├── KanbanBoard.jsx         # Live Kitchen Kanban, Table Grid, Check-In & PINs
│   │   │   ├── MenuManager.jsx         # Menu CRUD, Edit, Veg/Non-Veg/Egg, Availability
│   │   │   ├── Analytics.jsx           # Revenue/Item charts & Gemini Business Insights
│   │   │   ├── Settings.jsx            # Store config, QR generator/PDF, security & cleanup
│   │   │   ├── SubscriptionPlans.jsx   # Lite/Pro plan selection & UPI checkout
│   │   │   ├── SuperAdminPortal.jsx    # Multi-tenant registry, metrics & plan overrides
│   │   │   ├── Login.jsx               # Admin & Super Admin sign-in
│   │   │   ├── Billing.jsx / Taxes.jsx # Legacy admin pages (routes redirect to /admin/settings)
│   │   └── customer/
│   │       ├── CustomerMenu.jsx        # Real-time QR menu & session lifecycle
│   │       ├── DemoCustomerMenu.jsx    # Zero-login interactive live demo (/demo/table/1)
│   │       └── ScanTable.jsx           # Legacy /scan/:table_number redirector
│   ├── utils/
│   │   ├── proAccess.js                # Unified Pro / trial expiry evaluator
│   │   └── restaurantHelpers.js        # Slug, display name, table tokens, PINs & UPI links
│   ├── App.jsx                         # Lazy-loaded routes & providers
│   ├── firebase.js                     # Firebase initialization (`auth`, `db`)
│   ├── index.css                       # Design tokens & Tailwind v4 base styles
│   └── main.jsx                        # App entry + PWA controllerchange auto-reload
├── .env.example                        # Required Vite environment variables template
├── eslint.config.js                    # ESLint v9 flat config
├── firebase.json                       # Firestore, Hosting headers/rewrites & Emulator config
├── firestore.indexes.json              # Composite indexes for orders & service_requests
├── firestore.rules                     # Multi-tenant & table-token/PIN security rules
├── package.json                        # Dependencies and npm scripts
└── vite.config.js                      # Vite + Tailwind + VitePWA configuration
```

---

## Application Routes

| Route | Access | Description |
| :--- | :--- | :--- |
| `/` | Public | Marketing landing page, pricing, lead inquiry modal |
| `/demo`, `/demo/table/:table_number` | Public | 1-click interactive customer menu demo (no login/Firestore) |
| `/signup` | Public | Restaurant registration (Email/Password or Google) |
| `/setup-wizard` | Authenticated | Unique URL slug claim & initial table setup |
| `/login` | Public | Restaurant Owner & Super Admin login |
| `/admin/orders` | Protected | Live Kitchen Kanban, Table Check-In, PINs & Table Grid |
| `/admin/analytics` | Protected + Pro | Revenue charts, top items & Gemini Business Insights |
| `/admin/menu` | Protected | Menu CRUD, dietary badges & availability toggles |
| `/admin/settings` | Protected | Store settings, QR PDF/JPG export, QR security & cleanup |
| `/admin/subscription` | Protected | Lite & Pro plan selection |
| `/admin/billing`, `/admin/taxes` | Protected | Redirects to `/admin/settings` |
| `/super-admin-portal` | Super Admin | Platform-wide restaurant management & revenue metrics |
| `/:restaurant_slug/table/:table_number` | Public | Customer QR menu (resolves opaque `tbl_...` token) |
| `/:restaurant_slug/scan/:table_number` | Public | Legacy QR redirector to `/:restaurant_slug/table/:token` |

---

## Firestore Data Model & Indexes

- **`restaurants/{restaurantId}`:** `name`, `restaurantName`, `slug`, `restaurant_slug`, `total_tables`, `tables` (`{ [num]: { number, token, is_open, last_cleared_at } }`), `table_security_mode` (`"pin" | "unlock_only" | "open"`), `is_accepting_orders`, `allow_legacy_table_urls`, `upi_id`, `gst_percent`, `service_charge_percent`, `plan`, `planStatus`, `is_trial`, `trial_expires_at`, `subscription_end`, `is_suspended`.
- **`restaurants/{restaurantId}/menu/{itemId}`:** `restaurantId`, `restaurant_slug`, `name`, `price`, `category`, `description`, `image_url`, `dietary_type` (`"veg" | "non_veg" | "egg"`), `is_available`, `created_at`.
- **`restaurants/{restaurantId}/private/secrets`:** Owner-only document storing `pins` (`{ [tableId]: "4829" }`) for server-side rule validation.
- **`orders/{orderId}`:** `restaurantId`, `restaurant_slug`, `tableId`, `table_token`, `table_pin`, `customer_name`, `items`, `subtotal`, `gst_percent`, `service_charge_percent`, `total_amount`, `status` (`"pending" | "preparing" | "ready" | "completed" | "paid" | "rejected" | "cancelled"`), `is_archived`, `token_number`, `customer_notes`, `created_at`.
- **`service_requests/{reqId}`:** `restaurantId`, `tableId`, `table_token`, `table_pin`, `type` (`"waiter" | "bill" | "checkout"`), `status` (`"pending" | "resolved"`), `payment_mode`, `total_amount`, `notes`, `created_at`.
- **`leads/{leadId}`:** Public `create` from landing page lead modal; Super Admin `read`/`write`.

Composite indexes configured in `firestore.indexes.json`:
- `orders`: `(restaurantId, created_at)`, `(restaurantId, is_archived)`, `(restaurantId, tableId, created_at)`, `(restaurantId, tableId, is_archived)`
- `service_requests`: `(restaurantId, status)`

---

## Local Setup & Environment Variables

### Prerequisites
- **Node.js** 18+ (20+ recommended) and **npm**
- A **Firebase** project with **Authentication** (Email/Password + Google) and **Cloud Firestore** enabled

### Installation

```bash
git clone <your-repo-url>
cd multi-tenant-qr-pos
npm install
```

Create a `.env` file in the project root based on `.env.example`:

```env
VITE_FIREBASE_API_KEY=your_firebase_web_api_key
VITE_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your-project-id
VITE_FIREBASE_STORAGE_BUCKET=your-project.firebasestorage.app
VITE_FIREBASE_MESSAGING_SENDER_ID=your_messaging_sender_id
VITE_FIREBASE_APP_ID=your_firebase_app_id
VITE_SUPER_ADMIN_UID=your_firebase_super_admin_uid
VITE_SUPER_ADMIN_EMAIL=your_super_admin_email@example.com
VITE_GEMINI_API_KEY=your_gemini_api_key
```

`src/firebase.js` reads all Firebase config values automatically from `VITE_FIREBASE_*` environment variables.

Start the local development server:

```bash
npm run dev
```

---

## Available Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Vite development server with HMR |
| `npm run build` | Build optimized production bundle and PWA service worker into `dist/` |
| `npm run lint` | Run ESLint across the codebase |
| `npm run preview` | Preview the production `dist/` build locally |

---

## Firebase Deployment

Deploy Firestore security rules, composite indexes, and the compiled web app to Firebase Hosting:

```bash
npm run build
npx firebase-tools login
npx firebase-tools deploy --only firestore,hosting
```

---

## Production Hardening Roadmap

Before onboarding high-volume commercial tenants at scale, plan to add:
- **Firebase Cloud Functions Proxy:** Move Gemini AI requests off the client bundle (`VITE_GEMINI_API_KEY`) and scope `orders`/`service_requests` reads using short-lived custom session tokens.
- **Staff RBAC:** Separate `owner`, `manager`, `kitchen`, and `waiter` logins instead of a shared restaurant UID login.
- **Silent Thermal Printing:** Local ESC/POS Print Bridge consuming a `print_jobs` queue for automatic Kitchen KOT and counter bills.
- **Online Order Aggregation & Billing:** Zomato/Swiggy webhook integration (via UrbanPiper or partner APIs) and automated Razorpay subscription webhooks.

# VeeCleen

VeeCleen is a multi-vendor dry-cleaning marketplace that connects customers with local dry-cleaning shops.

Customers can discover nearby shops, browse the services offered by each shop, place pickup orders, track their orders, and manage their account from a single platform.

The project is being developed as a full-stack platform with a Django REST Framework backend, a React web frontend, and an Expo React Native Delivery Agent mobile application.

---

## Project Status

**Current branch:** `fix/frontend-bugs` (latest commit: `c109154`)  
**Current phase:** Customer UI fixes completed and verified; **next phase is Shop Admin frontend bug fixing.**

> **Status Note:** Individual modules are at different stages of implementation, testing, and deployment. Not every module is production-ready yet; the Delivery Agent mobile application, Shop Admin frontend bug fixes, automated frontend tests, and broader production hardening remain ongoing.

### Customer MVP & UI Fixes — Implemented & Verified

The customer-facing MVP has been implemented and merged into `main`. Subsequent customer navigation, profile dropdown, login redirect, and global scroll restoration fixes are implemented and committed on `fix/frontend-bugs` (`c109154`).

### Platform Admin MVP — Implemented & Merged

The Platform Admin MVP has been implemented and merged into `main`. It provides authenticated Platform Admin monitoring and workflow tools for the marketplace.

### Shop Admin MVP — Implemented (Bug Fixing Next)

The Shop Admin module has been implemented across frontend and backend, including shop profile and operating hours management, operational status control, service catalog configuration, service request proposals, order lifecycle management (acceptance, rejection with reasons, processing, ready), delivery agent management, and pickup/delivery task assignment.

Previously, Shop Admin frontend workflows were manually verified and 110 relevant backend Django tests passed across `shops`, `orders`, and `logistics`. Additional Shop Admin frontend bug fixing is the next active development phase.

### Production Email (Resend) — Deployed & Partially Verified in Production

Transactional HTTPS email delivery via Resend (`django-anymail==15.3`, commit `fbccb57`) is implemented and deployed on Render. **Forgot Password OTP, OTP verification, password reset, and subsequent login have been successfully tested in production.** Live production verification of other email flows (delivery-agent login/email-verification OTP, customer delivery OTP, and shop application notifications) is not yet recorded here.

### Delivery Agent Mobile App — In Development

An Expo React Native mobile application exists under `mobile/delivery-agent/` with OTP onboarding/authentication screens and a home dashboard UI (commits `424929d`, `1261746`), supported by backend endpoints for delivery-agent OTP auth, availability, and task transitions. End-to-end mobile execution workflows and production verification remain in development.

---

## Customer MVP

The current customer flow is:

```text
Home
  ↓
Browse Shops
  ↓
View Shop & Services
  ↓
Select Services
  ↓
Enter Pickup Details
  ↓
Place Order
  ↓
View My Orders
  ↓
View Order Details
  ↓
Track Order
  ↓
Manage Profile
```

### Customer Features

* Customer registration and login
* Browse approved dry-cleaning shops
* Search and filter shops
* Sort shops based on available options
* View shop details
* View services offered by a shop
* Select services and garment quantities
* Enter pickup address and details
* Create an order
* View customer orders
* Search and filter orders
* View complete order details
* Track order progress
* View order status history
* View historical order item information
* View and update customer profile
* Customer login redirects to `/customer` (committed in `c109154`)
* Simplified customer navbar (`Shops` retained; `Services` removed from navbar while preserving service browsing inside shop pages)
* `How It Works` navigation works from both Customer Home and other customer pages (`/customer#how-it-works`)
* Customer navbar profile dropdown displays actual customer name and email via `GET /api/profile/` with immediate sync after profile updates
* Profile dropdown disabled on `/customer/profile` (icon remains visible), closes on outside click, `Escape`, navbar item clicks, and route changes
* Mobile customer navigation drawer closes automatically after selecting an item
* Global scroll restoration on route changes (`PUSH`/`REPLACE`) with hash navigation and native browser Back/Forward (`POP`) preservation
* Responsive mobile-first interface

---

## Order Workflow

The current order lifecycle is:

```text
Placed
  ↓
Accepted
  ↓
Pickup Scheduled
  ↓
Picked Up
  ↓
Processing
  ↓
Ready
  ↓
Delivered
```

An order can also be cancelled where permitted by the current backend workflow.

The system maintains order status history so customers can see the progress of their orders.

Order items preserve information such as:

* Garment
* Service
* Quantity
* Unit price
* Line total

This allows historical orders to remain consistent even if a shop later changes its current service information or pricing.

---

## Shop Admin MVP

The Shop Admin module provides shop owners and operators with an authenticated dashboard and operational workspace.

The Shop Admin flow is:

```text
Shop Admin Login
  ↓
Dashboard (Live KPI Metrics & Operational Switch)
  ↓
Orders Management (Search, Filter, Order Detail Inspection)
  ↓
Order Workflow (Accept / Reject with Reason)
  ↓
Processing & Ready Transitions (Automated Delivery Task Creation)
  ↓
Delivery Fleet Management (Register Drivers & Shift Hours)
  ↓
Delivery Task Dispatch (Assign, Schedule, Unassign Drivers)
  ↓
Shop Profile & Service Catalog (Pricing, Turnaround Times, Proposals)
```

### Shop Admin Features

* **Authentication & Role Protection:** Dedicated `/shop-admin/*` routes protected by JWT authentication and the `shop_admin` role guard, supported by desktop sidebar navigation and mobile drawer navigation.
* **Dashboard & KPI Analytics:** Real-time visibility into key operational metrics:
  * Orders Awaiting Action (`placed`)
  * In Cleaning / Processing (`picked_up` + `processing`)
  * Ready for Delivery (`ready`)
  * Active Shop Offerings count
  * Quick-access recent orders feed
* **Operational Status Control:** Instant toggle to open or close the shop. Opening requires prior platform approval and at least one active service. Automatic closure invariants close the shop if approval is revoked or if all active services are deactivated.
* **Shop Profile & Operating Hours:** Complete control over shop description, contact details, address, Kerala district selection, opening and closing time validation (`opening_time < closing_time`), and multipart shop-front image upload (format and 5MB size limits enforced).
* **Admin Account Settings:** Self-scoped account management for first name, last name, email (with uniqueness verification), and phone number.
* **Service Catalog Management:** Add, edit, and configure shop offerings mapped to active platform services and garment types. Custom pricing (greater than zero) and turnaround estimates (minimum 1 day) are validated. Permanent deletion is blocked (`HTTP 405 Method Not Allowed`); deactivation is enforced instead.
* **Service Proposals (Requests):** Submit new service proposals to platform administrators with names, descriptions, and reference image uploads, with tracking across `pending`, `under_review`, `approved`, and `rejected` states.
* **Order Management & Multi-Filter Search:** Server-paginated order list with 400ms debounced search (matching order number, customer name, email, and phone), status filters, payment status filters, and empty state handling.
* **Order Detail & Garment Inspection:** Detailed order breakdown including customer contact details, pickup address, customer notes, snapshot garment information (preserving prices and garment images), and sequential status audit history.
* **Order Acceptance & Rejection Workflow:**
  * Accept orders directly from `placed` status; atomically creates an unassigned `pickup` task.
  * Reject orders with a mandatory non-empty justification (max 500 characters); automatically cancels pending payments while safely preserving successful payments.
* **Order Processing & Ready Lifecycle:**
  * Strict prerequisite verification: an order cannot enter `processing` until garments have physically been `picked_up` by a delivery agent.
  * Transition from `processing` to `ready` atomically generates an unassigned `delivery` task.
* **Delivery Agent Fleet Management:** Register shop-assigned delivery drivers with unique sequential IDs (`VC-AGT-XXXXX`), normalized phone numbers, and unusable passwords (authentication is passwordless via OTP). Manage driver shift hours and active/inactive status.
* **Delivery Task Dispatch & Scheduling:** Inspect pickup and delivery tasks, assign or reassign available active drivers, schedule pickup/delivery times, and unassign tasks. Concurrency conflicts are protected via database row locking (`select_for_update`), returning `HTTP 409 Conflict` on contention.

---

## Technology Stack

### Backend

* Python
* Django (`6.0.5`)
* Django REST Framework
* Django REST Framework Simple JWT
* PostgreSQL
* WhiteNoise & Gunicorn
* `django-anymail` (`15.3`, Resend HTTPS API)
* Cloudinary (`cloudinary`, `django-cloudinary-storage`)

### Frontend

* React
* TypeScript
* Vite
* React Router
* TanStack Query
* Zustand
* Axios
* Tailwind CSS
* Lucide React

### Mobile (Delivery Agent — In Development)

* Expo / React Native
* Expo Router
* TypeScript

### Deployment & Cloud Services

* **Frontend Hosting:** Vercel
* **Backend Hosting:** Render
* **Database:** Neon (PostgreSQL)
* **Media Storage:** Cloudinary
* **Transactional Email:** Resend (HTTPS API)

---

## Project Structure

```text
drycleaning-platform/
│
├── backend/
│   ├── accounts/
│   ├── config/
│   ├── logistics/
│   ├── orders/
│   ├── shops/
│   ├── users/
│   ├── manage.py
│   └── requirements.txt
│
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── components/
│   │   ├── hooks/
│   │   ├── layouts/
│   │   ├── lib/
│   │   ├── pages/
│   │   ├── routes/
│   │   ├── services/
│   │   ├── stores/
│   │   ├── types/
│   │   └── main.tsx
│   ├── package.json
│   └── vite.config.ts
│
├── mobile/
│   └── delivery-agent/
│       ├── src/
│       │   ├── app/
│       │   ├── components/
│       │   ├── context/
│       │   ├── services/
│       │   └── types/
│       └── package.json
│
├── PROJECT_PROGRESS.md
└── README.md
```

---

## Backend Architecture

The backend is built with Django and Django REST Framework.

The main backend domains currently include:

### Users

Handles the custom user model and application roles.

Current roles include:

* Customer
* Shop Admin
* Delivery Agent
* Platform Admin

### Accounts

Handles customer registration, customer profile functionality, Platform Admin self-profile functionality, and authentication/password flows.

### Shops

Handles:

* Shop information
* Shop services
* Garment/service information
* Approved shop discovery
* Shop filtering and search

### Orders

Handles:

* Order creation
* Order items
* Customer order listing
* Order details
* Order status
* Order status history
* Customer order tracking
* Platform Admin order monitoring and server-side analytics

### Logistics

Contains the domain models, Shop Admin management APIs, and Delivery Agent backend APIs for delivery personnel and tasks.

Shop Admin delivery agent registration, fleet management, and delivery task assignment/dispatch APIs are implemented with strict shop-level tenant isolation. Delivery Agent backend endpoints for availability (`GET`/`PATCH /api/delivery-agent/availability/`) and task lifecycle (`start`, `request-otp`, `complete`, `fail`) also exist. The separate Expo React Native Delivery Agent mobile application and full on-the-ground driver workflows remain under development.

### Shop Admin

The Shop Admin workspace includes:

* Shop profile and operational status management
* Shop service catalog configuration and custom pricing
* Service request proposals and status tracking
* Shop-scoped order management and status transitions
* Atomic pickup and delivery task provisioning
* Delivery agent fleet registration and shift management
* Delivery task assignment, scheduling, and dispatch

### Platform Admin

The Platform Admin workspace includes:

* Dashboard monitoring
* Shop application review and approval workflows
* Approved shop monitoring and operational-status updates
* Platform service management
* Service request review workflows
* Read-only order monitoring and analytics
* Read-only user monitoring
* Authenticated Platform Admin profile management

---

## API

The backend API is available under:

```text
/api/
```

### Authentication

| Method | Endpoint                                         | Description                                                        |
| ------ | ------------------------------------------------ | ------------------------------------------------------------------ |
| POST   | `/api/token/`                                    | Obtain access and refresh tokens                                   |
| POST   | `/api/token/refresh/`                            | Refresh an access token                                            |
| POST   | `/api/register/`                                 | Register a customer                                                |
| POST   | `/api/auth/forgot-password/`                     | Request password reset OTP email (tested in production via Resend) |
| POST   | `/api/auth/verify-otp/`                          | Verify password reset OTP (tested in production)                   |
| POST   | `/api/auth/reset-password/`                      | Reset password with verified token (tested in production)          |
| POST   | `/api/auth/change-password/`                     | Change password for an authenticated user                          |
| POST   | `/api/auth/delivery-agent/request-otp/`          | Request delivery-agent login OTP email                             |
| POST   | `/api/auth/delivery-agent/verify-otp/`           | Verify delivery-agent login OTP and issue JWT pair                 |
| POST   | `/api/auth/delivery-agent/verify-email/request/` | Request delivery-agent email verification OTP                      |
| POST   | `/api/auth/delivery-agent/verify-email/confirm/` | Confirm delivery-agent email verification OTP                      |

### Customer Profile

| Method | Endpoint        | Description                             |
| ------ | --------------- | --------------------------------------- |
| GET    | `/api/profile/` | Retrieve authenticated customer profile |
| PATCH  | `/api/profile/` | Update authenticated customer profile   |

### Shops

| Method | Endpoint                     | Description                           |
| ------ | ---------------------------- | ------------------------------------- |
| GET    | `/api/shops/`                | List approved shops                   |
| GET    | `/api/shops/{id}/`           | Retrieve shop details                 |
| GET    | `/api/shops/{id}/services/`  | Retrieve services available at a shop |
| GET    | `/api/shops/filter-options/` | Retrieve shop filter options          |

### Orders

| Method | Endpoint                     | Description                          |
| ------ | ---------------------------- | ------------------------------------ |
| POST   | `/api/orders/`               | Create a customer order              |
| GET    | `/api/orders/`               | List authenticated customer's orders |
| GET    | `/api/orders/{id}/`          | Retrieve order details               |
| GET    | `/api/orders/{id}/tracking/` | Retrieve order tracking information  |

Customer order APIs are scoped to the authenticated customer.

### Platform Admin

Platform Admin endpoints require an authenticated user with the `platform_admin` role. Platform Admin Orders and Users APIs are read-only. Other write operations below are limited to the documented workflow actions.

| Method | Endpoint | Description |
| ------ | -------- | ----------- |
| GET | `/api/platform/dashboard/` | Retrieve Platform Admin dashboard metrics and trends |
| GET | `/api/platform/shop-applications/` | List non-draft shop applications |
| GET | `/api/platform/shop-applications/{public_id}/` | Retrieve a shop application |
| POST | `/api/platform/shop-applications/{public_id}/under-review/` | Move an application into review |
| POST | `/api/platform/shop-applications/{public_id}/approve/` | Approve and provision a shop application |
| POST | `/api/platform/shop-applications/{public_id}/reject/` | Reject an application with a reason |
| GET | `/api/platform/shops/` | List approved shops |
| GET | `/api/platform/shops/{id}/` | Retrieve approved shop details |
| POST | `/api/platform/shops/{id}/operational-status/` | Update whether a shop is open |
| GET | `/api/platform/services/` | List platform services |
| POST | `/api/platform/services/` | Create a platform service |
| GET | `/api/platform/services/{id}/` | Retrieve a platform service |
| PUT/PATCH | `/api/platform/services/{id}/` | Update a platform service; deletion is not supported |
| GET | `/api/platform/service-requests/` | List service requests |
| GET | `/api/platform/service-requests/{id}/` | Retrieve a service request |
| POST | `/api/platform/service-requests/{id}/under-review/` | Move a service request into review |
| POST | `/api/platform/service-requests/{id}/approve/` | Approve a service request |
| POST | `/api/platform/service-requests/{id}/reject/` | Reject a service request with a reason |
| GET | `/api/platform/orders/` | List all orders across shops |
| GET | `/api/platform/orders/{id}/` | Retrieve order details |
| GET | `/api/platform/orders/analytics/` | Retrieve server-side order summary analytics |
| GET | `/api/platform/users/` | List eligible customer, Shop Admin, and Delivery Agent accounts |
| GET | `/api/platform/users/{id}/` | Retrieve an eligible user |
| GET | `/api/platform/profile/` | Retrieve the authenticated Platform Admin profile |
| PATCH | `/api/platform/profile/` | Update the authenticated Platform Admin profile |

The Platform Admin order analytics contract defines `total_orders` to include cancelled orders and `gross_order_value` to exclude cancelled orders. No commission, platform-profit, or platform-earnings calculation is exposed. The profile endpoint is self-scoped to `request.user`; it does not accept a user ID and only updates the permitted personal profile fields.

The Platform Admin dashboard accepts an optional `days` query parameter for a 1–365 day trend range. Order filters include date presets, custom creation-date ranges, order status, payment status, and shop. User filters include search, role, and account status. Paginated list endpoints use the global page size of 10. Profile updates are limited to `first_name`, `last_name`, `email`, and `phone_number`; `username`, role, account status, permissions, and password are protected.

### Shop Admin

Shop Admin endpoints require an authenticated user with the `shop_admin` role. All queries, listings, and mutations are strictly tenant-isolated to the authenticated Shop Admin's approved shop (`request.user.shop`). Cross-shop requests return `404 Not Found` or `403 Forbidden`.

| Method | Endpoint | Description |
| ------ | -------- | ----------- |
| GET | `/api/shop-admin/profile/` | Retrieve authenticated Shop Admin account profile and linked shop status |
| PATCH | `/api/shop-admin/profile/` | Update authenticated Shop Admin account details (`first_name`, `last_name`, `email`, `phone_number`) |
| GET | `/api/shop-admin/shop/` | Retrieve authenticated shop profile details, active services count, and operational state |
| PATCH | `/api/shop-admin/shop/` | Update shop details, address, operating hours, and shop image (multipart `FormData`) |
| POST | `/api/shop-admin/shop/operational-status/` | Toggle shop open/closed; requires shop approval and at least one active service |
| GET | `/api/shop-admin/garment-types/` | List active platform garment types available for service mapping |
| GET | `/api/shop-admin/services/` | List active platform services available for shop catalog mapping |
| GET | `/api/shop-admin/shop-services/` | List configured shop services for the authenticated shop |
| POST | `/api/shop-admin/shop-services/` | Configure a new service offering (validates positive price, turnaround days, active status, uniqueness) |
| PATCH | `/api/shop-admin/shop-services/{id}/` | Update price, estimated days, or active status; deactivating last service auto-closes shop |
| DELETE | `/api/shop-admin/shop-services/{id}/` | Hard delete is forbidden (`HTTP 405 Method Not Allowed`); deactivation is enforced |
| GET | `/api/shop-admin/service-requests/` | List service requests submitted by the authenticated shop |
| POST | `/api/shop-admin/service-requests/` | Submit a new service request proposal with optional reference image attachment |
| GET | `/api/shop-admin/orders/` | List orders for the authenticated shop with search, status, and payment filters |
| GET | `/api/shop-admin/orders/{id}/` | Retrieve full order details, snapshot garments, line totals, customer notes, timeline, and delivery tasks |
| POST | `/api/shop-admin/orders/{id}/accept/` | Accept a `placed` order; atomically generates an unassigned `pickup` task |
| POST | `/api/shop-admin/orders/{id}/reject/` | Reject a `placed` order with required non-empty reason; automatically cancels pending payment |
| POST | `/api/shop-admin/orders/{id}/start-processing/` | Move order from `picked_up` to `processing`; physical pickup by agent is strictly enforced |
| POST | `/api/shop-admin/orders/{id}/ready/` | Move order from `processing` to `ready`; atomically generates an unassigned `delivery` task |
| GET | `/api/shop-admin/delivery-agents/` | List delivery agents registered for the shop with active/online status filters |
| GET | `/api/shop-admin/delivery-agents/{id}/` | Retrieve delivery agent details and shift hours |
| POST | `/api/shop-admin/delivery-agents/` | Register a new delivery agent (allocates sequential `VC-AGT-XXXXX` ID, normalized phone, unusable password) |
| PATCH | `/api/shop-admin/delivery-agents/{id}/` | Update delivery agent shift hours, active status, name, or phone |
| GET | `/api/shop-admin/delivery-tasks/` | List pickup and delivery tasks for the authenticated shop with multi-status filters |
| GET | `/api/shop-admin/delivery-tasks/{id}/` | Retrieve detailed delivery task information |
| POST | `/api/shop-admin/delivery-tasks/{id}/assign/` | Assign/reassign an active driver and schedule time; protected with row locks (`HTTP 409 Conflict` on contention) |
| POST | `/api/shop-admin/delivery-tasks/{id}/unassign/` | Unassign driver from task; reverts pickup orders from `pickup_scheduled` to `accepted` |

Order mutations use database transaction locks (`select_for_update`) to eliminate race conditions. The rejection workflow requires a non-blank justification string (maximum 500 characters). Hard deletion of services is blocked at the ViewSet layer; soft-deactivation guarantees historical order and snapshot integrity. Permanent terminal states (`delivered`, `cancelled`, `rejected`) cannot transition to any other status.

---

## Authentication

The application uses Django REST Framework Simple JWT for authentication.

The frontend communicates with the backend through Axios and sends authenticated requests using Bearer access tokens.

The authentication flow includes:

```text
Register
   ↓
Login
   ↓
Access Token
   ↓
Authenticated API Requests
   ↓
Refresh Token when required
```

---

## Database

PostgreSQL is used as the primary database.

The project contains database models for domains including:

* Users
* Shops
* Services
* Shop Services
* Orders
* Order Items
* Order Status History
* Delivery Agents
* Delivery Tasks

---

## Local Development

### Backend Setup

Navigate to the backend directory:

```bash
cd backend
```

Create a virtual environment:

```bash
python -m venv env
```

Activate the environment.

#### Windows

```bash
env\Scripts\activate
```

#### macOS / Linux

```bash
source env/bin/activate
```

Install dependencies:

```bash
pip install -r requirements.txt
```

Configure the PostgreSQL database using your local development configuration.

The backend reads these environment variables from `backend/.env` or the process environment:

| Variable | Purpose |
| -------- | ------- |
| `DJANGO_SECRET_KEY` | Django secret key; the development fallback must not be used in real deployments |
| `DJANGO_DEBUG` | Enables Django debug mode when set to `true` |
| `DJANGO_ALLOWED_HOSTS` | Comma-separated allowed hostnames |
| `DATABASE_URL` | PostgreSQL connection URL (used in production/Neon via `dj-database-url`; takes precedence over `DB_*`) |
| `DB_ENGINE` | Django database engine; defaults to PostgreSQL |
| `DB_NAME` | Database name |
| `DB_USER` | Database user |
| `DB_PASSWORD` | Database password |
| `DB_HOST` | Database host |
| `DB_PORT` | Database port; defaults to `5432` |
| `EMAIL_BACKEND` | Optional override; defaults to console when `DEBUG=True` and `anymail.backends.resend.EmailBackend` when `DEBUG=False` |
| `RESEND_API_KEY` | Resend HTTPS API key used by `django-anymail` |
| `EMAIL_TIMEOUT` | Email API/SMTP request timeout in seconds; defaults to `5` |
| `EMAIL_TEST_MODE` | When `true`, routes outgoing emails to `EMAIL_TEST_RECIPIENT` with redacted server logs; defaults to `False` |
| `EMAIL_TEST_RECIPIENT` | Verified test recipient email required when `EMAIL_TEST_MODE=True` |
| `EMAIL_HOST` | SMTP host (legacy/local override only) |
| `EMAIL_PORT` | SMTP port (legacy/local override only) |
| `EMAIL_HOST_USER` | SMTP username (legacy/local override only) |
| `EMAIL_HOST_PASSWORD` | SMTP password (legacy/local override only) |
| `EMAIL_USE_TLS` | Enables SMTP TLS when set to `true` (legacy/local override only) |
| `EMAIL_USE_SSL` | Enables SMTP SSL when set to `true` (legacy/local override only) |
| `DEFAULT_FROM_EMAIL` | Default sender address |
| `CORS_ALLOWED_ORIGINS` | Comma-separated frontend origins allowed by CORS |
| `CSRF_TRUSTED_ORIGINS` | Comma-separated trusted origins for CSRF |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary cloud name; enables Cloudinary media storage when set |
| `CLOUDINARY_API_KEY` | Cloudinary API key |
| `CLOUDINARY_API_SECRET` | Cloudinary API secret |

The configured Django timezone is `UTC`, and the global Django REST Framework page size is 10.

Apply migrations:

```bash
python manage.py migrate
```

Start the Django development server:

```bash
python manage.py runserver
```

The backend will normally run at:

```text
http://127.0.0.1:8000/
```

---

### Frontend Setup

Open a second terminal and navigate to the frontend:

```bash
cd frontend
```

Install dependencies:

```bash
npm install
```

Configure the frontend API URL in `.env`:

```env
VITE_API_URL=http://127.0.0.1:8000/api
```

Start the Vite development server:

```bash
npm run dev
```

The frontend will normally be available at the local Vite development URL shown in the terminal.

### Available Frontend Commands

```bash
npm run dev
npm run build
npm run lint
npm run preview
```

### Testing & Verification Results

#### Backend Automated Tests & Production Email Verification

From the `backend` directory:

```bash
python manage.py test
```

Recorded verification results:

* **Shop Admin audit (previously run):** **110 relevant tests passed** across `shops` (46 tests), `orders` Shop Admin workflow (15 tests), and `logistics` delivery agent & task management (49 tests) with zero failures.
* **Resend email integration (`fbccb57`):** Automated mocked/local tests cover Resend HTTPS API calls, temporary test-mode routing, fail-closed checks, log redaction, and customer delivery OTP failure rollback (`backend/accounts/test_email_resend.py` and `backend/logistics/tests.py`). In earlier runs before commit `fbccb57`, **264 tests passed** across `accounts`, `logistics.tests.DeliveryAgentOTPAndFailureWorkflowTests`, and `shops.test_platform_admin`.
* **Production email verification:** On the deployed environment, **Forgot Password OTP, OTP verification, password reset, and subsequent login** were successfully tested end-to-end via Resend. Other email flows have not yet been recorded as verified in production.
* **Database isolation & security invariants:** Multi-tenant scoping, cross-shop mutation blocks, unapproved shop barriers, order state machine rules, unusable passwords for delivery agents, and task assignment locks are enforced and covered by backend tests.

#### Frontend Verification & Build

From the `frontend` directory:

```bash
npm run build
npm run lint
```

Recorded verification results:

* **Customer UI fixes (`c109154`):** Implemented, manually verified, and committed on `fix/frontend-bugs`. TypeScript/Vite production build (`tsc -b && vite build`) and targeted ESLint checks on the modified files passed with zero errors.
* **Shop Admin manual verification (previously run):** Shop Admin frontend workflows were manually verified earlier; additional **Shop Admin frontend bug fixing** is the next planned phase.
* **Production build (last verified at `c109154`):** Passed cleanly (`tsc -b && vite build`) with zero TypeScript errors (non-blocking Vite chunk-size warning above 500 kB remains).
* **Full-repo ESLint:** Previously recorded zero errors and 3 non-blocking warnings in `frontend/src/pages/customer/PickupDetails.tsx` (not re-run across the entire repo during the latest documentation update).
* **Future quality improvement:** The frontend application currently lacks an automated component or end-to-end (E2E) testing framework (such as Vitest, Jest, Cypress, or Playwright). Adding automated frontend test suites is planned as a future improvement.

---

## Development Workflow

Development follows a feature-branch and Pull Request workflow.

```text
main
  ↓
Create feature branch
  ↓
Develop feature
  ↓
Commit changes
  ↓
Push feature branch
  ↓
Create Pull Request
  ↓
Review and verify
  ↓
Merge into main
  ↓
Delete feature branch
```

The repository uses `main` as the primary branch.

Completed feature branches are removed after their changes have been merged.

---

## Current Progress

### Completed (Implemented & Verified)

* Customer authentication, registration, and login redirect to `/customer` (`c109154`)
* Customer home page, shop discovery, search/filtering, shop details, and service selection
* Pickup details, customer order creation, order list, order details, order tracking, and profile management
* Customer UI & navigation fixes (`c109154` on `fix/frontend-bugs`): navbar simplified (`Services` removed from navbar; `Shops` retained), `How It Works` cross-page anchor navigation, real customer name/email in dropdown with instant sync on profile update, dropdown close/route-guard behaviour (outside click, `Escape`, disabled on `/customer/profile`), mobile drawer auto-close, and global scroll restoration (`ScrollToTop.tsx`)
* Platform Admin MVP (dashboard, shop applications, shops, services, service requests, orders/analytics, users, profile)
* Shop Admin MVP implementation (authentication, dashboard KPIs, shop profile & hours, operational status toggle, service catalog, service requests, orders & lifecycle transitions, delivery agent fleet management, task assignment & dispatch with row locking)
* Backend deployment preparation (`d11f189`, `0251b61`, `e3c0ac5`), Cloudinary media storage configuration (`9a45057`), and Resend HTTPS email delivery integration (`fbccb57`)

### Deployed & Tested in Production

* Backend deployed on Render with PostgreSQL (Neon) and Cloudinary configuration; frontend deployed on Vercel
* Resend email integration deployed on Render
* Forgot Password OTP, OTP verification, password reset, and subsequent login successfully tested in production

### In Progress / Pending

* **Next phase:** Shop Admin frontend bug fixing
* Delivery Agent Expo React Native mobile application (onboarding/OTP screens and home dashboard UI implemented in `mobile/delivery-agent/`; full mobile execution workflows and production verification pending)
* Production verification of remaining email flows (delivery-agent login/email verification OTP, customer delivery OTP, shop application notifications)
* Automated frontend component and end-to-end (E2E) test suite
* Broader end-to-end testing, deployment confirmation of `c109154`, and production hardening

---

## Screenshots

Customer-facing UI screenshots will be added to the repository as the project presentation is finalized.

---

## Project Goals

The goal of VeeCleen is to provide a centralized marketplace where customers can discover local dry-cleaning businesses and manage their cleaning orders through a single platform.

The project is also being developed as a practical full-stack application with a focus on:

* REST API design
* Role-based application architecture
* Database relationships
* Authentication and authorization
* Order lifecycle management
* Responsive frontend development
* Clean separation between frontend and backend
* Maintainable Git-based development workflow

---

## License

This project is currently maintained as a personal development and portfolio project.

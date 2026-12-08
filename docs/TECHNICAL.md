# ROS Technical Documentation

**Status:** In development · **Last reviewed:** December 2026

This document describes how the Retail Operations System works today. Planned work is listed separately in [Known gaps and roadmap](#8-known-gaps-and-roadmap) so it is clear what exists and what doesn't.

## 1. Architecture

ROS is a three-tier web application.

```
React SPA (Vite)  --HTTP/JSON + Bearer JWT-->  Express REST API  --SQL (pg Pool)-->  PostgreSQL
```

- **Presentation:** React and TypeScript single-page app. Stores the session (token and user) in `sessionStorage`, so it clears when the tab closes.
- **Application:** Express 5 API on port 3000. Handles authentication, authorization, validation and business rules.
- **Data:** PostgreSQL, accessed through a shared `pg` connection pool. Multi-step writes use a dedicated client and explicit transactions.

### Repository layout

```
backend/
  src/
    index.ts              routes and business logic
    db.ts                 connection pool (config from .env)
    permissions.ts        role -> permission map
    authorization.ts      hasPermission(role, permission)
    middleware/
      authenticate.ts     verifies JWT, attaches req.user
      authorize.ts        checks a named permission
frontend/
  src/
    App.tsx               login, dashboard, inventory and user tables
    TransferManagement.tsx  transfer request form, history, approve/reject
docs/
```

## 2. Data model

Seven tables, related by foreign keys.

| Table | Key columns | Notes |
|---|---|---|
| `stores` | id, name | Store locations |
| `suppliers` | id, name | |
| `products` | id, name, sku, category, price, supplier_id | Each product has one supplier |
| `users` | id, name, email, password_hash, role, store_id | `store_id` is nullable (admins and analysts may have none) |
| `inventory` | store_id, product_id, quantity, updated_at | Unique on (store_id, product_id) |
| `transfers` | id, source_store_id, destination_store_id, requested_by, approved_by, status, created_at, updated_at | status: `pending`, `approved`, `rejected` |
| `transfer_items` | transfer_id, product_id, quantity | One row per product in a transfer |

> The schema is currently not version-controlled. The table above is derived from the queries in `backend/src/index.ts`. Adding `db/schema.sql` is the top roadmap item.

## 3. Authentication

1. The client sends `POST /api/login` with email and password.
2. The API looks up the user and compares the password with the stored bcrypt hash. Unknown email and wrong password return the same `401` message, so the API doesn't reveal which accounts exist.
3. On success it signs a JWT (HS256, 1 hour expiry) containing `id`, `role` and `store_id`.
4. The client stores the token and sends it as `Authorization: Bearer <token>`.
5. `authenticate` middleware verifies the signature, pins the algorithm to HS256, checks the payload shape and attaches `req.user`. Missing, invalid or expired tokens get `401`.

## 4. Authorization (RBAC)

Permissions live in one map (`permissions.ts`). Routes declare the permission they need with `authorize("<permission>")`, which returns `403` if the role lacks it.

| Permission | Admin | Store Manager | Employee | Analyst | Used by a route today |
|---|:-:|:-:|:-:|:-:|---|
| view_inventory | ✓ | ✓ | ✓ | ✓ | Yes |
| create_transfers | ✓ | ✓ | | | Yes |
| approve_transfers | ✓ | ✓ | | | Yes |
| manage_users | ✓ | | | | Yes |
| adjust_inventory | ✓ | ✓ | ✓ | | Not yet |
| view_reports | ✓ | ✓ | | ✓ | Not yet |
| add / edit / delete_products | ✓ | | | | Not yet |

On top of role permissions, some routes apply **store-level rules** that need the user's store:

- A Store Manager can only request stock *into* their own store.
- Only the *source* store's manager (or an Admin) can approve or reject a transfer.
- `GET /api/transfers` returns all transfers to Admins and Analysts, and only transfers involving the user's store to everyone else.

For transfer writes, the API re-reads the user's current role and store from the database instead of trusting the token, so a role change takes effect without waiting for the token to expire.

The frontend hides buttons a user can't use, but that is only for usability. The backend is the source of truth.

## 5. Inventory transfer workflow

**Create** (`POST /api/transfers`)

1. Validate the body: integer store IDs, source ≠ destination, at least one item, positive integer quantities, no duplicate products.
2. In one transaction, insert the `transfers` row (status `pending`) and its `transfer_items`.

**Approve** (`PATCH /api/transfers/:id/approve`), all inside one transaction:

1. Lock the transfer row with `SELECT ... FOR UPDATE`. If it isn't `pending`, return `409`. This is what prevents two approvers from both succeeding.
2. Check the approver is an Admin or the source store's manager.
3. Lock the source store's inventory rows for the products involved (`FOR UPDATE`).
4. If any product has insufficient stock, roll back and return `409`. The transfer stays pending.
5. Deduct from the source, and add to the destination with an upsert (`INSERT ... ON CONFLICT DO UPDATE`) so a store that never stocked the product gets a new row.
6. Mark the transfer `approved`, record `approved_by`, commit.

Any error rolls back the whole transaction, so stock is never moved partially.

**Reject** (`PATCH /api/transfers/:id/reject`) follows the same locking and permission checks, then sets status `rejected` without touching inventory.

## 6. API reference

All responses are JSON. Errors use `{ "status": "error", "message": "..." }`.

| Method | Endpoint | Auth | Permission | Purpose |
|---|---|---|---|---|
| GET | /api/health | No | | Service health check |
| GET | /api/db-test | No | | Database connectivity check |
| POST | /api/login | No | | Returns JWT and user profile |
| GET | /api/products | **No** | | Products with supplier name |
| GET | /api/stores | Yes | view_inventory | Store id and name list |
| GET | /api/inventory | Yes | view_inventory | Inventory across all stores |
| GET | /api/users | Yes | manage_users | User directory with store names |
| GET | /api/transfers | Yes | view_inventory | Transfer history, one row per product, store-scoped |
| POST | /api/transfers | Yes | create_transfers | Create a pending transfer |
| PATCH | /api/transfers/:id/approve | Yes | approve_transfers | Approve and move stock |
| PATCH | /api/transfers/:id/reject | Yes | approve_transfers | Reject without moving stock |

**Create transfer body**

```json
{
  "source_store_id": 2,
  "destination_store_id": 1,
  "items": [{ "product_id": 5, "quantity": 3 }]
}
```

**Status codes used:** `200`, `201` created, `400` invalid input, `401` not signed in or bad token, `403` not allowed, `404` transfer not found, `409` already processed or insufficient stock, `500` server error.

## 7. Configuration

Backend settings come from `backend/.env` (see `.env.example`). `.env` is git-ignored.

| Variable | Purpose |
|---|---|
| DB_USER, DB_PASSWORD, DB_HOST, DB_PORT, DB_NAME | PostgreSQL connection |
| JWT_SECRET | Signing key for tokens. Use a long random value. |

The API port (3000) and the frontend's API URL (`http://localhost:3000/api`) are currently hard-coded.

## 8. Known gaps and roadmap

Being upfront about these, since they're what I'd fix before calling it production-ready.

**Security and correctness**
- `GET /api/products` has no authentication.
- `GET /api/inventory` returns every store's stock to every role. It should be scoped by store for managers and employees.
- CORS allows any origin. It should be limited to the frontend's URL.
- No rate limiting on `/api/login`, and no input validation on the login body.
- Three transitive dependency advisories (`body-parser`, `proxy-addr`, `qs`) noted in November 2026 need resolving.
- Token in `sessionStorage` is readable by scripts on the page. An httpOnly cookie would be safer.

**Engineering**
- Schema and seed data aren't in the repo, so the project can't be set up from scratch.
- No automated tests. Verification so far is manual (see `docs/mission-6b.md`).
- All routes are in one file. Splitting into routes, services and data access would help as features grow.
- Port and API URL should come from environment variables.

**Features**
- Inventory adjustments, product and supplier management, employee management
- Low-stock alerts, sales tracking, analytics dashboard
- Audit log of who changed what
- Docker, CI/CD and cloud deployment

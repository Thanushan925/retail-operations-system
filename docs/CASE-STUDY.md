# Case Study: Retail Operations System

**Role:** Solo developer (design, backend, frontend, database)
**Stack:** React, TypeScript, Node.js, Express, PostgreSQL, JWT
**Code:** [github.com/Thanushan925/retail-operations-system](https://github.com/Thanushan925/retail-operations-system)

## The problem

Retailers with several locations often have the right stock in the wrong store. Rebalancing it tends to run on phone calls and spreadsheets, which means nobody has an accurate picture of inventory, anyone can change anything, and stock counts drift as transfers get double-counted or forgotten.

I wanted to build the internal tool that fixes this, and to build it to the standard real business software needs, not just a CRUD demo.

## What I built

A web app where staff sign in and see inventory across all stores, and where stock moves between stores through a controlled workflow:

1. A manager requests stock into their store from another location.
2. The source store's manager (or an admin) approves or rejects it.
3. On approval, the stock is deducted from one store and added to the other in a single step.

Access is controlled by four roles (Admin, Store Manager, Employee, Analyst), each with a defined set of permissions.

<!-- TODO: screenshot of the transfer screen -->

## Key engineering decisions

### 1. Make stock movement all-or-nothing

**Challenge:** Approving a transfer touches several rows: the transfer, the source inventory and the destination inventory. If the server failed halfway, stock could vanish from one store without arriving at the other.

**Decision:** Run the whole approval inside one PostgreSQL transaction. Any failure rolls everything back.

### 2. Stop double approvals and overselling under concurrency

**Challenge:** Two managers clicking Approve at the same moment could both see the transfer as pending and move the stock twice. Two transfers could also both pass a stock check and drive inventory negative.

**Decision:** Lock the transfer row and the affected inventory rows with `SELECT ... FOR UPDATE` before checking anything. The second request waits, then sees the transfer is no longer pending and gets a `409 Conflict`.

### 3. Enforce permissions on the server, in one place

**Challenge:** Hiding buttons in the UI doesn't stop anyone from calling the API directly.

**Decision:** A single role-to-permission map, checked by reusable middleware on every protected route. Rules that depend on the user's store, like "only the source store's manager can approve", are checked against the database at the time of the action, so a revoked role takes effect immediately rather than when the token expires.

### 4. Don't leak information at login

Unknown emails and wrong passwords return the same error, and passwords are stored only as bcrypt hashes.

## Results so far

- Working end-to-end transfer workflow: request, approve or reject, with inventory updating live in the dashboard.
- Manually verified scenarios including cross-store permissions, approval, rejection, and an insufficient-stock approval that correctly failed and left the transfer pending.
- Clean TypeScript builds on both frontend and backend, and a passing frontend lint.

## What I'd do next

Being honest about where it stands: the next priorities are putting the database schema in the repo, adding automated tests and CI, scoping inventory visibility by store, and closing a few security gaps (an unauthenticated products endpoint, open CORS, no login rate limiting). After that come analytics, low-stock alerts and cloud deployment.

## What I learned

<!-- TODO: write this in your own words. Recruiters read this section closely, and it should sound like you. Prompts:
- What surprised you about concurrency or transactions once you actually hit the problem?
- What did you get wrong at first and how did you notice?
- What would you design differently if you started over?
-->

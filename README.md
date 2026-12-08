# Retail Operations System (ROS)

A full-stack retail management platform for running inventory across multiple store locations from one place. Staff sign in, see stock levels across stores, and move inventory between locations through a request and approval workflow that keeps stock counts consistent even when two people act at the same time.

> **Status:** In active development. Authentication, role-based access, inventory lookup and the full inter-store transfer workflow (backend and UI) are working. See [Roadmap](#roadmap).

<!-- TODO: add a screenshot or short GIF of the dashboard and transfer screen here -->

## Why I built it

Multi-location retailers constantly deal with stock in the wrong place: one store sells out while another has a surplus. Moving it usually means phone calls, spreadsheets and counts that drift out of sync. ROS is my take on the internal tool that solves this, built the way real enterprise software has to be built: every action checked against the user's role, and every stock movement done as an all-or-nothing database transaction.

## Features

- **Secure sign-in** with bcrypt-hashed passwords and short-lived (1 hour) JWTs
- **Role-based access control** with four roles and a central permission map, enforced on the server
- **Multi-store inventory view** joining stores, products, suppliers and quantities
- **Inter-store transfer requests** that can include multiple products
- **Approval and rejection workflow** limited to the source store's manager or an admin
- **Automatic, atomic stock movement** on approval, using transactions and row-level locks to block double approvals and overselling
- **Store-scoped transfer history** so managers and employees only see transfers involving their store
- **Admin user directory** showing each employee's role and store

## Roles

| Role | Can do today |
|---|---|
| Admin | Everything: view all inventory and transfers, request and approve transfers for any store, view the user directory |
| Store Manager | View inventory, request stock *into* their store, approve or reject requests *from* their store |
| Employee | View inventory and their store's transfers |
| Analyst | View inventory and all transfers (read-only) |

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 19, TypeScript, Vite |
| Backend | Node.js, Express 5, TypeScript |
| Database | PostgreSQL (via `pg` with connection pooling) |
| Auth | JSON Web Tokens, bcrypt |

## Getting started

### Prerequisites

- Node.js (LTS)
- PostgreSQL running locally

### 1. Clone

```bash
git clone https://github.com/Thanushan925/retail-operations-system.git
cd retail-operations-system
```

### 2. Database

Create a database named `retail_operations`.

<!-- TODO: the schema and sample data are not in the repo yet. Add db/schema.sql and db/seed.sql, then replace this note with:
psql -d retail_operations -f db/schema.sql
psql -d retail_operations -f db/seed.sql -->

### 3. Backend

```bash
cd backend
cp .env.example .env   # then fill in DB_PASSWORD and a long random JWT_SECRET
npm install
npm run dev            # http://localhost:3000
```

### 4. Frontend

```bash
cd frontend
npm install
npm run dev            # http://localhost:5173
```

## Documentation

- [Technical documentation](docs/TECHNICAL.md): architecture, data model, API, security
- [Case study](docs/CASE-STUDY.md): the problem, key decisions and what I learned

## Roadmap

- Database schema and seed scripts in the repo
- Automated tests (API and end-to-end) and CI with GitHub Actions
- Store-scoped inventory and inventory adjustments
- Product, supplier and employee management screens
- Low-stock alerts and sales and analytics dashboards
- Audit logging
- Docker and cloud deployment

## License

MIT. See [LICENSE](LICENSE).

**Built by Thanushan Satheeskumar.** <!-- TODO: add LinkedIn / portfolio link -->

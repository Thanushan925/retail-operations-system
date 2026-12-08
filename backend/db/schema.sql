-- =============================================================
-- Retail Operations System: database schema
-- Run order: schema.sql, then seed.sql
-- Safe to re-run: drops and recreates every table.
-- =============================================================

DROP TABLE IF EXISTS transfer_items, transfers, inventory, users, products, suppliers, stores CASCADE;

-- Physical store locations.
CREATE TABLE stores (
    id          SERIAL PRIMARY KEY,
    name        VARCHAR(100) NOT NULL UNIQUE,
    city        VARCHAR(100),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Companies that supply products.
CREATE TABLE suppliers (
    id             SERIAL PRIMARY KEY,
    name           VARCHAR(100) NOT NULL UNIQUE,
    contact_email  VARCHAR(255),
    phone          VARCHAR(30),
    created_at     TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- The product catalogue (shared by every store).
CREATE TABLE products (
    id           SERIAL PRIMARY KEY,
    name         VARCHAR(150) NOT NULL,
    sku          VARCHAR(50)  NOT NULL UNIQUE,          -- no two products share a SKU
    category     VARCHAR(50)  NOT NULL,
    price        NUMERIC(10,2) NOT NULL CHECK (price >= 0), -- NUMERIC, never FLOAT, for money
    supplier_id  INT NOT NULL REFERENCES suppliers(id) ON DELETE RESTRICT,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Employees who can log in. Role names must match backend/src/permissions.ts.
CREATE TABLE users (
    id             SERIAL PRIMARY KEY,
    name           VARCHAR(100) NOT NULL,
    email          VARCHAR(255) NOT NULL UNIQUE,
    password_hash  TEXT NOT NULL,                       -- bcrypt hash, never the plain password
    role           VARCHAR(20) NOT NULL
                   CHECK (role IN ('Admin', 'Store Manager', 'Employee', 'Analyst')),
    store_id       INT REFERENCES stores(id) ON DELETE SET NULL, -- NULL for head-office staff
    created_at     TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- How many of each product each store has.
CREATE TABLE inventory (
    id          SERIAL PRIMARY KEY,
    store_id    INT NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
    product_id  INT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    quantity    INT NOT NULL DEFAULT 0 CHECK (quantity >= 0), -- last line of defence against negative stock
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (store_id, product_id)  -- one row per product per store; also required by ON CONFLICT in the approve route
);

-- A request to move stock from one store to another.
CREATE TABLE transfers (
    id                    SERIAL PRIMARY KEY,
    source_store_id       INT NOT NULL REFERENCES stores(id),
    destination_store_id  INT NOT NULL REFERENCES stores(id),
    requested_by          INT NOT NULL REFERENCES users(id),
    approved_by           INT REFERENCES users(id),     -- whoever approved OR rejected it
    status                VARCHAR(20) NOT NULL DEFAULT 'pending'
                          CHECK (status IN ('pending', 'approved', 'rejected')),
    created_at            TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at            TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CHECK (source_store_id <> destination_store_id)
);

-- The products and quantities inside one transfer.
CREATE TABLE transfer_items (
    id           SERIAL PRIMARY KEY,
    transfer_id  INT NOT NULL REFERENCES transfers(id) ON DELETE CASCADE,
    product_id   INT NOT NULL REFERENCES products(id),
    quantity     INT NOT NULL CHECK (quantity > 0),
    UNIQUE (transfer_id, product_id)  -- a product appears at most once per transfer
);

-- Indexes for columns the API filters or joins on often.
-- (Primary keys and UNIQUE columns are indexed automatically.)
CREATE INDEX idx_products_supplier       ON products (supplier_id);
CREATE INDEX idx_users_store             ON users (store_id);
CREATE INDEX idx_inventory_product       ON inventory (product_id);
CREATE INDEX idx_transfers_source        ON transfers (source_store_id);
CREATE INDEX idx_transfers_destination   ON transfers (destination_store_id);
CREATE INDEX idx_transfers_status        ON transfers (status);

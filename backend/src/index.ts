import express from "express";
import cors from "cors";
import pool from "./db";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { authenticate } from "./middleware/authenticate";
import { authorize } from "./middleware/authorize";

const app = express();
const PORT = 3000;

app.use(cors());
app.use(express.json());

app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    message: "Retail Operations System backend is running.",
  });
});

app.get("/api/db-test", async (req, res) => {
  try {
    const result = await pool.query("SELECT NOW()");

    res.json({
      status: "ok",
      databaseTime: result.rows[0].now,
    });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      status: "error",
      message: "Database connection failed.",
    });
  }
});

app.get("/api/stores", authenticate, authorize("view_inventory"), async (req, res) => {
  try {
    const result = await pool.query("SELECT id, name FROM stores ORDER BY name");
    res.json(result.rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({ status: "error", message: "Failed to fetch stores." });
  }
});

app.get("/api/products", async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        products.id,
        products.name,
        products.sku,
        products.category,
        products.price,
        suppliers.name AS supplier
      FROM products
      JOIN suppliers ON products.supplier_id = suppliers.id
      ORDER BY products.id;
    `);

    res.json(result.rows);
  } catch (error) {
    console.error(error);

    res.status(500).json({
      status: "error",
      message: "Failed to fetch products.",
    });
  }
});

app.get(
  "/api/inventory",
  authenticate,
  authorize("view_inventory"),
  async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        stores.name AS store,
        suppliers.name AS supplier,
        products.name AS product,
        products.sku,
        products.category,
        inventory.quantity,
        products.price
      FROM inventory
      JOIN stores ON inventory.store_id = stores.id
      JOIN products ON inventory.product_id = products.id
      JOIN suppliers ON products.supplier_id = suppliers.id
      ORDER BY stores.name, products.name;
    `);

    res.json(result.rows);
  } catch (error) {
    console.error(error);

    res.status(500).json({
      status: "error",
      message: "Failed to fetch inventory.",
    });
  }
});

app.get(
  "/api/users",
  authenticate,
  authorize("manage_users"),
  async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        users.id,
        users.name,
        users.email,
        users.role,
        stores.name AS store
      FROM users
      LEFT JOIN stores ON users.store_id = stores.id
      ORDER BY users.id;
    `);

    res.json(result.rows);
  } catch (error) {
    console.error(error);

    res.status(500).json({
      status: "error",
      message: "Failed to fetch users.",
    });
  }
});

app.post("/api/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    const result = await pool.query(
      `
      SELECT
        id,
        name,
        email,
        password_hash,
        role,
        store_id
      FROM users
      WHERE email = $1;
      `,
      [email]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({
        status: "error",
        message: "Invalid email or password.",
      });
    }

    const user = result.rows[0];

    const passwordMatches = await bcrypt.compare(
      password,
      user.password_hash
    );

    if (!passwordMatches) {
      return res.status(401).json({
        status: "error",
        message: "Invalid email or password.",
      });
    }

    const token = jwt.sign(
      {
        id: user.id,
        role: user.role,
        store_id: user.store_id,
      },
      process.env.JWT_SECRET as string,
      {
        expiresIn: "1h",
      }
    );

    res.json({
      status: "ok",
      message: "Login successful.",
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        store_id: user.store_id,
      },
    });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      status: "error",
      message: "Login failed.",
    });
  }
});


// CREATE A TRANSFER REQUEST
app.post(
  "/api/transfers",
  authenticate,
  authorize("create_transfers"),
  async (req, res) => {
    const { source_store_id, destination_store_id, items } = req.body;

    if (
      !Number.isInteger(source_store_id) ||
      !Number.isInteger(destination_store_id) ||
      source_store_id === destination_store_id ||
      !Array.isArray(items) ||
      items.length === 0 ||
      items.some(
        (item: any) =>
          !Number.isInteger(item.product_id) ||
          !Number.isInteger(item.quantity) ||
          item.product_id <= 0 ||
          item.quantity <= 0
      ) ||
      new Set(items.map((item: any) => item.product_id)).size !== items.length
    ) {
      return res.status(400).json({
        status: "error",
        message: "Invalid transfer details.",
      });
    }

    const client = await pool.connect();

    try {
      await client.query("BEGIN");

      // Verify the requester's current role and store.
      const userResult = await client.query(
        "SELECT role, store_id FROM users WHERE id = $1",
        [req.user!.id]
      );

      const requester = userResult.rows[0];

      if (!requester) {
        await client.query("ROLLBACK");
        return res.status(401).json({
          status: "error",
          message: "User account not found.",
        });
      }

      // Managers can only request stock into their own store.
      if (
        requester.role === "Store Manager" &&
        requester.store_id !== destination_store_id
      ) {
        await client.query("ROLLBACK");
        return res.status(403).json({
          status: "error",
          message: "You can only request stock for your own store.",
        });
      }

      const transferResult = await client.query(
        `INSERT INTO transfers
          (source_store_id, destination_store_id, requested_by)
         VALUES ($1, $2, $3)
         RETURNING id, status`,
        [source_store_id, destination_store_id, req.user!.id]
      );

      const transferId = transferResult.rows[0].id;

      for (const item of items) {
        await client.query(
          `INSERT INTO transfer_items
            (transfer_id, product_id, quantity)
           VALUES ($1, $2, $3)`,
          [transferId, item.product_id, item.quantity]
        );
      }

      await client.query("COMMIT");

      res.status(201).json({
        status: "ok",
        message: "Transfer request created.",
        transfer_id: transferId,
        transfer_status: "pending",
      });
    } catch (error) {
      await client.query("ROLLBACK");
      console.error(error);

      res.status(500).json({
        status: "error",
        message: "Failed to create transfer request.",
      });
    } finally {
      client.release();
    }
  }
);

// VIEW TRANSFERS
app.get(
  "/api/transfers",
  authenticate,
  authorize("view_inventory"),
  async (req, res) => {
    try {
      const result = await pool.query(
        `SELECT
           transfers.id,
           transfers.status,
           transfers.created_at,
           transfers.source_store_id,
           transfers.destination_store_id,
           source.name AS source_store,
           destination.name AS destination_store,
           requester.name AS requested_by,
           approver.name AS approved_by,
           products.name AS product,
           products.sku,
           transfer_items.quantity
         FROM transfers
         JOIN stores AS source
           ON transfers.source_store_id = source.id
         JOIN stores AS destination
           ON transfers.destination_store_id = destination.id
         JOIN users AS requester
           ON transfers.requested_by = requester.id
         LEFT JOIN users AS approver
           ON transfers.approved_by = approver.id
         JOIN transfer_items
           ON transfers.id = transfer_items.transfer_id
         JOIN products
           ON transfer_items.product_id = products.id
         WHERE
           ($1 IN ('Admin', 'Analyst')
            OR transfers.source_store_id = $2
            OR transfers.destination_store_id = $2)
         ORDER BY transfers.created_at DESC, transfers.id`,
        [req.user!.role, req.user!.store_id]
      );

      res.json(result.rows);
    } catch (error) {
      console.error(error);

      res.status(500).json({
        status: "error",
        message: "Failed to fetch transfers.",
      });
    }
  }
);

// APPROVE A TRANSFER AND MOVE STOCK
app.patch(
  "/api/transfers/:id/approve",
  authenticate,
  authorize("approve_transfers"),
  async (req, res) => {
    const transferId = Number(req.params.id);

    if (!Number.isInteger(transferId) || transferId <= 0) {
      return res.status(400).json({
        status: "error",
        message: "Invalid transfer ID.",
      });
    }

    const client = await pool.connect();

    try {
      await client.query("BEGIN");

      // Verify the approver's current role and store.
      const userResult = await client.query(
        "SELECT role, store_id FROM users WHERE id = $1",
        [req.user!.id]
      );

      const approver = userResult.rows[0];

      if (!approver) {
        await client.query("ROLLBACK");
        return res.status(401).json({
          status: "error",
          message: "User account not found.",
        });
      }

      // Lock the transfer so it cannot be approved twice.
      const transferResult = await client.query(
        "SELECT * FROM transfers WHERE id = $1 FOR UPDATE",
        [transferId]
      );

      const transfer = transferResult.rows[0];

      if (!transfer) {
        await client.query("ROLLBACK");
        return res.status(404).json({
          status: "error",
          message: "Transfer not found.",
        });
      }

      if (transfer.status !== "pending") {
        await client.query("ROLLBACK");
        return res.status(409).json({
          status: "error",
          message: "This transfer has already been processed.",
        });
      }

      // Only the source store's manager can approve.
      // Admins can approve transfers across all stores.
      if (
        approver.role !== "Admin" &&
        approver.store_id !== transfer.source_store_id
      ) {
        await client.query("ROLLBACK");
        return res.status(403).json({
          status: "error",
          message: "Only the source store's manager can approve this transfer.",
        });
      }

      const itemsResult = await client.query(
        "SELECT product_id, quantity FROM transfer_items WHERE transfer_id = $1",
        [transferId]
      );

      const items = itemsResult.rows;
      const productIds = items.map((item) => item.product_id);

      // Lock source inventory rows while checking stock.
      const inventoryResult = await client.query(
        `SELECT product_id, quantity
         FROM inventory
         WHERE store_id = $1 AND product_id = ANY($2::int[])
         FOR UPDATE`,
        [transfer.source_store_id, productIds]
      );

      const stockByProduct = new Map(
        inventoryResult.rows.map((row) => [
          row.product_id,
          row.quantity,
        ])
      );

      for (const item of items) {
        const available = stockByProduct.get(item.product_id) ?? 0;

        if (available < item.quantity) {
          await client.query("ROLLBACK");
          return res.status(409).json({
            status: "error",
            message: `Insufficient stock for product ID ${item.product_id}.`,
          });
        }
      }

      // Deduct stock from the source and add it to the destination.
      for (const item of items) {
        await client.query(
          `UPDATE inventory
           SET quantity = quantity - $1, updated_at = CURRENT_TIMESTAMP
           WHERE store_id = $2 AND product_id = $3`,
          [item.quantity, transfer.source_store_id, item.product_id]
        );

        await client.query(
          `INSERT INTO inventory (store_id, product_id, quantity)
           VALUES ($1, $2, $3)
           ON CONFLICT (store_id, product_id)
           DO UPDATE SET
             quantity = inventory.quantity + EXCLUDED.quantity,
             updated_at = CURRENT_TIMESTAMP`,
          [
            transfer.destination_store_id,
            item.product_id,
            item.quantity,
          ]
        );
      }

      await client.query(
        `UPDATE transfers
         SET status = 'approved',
             approved_by = $1,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $2`,
        [req.user!.id, transferId]
      );

      await client.query("COMMIT");

      res.json({
        status: "ok",
        message: "Transfer approved and inventory updated.",
        transfer_id: transferId,
      });
    } catch (error) {
      await client.query("ROLLBACK");
      console.error(error);

      res.status(500).json({
        status: "error",
        message: "Failed to approve transfer.",
      });
    } finally {
      client.release();
    }
  }
);

// REJECT A TRANSFER
app.patch(
  "/api/transfers/:id/reject",
  authenticate,
  authorize("approve_transfers"),
  async (req, res) => {
    const transferId = Number(req.params.id);

    if (!Number.isInteger(transferId) || transferId <= 0) {
      return res.status(400).json({
        status: "error",
        message: "Invalid transfer ID.",
      });
    }

    const client = await pool.connect();

    try {
      await client.query("BEGIN");

      const userResult = await client.query(
        "SELECT role, store_id FROM users WHERE id = $1",
        [req.user!.id]
      );

      const approver = userResult.rows[0];

      if (!approver) {
        await client.query("ROLLBACK");
        return res.status(401).json({
          status: "error",
          message: "User account not found.",
        });
      }

      const transferResult = await client.query(
        "SELECT * FROM transfers WHERE id = $1 FOR UPDATE",
        [transferId]
      );

      const transfer = transferResult.rows[0];

      if (!transfer) {
        await client.query("ROLLBACK");
        return res.status(404).json({
          status: "error",
          message: "Transfer not found.",
        });
      }

      if (transfer.status !== "pending") {
        await client.query("ROLLBACK");
        return res.status(409).json({
          status: "error",
          message: "This transfer has already been processed.",
        });
      }

      if (
        approver.role !== "Admin" &&
        approver.store_id !== transfer.source_store_id
      ) {
        await client.query("ROLLBACK");
        return res.status(403).json({
          status: "error",
          message: "Only the source store's manager can reject this transfer.",
        });
      }

      await client.query(
        `UPDATE transfers
         SET status = 'rejected',
             approved_by = $1,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $2`,
        [req.user!.id, transferId]
      );

      await client.query("COMMIT");

      res.json({
        status: "ok",
        message: "Transfer rejected.",
        transfer_id: transferId,
      });
    } catch (error) {
      await client.query("ROLLBACK");
      console.error(error);

      res.status(500).json({
        status: "error",
        message: "Failed to reject transfer.",
      });
    } finally {
      client.release();
    }
  }
);

app.listen(PORT, () => {
  console.log(`Backend running at http://localhost:${PORT}`);
});

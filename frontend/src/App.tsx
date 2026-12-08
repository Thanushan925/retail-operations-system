import { useEffect, useState } from "react";
import TransferManagement from "./TransferManagement";

type User = {
  id: number;
  name: string;
  email: string;
  role: string;
  store_id: number | null;
};

type InventoryItem = {
  store: string;
  product: string;
  sku: string;
  category: string;
  quantity: number;
  price: string | number;
};

type ListedUser = Omit<User, "store_id"> & { store: string | null };

const API_URL = "http://localhost:3000/api";

function App() {
  const [token, setToken] = useState<string | null>(
    () => sessionStorage.getItem("token")
  );

  const [user, setUser] = useState<User | null>(() => {
    const savedUser = sessionStorage.getItem("user");
    return savedUser ? JSON.parse(savedUser) : null;
  });

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [loading, setLoading] = useState(false);

  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [inventoryLoading, setInventoryLoading] = useState(false);
  const [inventoryError, setInventoryError] = useState("");

  const [users, setUsers] = useState<ListedUser[]>([]);
  const [dashboardVersion, setDashboardVersion] = useState(0);
  const [usersLoading, setUsersLoading] = useState(false);
  const [usersError, setUsersError] = useState("");

  async function handleLogin(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setLoading(true);
    setLoginError("");

    try {
      const response = await fetch(`${API_URL}/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email, password }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Login failed.");
      }

      sessionStorage.setItem("token", data.token);
      sessionStorage.setItem("user", JSON.stringify(data.user));

      setToken(data.token);
      setUser(data.user);
      setPassword("");
    } catch (error) {
      setLoginError(
        error instanceof Error ? error.message : "Unable to log in."
      );
    } finally {
      setLoading(false);
    }
  }

  function handleLogout() {
    sessionStorage.removeItem("token");
    sessionStorage.removeItem("user");

    setToken(null);
    setUser(null);
    setInventory([]);
    setUsers([]);
  }

  useEffect(() => {
    if (!token || !user) return;

    let cancelled = false;

    async function loadDashboard() {
      setInventoryLoading(true);
      setInventoryError("");

      try {
        const response = await fetch(`${API_URL}/inventory`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || "Failed to load inventory.");
        }

        if (!Array.isArray(data)) {
          throw new Error("Unexpected inventory response from server.");
        }

        if (!cancelled) {
          setInventory(data);
        }
      } catch (error) {
        if (!cancelled) {
          setInventoryError(
            error instanceof Error ? error.message : "Inventory request failed."
          );
        }
      } finally {
        if (!cancelled) {
          setInventoryLoading(false);
        }
      }

      if (user?.role === "Admin") {
        setUsersLoading(true);
        setUsersError("");

        try {
          const response = await fetch(`${API_URL}/users`, {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          });

          const data = await response.json();

          if (!response.ok) {
            throw new Error(data.message || "Failed to load users.");
          }

          if (!Array.isArray(data)) {
            throw new Error("Unexpected users response from server.");
          }

          if (!cancelled) {
            setUsers(data);
          }
        } catch (error) {
          if (!cancelled) {
            setUsersError(
              error instanceof Error ? error.message : "Users request failed."
            );
          }
        } finally {
          if (!cancelled) {
            setUsersLoading(false);
          }
        }
      }
    }

    loadDashboard();

    return () => {
      cancelled = true;
    };
  }, [token, user, dashboardVersion]);

  if (!token || !user) {
    return (
      <main style={{ maxWidth: "420px", margin: "80px auto", padding: "24px" }}>
        <h1>Retail Operations System</h1>
        <h2>Sign in</h2>

        <form onSubmit={handleLogin}>
          <div style={{ marginBottom: "16px" }}>
            <label htmlFor="email">Email</label>
            <br />
            <input
              id="email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
              style={{ width: "100%", padding: "10px", marginTop: "5px" }}
            />
          </div>

          <div style={{ marginBottom: "16px" }}>
            <label htmlFor="password">Password</label>
            <br />
            <input
              id="password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
              style={{ width: "100%", padding: "10px", marginTop: "5px" }}
            />
          </div>

          {loginError && <p style={{ color: "red" }}>{loginError}</p>}

          <button type="submit" disabled={loading}>
            {loading ? "Signing in..." : "Sign in"}
          </button>
        </form>
      </main>
    );
  }

  return (
    <main style={{ padding: "30px", maxWidth: "1200px", margin: "auto" }}>
      <header
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "16px",
        }}
      >
        <div>
          <h1>Retail Operations System</h1>
          <p>
            Welcome, {user.name} | {user.role}
          </p>
        </div>

        <button onClick={handleLogout}>Log out</button>
      </header>

      <hr />

      <section>
        <h2>Inventory</h2>

        {inventoryLoading && <p>Loading inventory...</p>}
        {inventoryError && <p style={{ color: "red" }}>{inventoryError}</p>}

        {!inventoryLoading && !inventoryError && (
          <table style={{ width: "100%", textAlign: "left" }}>
            <thead>
              <tr>
                <th>Store</th>
                <th>Product</th>
                <th>SKU</th>
                <th>Category</th>
                <th>Quantity</th>
                <th>Price</th>
              </tr>
            </thead>

            <tbody>
              {inventory.map((item, index) => (
                <tr key={`${item.sku}-${item.store}-${index}`}>
                  <td>{item.store}</td>
                  <td>{item.product}</td>
                  <td>{item.sku}</td>
                  <td>{item.category}</td>
                  <td>{item.quantity}</td>
                  <td>${Number(item.price).toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {!inventoryLoading && !inventoryError && inventory.length === 0 && (
          <p>No inventory records found.</p>
        )}
      </section>

      <TransferManagement
        key={token}
        token={token}
        user={user}
        onInventoryChanged={() => setDashboardVersion(value => value + 1)}
      />

      {user.role === "Admin" && (
        <section style={{ marginTop: "40px" }}>
          <h2>User Management</h2>

          {usersLoading && <p>Loading users...</p>}
          {usersError && <p style={{ color: "red" }}>{usersError}</p>}

          {!usersLoading && !usersError && (
            <table style={{ width: "100%", textAlign: "left" }}>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Store</th>
                </tr>
              </thead>

              <tbody>
                {users.map((listedUser) => (
                  <tr key={listedUser.id}>
                    <td>{listedUser.name}</td>
                    <td>{listedUser.email}</td>
                    <td>{listedUser.role}</td>
                    <td>{listedUser.store ?? "All Stores"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}
    </main>
  );
}

export default App;

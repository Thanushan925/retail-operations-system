import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import "./transfers.css";

type Store = { id: number; name: string };
type Product = { id: number; name: string; sku: string };
type TransferRow = {
  id: number;
  status: string;
  created_at: string;
  source_store_id: number;
  destination_store_id: number;
  source_store: string;
  destination_store: string;
  requested_by: string;
  approved_by: string | null;
  product: string;
  sku: string;
  quantity: number;
};
type Props = {
  token: string;
  user: { role: string; store_id: number | null };
  onInventoryChanged: () => void;
};

const API_URL = "http://localhost:3000/api";

async function request(token: string, path: string, options: RequestInit = {}) {
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(response.status === 401
      ? "Your session has expired. Log out and sign in again."
      : data.message || "The request failed.");
  }
  return data;
}

async function requestList<T>(token: string, path: string): Promise<T[]> {
  const data = await request(token, path);
  if (!Array.isArray(data)) throw new Error(`Unexpected response from ${path}.`);
  return data;
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Unable to reach the server.";
}

export default function TransferManagement({ token, user, onInventoryChanged }: Props) {
  const canRequest = user.role === "Admin" || user.role === "Store Manager";
  const [stores, setStores] = useState<Store[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [rows, setRows] = useState<TransferRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [historyError, setHistoryError] = useState("");
  const [optionsLoading, setOptionsLoading] = useState(true);
  const [optionsError, setOptionsError] = useState("");
  const [actionError, setActionError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const [source, setSource] = useState("");
  const [destination, setDestination] = useState(
    user.role === "Store Manager" ? String(user.store_id ?? "") : ""
  );
  const [product, setProduct] = useState("");
  const [quantity, setQuantity] = useState("1");
  // A ref closes the brief gap before React renders disabled buttons.
  const submitting = useRef(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    let cancelled = false;
    requestList<TransferRow>(token, "/transfers")
      .then(data => { if (!cancelled) setRows(data); })
      .catch(error => { if (!cancelled) setHistoryError(errorMessage(error)); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [token, revision]);

  useEffect(() => {
    if (!canRequest) return;
    let cancelled = false;
    Promise.all([
      requestList<Store>(token, "/stores"),
      requestList<Product>(token, "/products"),
    ])
      .then(([storeList, productList]) => {
        if (!cancelled) { setStores(storeList); setProducts(productList); }
      })
      .catch(error => { if (!cancelled) setOptionsError(errorMessage(error)); })
      .finally(() => { if (!cancelled) setOptionsLoading(false); });
    return () => { cancelled = true; };
  }, [token, canRequest, revision]);

  const transfers = new Map<number, { details: TransferRow; items: TransferRow[] }>();
  for (const row of rows) {
    const existing = transfers.get(row.id);
    if (existing) existing.items.push(row);
    else transfers.set(row.id, { details: row, items: [row] });
  }

  function refreshTransfers() {
    setLoading(true);
    setHistoryError("");
    setOptionsLoading(true);
    setOptionsError("");
    setRevision(value => value + 1);
  }

  async function performAction(path: string, method: string, body?: object) {
    if (submitting.current) return false;
    submitting.current = true;
    setBusy(true);
    setActionError("");
    setMessage("");
    try {
      const result = await request(token, path, {
        method,
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      if (!mounted.current) return false;
      setMessage(result.message || "Transfer updated.");
      onInventoryChanged();
      return true;
    } catch (error) {
      if (mounted.current) setActionError(errorMessage(error));
      return false;
    } finally {
      submitting.current = false;
      if (mounted.current) {
        setBusy(false);
        // Also refresh after conflicts, such as another manager processing a request.
        refreshTransfers();
      }
    }
  }

  async function createTransfer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    setMessage("");
    setActionError("");
    const sourceId = Number(source);
    const destinationId = Number(destination);
    const productId = Number(product);
    const requestedQuantity = Number(quantity);
    if (!stores.some(store => store.id === sourceId) ||
        !stores.some(store => store.id === destinationId) || sourceId === destinationId ||
        !products.some(item => item.id === productId) ||
        !Number.isSafeInteger(requestedQuantity) || requestedQuantity <= 0) {
      setActionError("Select different stores, a product, and a positive whole-number quantity.");
      return;
    }
    const created = await performAction("/transfers", "POST", {
      source_store_id: sourceId,
      destination_store_id: destinationId,
      items: [{ product_id: productId, quantity: requestedQuantity }],
    });
    if (created) { setProduct(""); setQuantity("1"); }
  }

  return (
    <section className="transfers" aria-labelledby="transfers-heading">
      <div className="transfer-heading">
        <h2 id="transfers-heading">Stock transfers</h2>
        <button type="button" disabled={busy || loading} onClick={refreshTransfers}>
          Refresh transfers
        </button>
      </div>
      {message && <p role="status">{message}</p>}
      {actionError && <p role="alert" className="transfer-error">{actionError}</p>}

      {canRequest && (
        <form onSubmit={createTransfer} className="transfer-form">
          <h3>Request stock</h3>
          <p>Stock moves only after the source store approves the request.</p>
          {user.role === "Store Manager" && <p>The destination is your assigned store.</p>}
          {optionsLoading && <p role="status">Loading stores and products...</p>}
          {optionsError && <p role="alert" className="transfer-error">{optionsError} Use Refresh transfers to retry.</p>}
          <fieldset disabled={busy || optionsLoading || !!optionsError}>
            <label>Source store
              <select required value={source} onChange={event => setSource(event.target.value)}>
                <option value="">Select source store</option>
                {stores.filter(store => String(store.id) !== destination).map(store => (
                  <option key={store.id} value={store.id}>{store.name}</option>
                ))}
              </select>
            </label>
            <label>Destination store
              <select required disabled={user.role === "Store Manager"} value={destination}
                onChange={event => { setDestination(event.target.value); setSource(""); }}>
                <option value="">Select destination store</option>
                {stores.map(store => <option key={store.id} value={store.id}>{store.name}</option>)}
              </select>
            </label>
            <label>Product
              <select required value={product} onChange={event => setProduct(event.target.value)}>
                <option value="">Select product</option>
                {products.map(item => <option key={item.id} value={item.id}>{item.name} ({item.sku})</option>)}
              </select>
            </label>
            <label>Quantity
              <input type="number" min="1" step="1" required value={quantity}
                onChange={event => setQuantity(event.target.value)} />
            </label>
            <button type="submit">{busy ? "Processing..." : "Submit request"}</button>
          </fieldset>
          {!optionsLoading && !optionsError && (stores.length < 2 || products.length === 0) &&
            <p>At least two stores and one product are needed to request a transfer.</p>}
        </form>
      )}

      <h3>Transfer history</h3>
      {loading && <p role="status">Loading transfers...</p>}
      {historyError && <p role="alert" className="transfer-error">{historyError} Use Refresh transfers to retry.</p>}
      {!loading && !historyError && transfers.size === 0 && <p>No transfers found.</p>}
      {!loading && !historyError && transfers.size > 0 && (
        <div className="transfer-table-wrap">
          <table>
            <thead><tr>
              <th scope="col">Transfer</th><th scope="col">Source</th><th scope="col">Destination</th>
              <th scope="col">Products / quantities</th><th scope="col">Status</th>
              <th scope="col">Requested by</th><th scope="col">Processed by</th><th scope="col">Actions</th>
            </tr></thead>
            <tbody>{Array.from(transfers.values(), ({ details, items }) => {
              const canApprove = details.status === "pending" && (
                user.role === "Admin" ||
                (user.role === "Store Manager" && user.store_id === details.source_store_id)
              );
              return <tr key={details.id}>
                <td>#{details.id}<br /><small>{new Date(details.created_at).toLocaleString()}</small></td>
                <td>{details.source_store}</td><td>{details.destination_store}</td>
                <td><ul>{items.map((item, index) => <li key={`${item.sku}-${index}`}>
                  {item.product} ({item.sku}) × {item.quantity}
                </li>)}</ul></td>
                <td>{details.status}</td><td>{details.requested_by}</td><td>{details.approved_by ?? "—"}</td>
                <td>{canApprove ? <div className="transfer-actions">
                  <button type="button" disabled={busy} aria-label={`Approve transfer ${details.id}`}
                    onClick={() => void performAction(`/transfers/${details.id}/approve`, "PATCH")}>Approve</button>
                  <button type="button" disabled={busy} aria-label={`Reject transfer ${details.id}`}
                    onClick={() => void performAction(`/transfers/${details.id}/reject`, "PATCH")}>Reject</button>
                </div> : details.status === "pending" ? "Awaiting source store approval" : "—"}</td>
              </tr>;
            })}</tbody>
          </table>
        </div>
      )}
    </section>
  );
}

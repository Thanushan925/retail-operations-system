# Mission 6B — Frontend Transfer Management

Implemented and manually verified on November 9, 2026.

## Behavior

- Authenticated users can view the transfer history permitted by the backend.
- Admins and Store Managers can request one product per submission.
- Store Managers have their assigned store fixed as the destination.
- History groups all product rows for a transfer, including existing multi-product requests.
- Pending transfers show Approve and Reject for admins and the source store's manager.
- Successful actions refresh transfer history and dashboard inventory.
- Loading, empty, validation, API error, and expired-session messages are provided.
- Failed approval leaves the transfer pending; the UI displays the backend's reason.

The backend enforces authorization. Hiding a button in React is only a usability rule.

## API additions

- `GET /api/stores`: requires authentication and `view_inventory`; returns `{ id, name }[]`.
- `GET /api/transfers`: now also returns `source_store_id` and `destination_store_id` on each product row.
- Existing product names, IDs, and SKUs come from `GET /api/products`.
- Request bodies use `{ source_store_id, destination_store_id, items: [{ product_id, quantity }] }`.

Also removed duplicate server startup, declared `pg` and `@types/pg`, and corrected the user-list store-name field in React.

## Verification

Passed frontend production build, frontend lint, and backend TypeScript build.

Live browser checks against the local PostgreSQL database:

1. Sarah signed in, saw existing history, and had Downtown Toronto fixed as her destination.
2. Sarah had no approval controls for incoming requests from North York.
3. Sarah created transfers #3 and #4, each requesting one AirPods Pro 3 from North York.
4. David signed in and saw approval controls for those requests.
5. David approved #3: Downtown AirPods quantity changed from 20 to 21 and North York from 11 to 10 without a page reload.
6. David rejected #4: its status changed to rejected with no additional inventory change.
7. David attempted to approve existing transfer #2: insufficient-stock error appeared and #2 remained pending.
8. Alex signed in: both store selectors were enabled, pending approval controls were visible, and User Management displayed store names correctly.

These checks changed the local sample data as described above. They are manual checks, not an automated test suite.

## Remaining work

- Automated component/API/end-to-end tests remain a separate mission.
- Store inventory scoping and production authentication hardening remain on the roadmap.
- Dependency audit reported three existing backend transitive dependency advisories (`body-parser`, `proxy-addr`, and `qs`). Resolve and verify these in the dependency/security mission before deployment.

## Suggested Git checkpoint

Run from the repository root:

```powershell
git status
git add backend/package.json backend/package-lock.json backend/src/index.ts frontend/src/App.tsx frontend/src/TransferManagement.tsx frontend/src/transfers.css docs/mission-6b.md
git commit -m "Implement frontend transfer management"
```

`.env`, `node_modules`, and generated `dist` folders were verified as ignored. No commit or push was made during implementation.

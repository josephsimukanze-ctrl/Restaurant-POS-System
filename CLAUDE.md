# SIDAN Hub — Restaurant POS (CLAUDE.md)

## Project Overview
Full restaurant/lodge/bar POS system built with Electron + React frontend and Express.js + SQLite backend.
- **App name:** SIDAN Hub
- **Tagline:** Lodge, Bar & Restaurant
- **GitHub:** siraksol94-creator/restaurant-pos
- **Web:** *.lodge.sidanitsolutions.com → port 5002, PM2: `restaurant-tenant`
- **Current version:** 1.3.7 (frontend/package.json)

## Stack
- **Backend:** Express.js + SQLite (`better-sqlite3`), JWT auth
- **Frontend:** React 18 + React Router + Recharts, packaged with Electron
- **Auth middleware:** `backend/middleware/auth.js` — `{ auth }`
- **DB:** `backend/config/database.js` — synchronous `db.prepare(sql).get/all/run(...params)`
- **Transactions:** `db.transaction(() => { ... })()`

## Brand
- Navy: `#0d1b4b`, Gold: `#c9a227`
- Logo: `frontend/public/hub-icon.png` (also copied to `frontend/electron/hub-icon.png`)
- App icon: `frontend/public/icon.ico` (4-size: 16/32/48/256px)

## Roles
`administrator`, `manager`, `cashier`, `reception`, `lodge`

## Permissions System
- Format: `Page:Action` (e.g. `"GRN:View"`, `"POS:Add"`)
- Stored as JSON array in `users.permissions`
- Context helpers: `hasPermission(key)`, `hasPageAccess(...pages)`, `isAllAccess()`
- Nav items filtered by `perm` key in Layout.js

## Key Pages & Routes
| Page | Frontend | Backend |
|---|---|---|
| Dashboard | `src/pages/Dashboard.js` | `GET /api/reports/dashboard` |
| POS / Floor Plan | `src/pages/pos/FloorPlan.js` | `/api/orders`, `/api/tables` |
| Order Taking | `src/pages/pos/OrderTaking.js` | `/api/orders` |
| Kitchen Screen | `src/pages/KitchenScreen.js` | `/api/kitchen` |
| Bar Screen | `src/pages/BarScreen.js` | `/api/bar` |
| Lodge / Check-in | `src/pages/lodge/` | `/api/bookings`, `/api/rooms` |
| GRN | `src/pages/stock/GRN.js` | `/api/grn` |
| SIV | `src/pages/stock/SIV.js` | `/api/siv` |
| Store Inventory | `src/pages/stock/StoreInventory.js` | `/api/ingredients` |
| Account Payables | `src/pages/accounting/AccountPayables.js` | `/api/account-payables` |
| Sales Report | `src/pages/reports/SalesReport.js` | `/api/reports/sales`, `/item-summary` |
| Profit Report | `src/pages/reports/ProfitReport.js` | `/api/reports/profit` |
| Cash Book | `src/pages/accounting/CashBook.js` | `/api/cash-book` |

## AP / Payment Architecture (IMPORTANT)
Follows Butchery-POS-Tenant approach — **read-time FIFO, not write-time:**
- Single payment table: `ap_supplier_payments` (supplier_id, amount, payment_date, description)
- `GET /api/grn` uses a **window function SQL** (FIFO_SQL) to derive `payment_status`, `amount_paid_on_grn`, `balance_on_grn` live — nothing stored
- Payment routes just INSERT/UPDATE/DELETE `ap_supplier_payments` — no recalculation loops
- `account_payables` table still exists but is no longer the source of truth for status
- Payment status values: `'Not Paid'`, `'Partially Paid'`, `'Paid'`
- FIFO: oldest GRN paid first across all GRNs for a supplier

## GRN Frontend Fields (after FIFO refactor)
- Status badge: `grn.payment_status` — values `'Not Paid'`, `'Partially Paid'`, `'Paid'`
- Balance display: `grn.balance_on_grn`
- Paid amount: `grn.amount_paid_on_grn`
- Pay button condition: `grn.supplier_id && payment_status !== 'Paid'` (not `grn.ap_id`)
- Do NOT use: `grn.ap_status`, `grn.balance`, `grn.paid_amount` (old fields from account_payables join)

## BOM / Cost Calculation
- `bom` table: links `menu_items` → `ingredients` with `quantity`
- `unit_cost = SUM(bom.quantity × ingredients.avg_cost)` per menu item
- Used in Sales Report "By Item" tab for gross profit & margin

## Dashboard (current state — v1.3.7)
- Stat cards: Today's Sales, Weekly Revenue, Open Orders, Occupied Tables, Occupied Rooms, Low Stock count
- Charts: Sales Trend (7-day line, navy/gold), Sales by Category (donut with legend)
- Lists: Top 5 Selling Items this week (gold #1 badge), Low Stock Items (name + qty + unit + "View All" button)
- Quick Actions: New Order, Check In Guest, Kitchen Screen, Bar Screen, New GRN
- Backend: `GET /api/reports/dashboard` returns `sales_trend`, `sales_by_category`, `top_items`, `low_stock_items`, `weekly_revenue`

## Release Process
1. Bump version in `frontend/package.json`
2. `git add -A && git commit && git push`
3. GitHub Actions CI runs `npm run dist:publish` → creates **DRAFT** release
4. Go to GitHub → Releases → publish the draft manually
5. Auto-updater in installed apps picks it up on next launch

## Important Rules
- **Never bump version or git push without user explicitly saying so**
- Always use `better-sqlite3` synchronous API — no async/await for DB calls
- FRA payment: paid → Sell Rate, change/remaining → Buy Rate
- Room service orders stay `status='open'` until checkout — filter `IN ('open','closed')` not just `'closed'`
- SIV table has NO `updated_at` column — never write it in UPDATE siv statements
- GRN items are always editable regardless of payment status

## Sales Report — By Item Tab
- Columns: Item, Category, Routes To, Qty Sold, Avg Price, Total Revenue, Unit Cost, Total Cost, Gross Profit, Margin %
- Margin % badge: green ≥50%, amber 25–49%, red <25%, dash if no BOM
- Items with no BOM show `—` for cost columns
- Print button works for both Transactions tab and By Item tab

## Account Payables — Breakdown Modal
- Payments list has both Edit (pencil, blue) and Delete (trash, red) buttons
- Edit: `PUT /api/account-payables/payment/:id` — updates amount/date/description, no recalc needed
- Delete: `DELETE /api/account-payables/payment/:id` — just deletes, no recalc needed

## Key Behaviors (implemented)
- **Table visibility:** Non-admin/manager users only see orders they created (`GET /api/orders` filters by `created_by` unless role is administrator/manager)
- **Supplier delete protection:** Blocked if GRN count > 0 OR ap_supplier_payments count > 0 (OR logic)
- **Extend Stay:** `PATCH /api/bookings/:id/extend` + ExtendModal in FrontDesk (Bill · Extend · Out buttons)
- **Room Check-In from POS:** Available rooms in FloorPlan Rooms tab have "Check In" button → `/lodge/check-in?roomId=X`
- **Supplier quick-add in GRN:** "+ New" toggle in supplier field of GRNForm — adds inline, auto-selects
- **CashBook:** Starts with empty dates (all-time view). OB edit only visible when dates cleared. Today + Clear buttons
- **Z-Report:** Under POS permission group, `perm: 'ZReport'` on child nav item
- **Settings page:** `/setup/settings` → company name/address/phone/email/tin/tagline, receipt footer, printer port

## Stock Count — Bin Card Tab
- Added to `StockCountView.js` for all locations (store, kitchen, bar)
- Backend: `GET /api/stock-counts/bin-card?location=X&from=Y&to=Z`
- Columns: Opening Balance, Qty In (SIV), Qty Used (consumption), Adjustments, Closing Balance
- Date filter with "All Time" clear button

## Splash Screen (v1.3.7+)
- Matches Butchery layout: navy background, gold title, company info, loader bar, version
- Icon: hub-icon.png (82px, pulsing), no fallback SVG

## Pending Items
- Amharic language — i18n framework not yet built
- Desktop shortcut / Start Menu icon — build artifact, user needs to reinstall after fresh build with correct icon.ico
- Cancel Order: manager password required, mandatory reason, full audit log
- Login on every app open: clear token on close + 401 axios interceptor
- Cash Reports access restriction via permissions
- Sticky pages (#2) — Layout is correct; individual pages need `position: sticky` on their filter/header divs

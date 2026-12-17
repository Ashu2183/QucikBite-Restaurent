# QuickBite

## Run on Windows

Extract the complete folder and double-click Start.cmd. Keep its terminal open. Visit http://127.0.0.1:8765/ if the browser does not open automatically. Stop with Ctrl+C.

The launcher checks the local Codex Python runtime, then the Windows Python launcher or Python on PATH. On another computer use Python 3.10 or newer and run python server.py in this folder. No pip packages required. Opening index.html or using Live Server alone cannot run the database.

## College demo

Use two separate tabs at the same URL. Choose User login in one and Admin login in the other.

| Role | ID | Password |
| --- | --- | --- |
| User | user123 | user123 |
| Admin | admin123 | admin123 |

1. Select a pizza size, add it, and adjust quantity in Cart.
2. Enter a name, Indian mobile number and complete address. Pay on delivery only. Address validation checks format, not serviceability.
3. Review the pending order under Orders in the admin tab. Accept or decline. My orders shows the decision within a few seconds.
4. Turn the store off and verify ordering is blocked. Set rice to 0 under Manage items to make it unavailable.

## Data and design

HTML, CSS, vanilla JavaScript and local SVG illustrations. Python serves the API on localhost. SQLite stores password hashes, sessions, orders, store status and inventory. The menu and INR prices are in server.py. Each size consumes one unit from the item's shared stock. Pending orders reserve units. Declining restores them. The store starts open with 20 units per item. Cart and login are per tab.

This is a local demo with one shared customer account. Use fictional details. Keep the SQLite file private. Old browser-only orders are not imported.

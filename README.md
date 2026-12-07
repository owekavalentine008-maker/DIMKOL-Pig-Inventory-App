# DIMKOL Pig Inventory

An Expo SDK 58 React Native app for tracking farm pig inventory.

## Run the app

```sh
npm install
npm start
```

Open the development server's QR code with Expo Go SDK 58.

## Current database and features

The app uses Expo SQLite with a persistent `dimkol-pig-inventory.db` database on the device. It creates a starter farm on first launch and stores pig tag, name, breed, sex, date of birth, weight, source, pen, and status. The native app requires a signed-in account before opening farm tabs. Permissions come from the account's selected farm membership; login does not allow users to choose or elevate their role.

Current role actions include full inventory and health management for owners, administrators, and managers; limited weight/source/pen updates for workers; assigned-pen access for pen supervisors; and read-only inventory or health access for roles whose duties call for it. Veterinarians and health officers can add only the health record types assigned to their roles. Buyers, consultants, and platform admins do not receive general farm inventory access. Planned modules remain unavailable.

## XAMPP MySQL API

A PHP API and MySQL schema are included. The `dimkol_pig_inventory` database has been created in this XAMPP installation, and its tables should now appear in phpMyAdmin. This machine's ignored `api/config.local.php` uses a generated, database-scoped API account; do not share or commit that file. On another XAMPP installation, import `database/schema.sql`, create a restricted MySQL user, and configure a local `api/config.local.php` based on `api/config.example.php`. For production, use HTTPS and change `allowed_origins` from `['*']` to the exact web origin.

The API is served at `http://<xampp-host>/DIMKOL_Pig_Inventory/api/index.php?route=health`. On the same computer, test with `http://localhost/DIMKOL_Pig_Inventory/api/index.php?route=health`. A phone running Expo Go must use the XAMPP computer's LAN IP, not `localhost`. This installation's `.env.local` is configured with its current Wi-Fi address; update it if the address changes, then restart Expo.

For an existing database, apply `database/migrate_registration_approval.sql` in phpMyAdmin's SQL tab to add role requests. For a new, empty database, open the app's `/setup` page in a browser on the XAMPP computer and create the farm and first owner account there. This one-time setup is blocked from phones and other network devices and is disabled after farm data exists. Registration does not ask for a farm name or invitation code; it attaches users to the single existing farm and keeps their access disabled until approval. The farm owner must approve Farm Administrator requests; the owner or a farm administrator can approve other roles. Pen supervisors and contract veterinarians must be assigned their pens or pig tags during approval. Owner and Super Admin roles cannot be requested during public registration. The API rejects registration if the app database has zero or multiple farms.

Implemented API routes include local first-run setup, registration, role requests and approval, login, logout, current-user/farm lookup, role catalog, team listing, pig listing/create/update/status, and database health. Passwords and API tokens are stored hashed. Team management and pig permissions are enforced by the API, and writes are recorded in an activity log. The current mobile role filters also apply to local SQLite records, but those records are not synchronized to MySQL; device-local checks are not a substitute for server-side authorization or per-user device storage. Super Admin is reserved as a platform role and must be assigned by a trusted database administrator to a known account, for example in phpMyAdmin:

```sql
UPDATE users SET platform_role = 'super_admin' WHERE email = 'admin@example.com';
```

Platform administration and the other not-yet-built business modules are not available through the current API.

The mobile app currently saves pig and health records locally in SQLite. Account sign-in and farm access connect to MySQL, but remote record sync is not wired yet. Do not treat the health indicator or account connection as proof that farm records are syncing. The web preview supports account registration and sign-in with an in-memory session that is cleared on reload; use the Android/iOS app for securely stored sessions.

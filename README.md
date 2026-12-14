# Water Meter Subscriber System

Office of the Administrator - Waterworks.

Pages: index.html for Water Meter Subscribers and Complaints, municipal.html for Municipal Subscribers and Register Cards, inventory.html for Inventory.

All data is saved in the browser of each computer. It is not stored in this repository. Use the Full Backup button to save your data.

## Login and accounts

Open `login.html`. The first time, it asks you to create the Admin account (shared by the 3 admin users). After that the Admin creates the other accounts in `accounts.html`.

- Admin: everything, including Accounts and the delete-approval notifications.
- Meter Reader (5): Municipal Subscribers only, limited to the barangays assigned to that reader.
- Maintenance (1): Water Meter Subscribers and Complaints only. Can mark Connected / Disconnected / Pending.
- When a Meter Reader or Maintenance deletes a record, it is NOT deleted. The Admin gets a notification (🔔 top-left) and must confirm or reject it.

Change role rules or account limits at the top of `js/auth.js` (`ROLES`, `LIMITS`).

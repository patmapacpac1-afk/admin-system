# Water Meter Subscriber System

Office of the Administrator - Waterworks.

Pages: index.html for Water Meter Subscribers and Complaints, municipal.html for Municipal Subscribers and Register Cards, inventory.html for Inventory.

All data is saved in the browser of each computer. It is not stored in this repository. Use the Full Backup button to save your data.

## Login and accounts

Login uses Supabase Auth. Open `login.html` and sign in with an email and password. There is no sign-up on the site: accounts are created only in the Supabase dashboard (Authentication > Users > Add user). Turn off "Allow new users to sign up" (Authentication > Sign In / Providers) so nobody can create their own account.

- A user with no role set has full (Admin) access.
- To limit a user, set `app_metadata` on them in Supabase (Authentication > Users > the user > Edit, or SQL):
  - `{"role": "reader", "brgys": ["Barangay A", "Barangay B"]}` - Municipal Subscribers only, limited to those barangays.
  - `{"role": "maint"}` - Water Meter Subscribers and Complaints only.
  - `{"role": "admin"}` - everything.
- When a reader or maintenance user deletes a record, it is NOT deleted. The Admin gets a notification (bell, top-left) and must confirm or reject it.

Role rules are at the top of `js/auth.js` (`ROLES`). The login only hides pages in the browser; to protect the data itself, add Row Level Security on the `app_data` table.

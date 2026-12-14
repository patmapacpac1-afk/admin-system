# Water Meter Subscriber System

Office of the Administrator - Waterworks.

Pages: index.html for Water Meter Subscribers and Complaints, municipal.html for Municipal Subscribers and Register Cards, inventory.html for Inventory.

## Where the data is kept

The data is synced to Supabase, so every computer sees the same records. It is not stored in this repository.

- `js/supabase-sync.js` does the syncing. Each list (subscribers, municipal, complaints, cards, tariff, inventory, notifications) is one row in the Supabase table `app_data`: the `key` column is the list's name (e.g. `wm_subscribers_v1`) and `value` holds the whole list.
- When a page opens, it first loads the latest data from `app_data`. Every save goes to the browser and then to `app_data` a moment later.
- When another computer saves, open pages get the change live and reload.
- Each browser also keeps a copy. If Supabase can't be reached, the page keeps working from that copy and uploads unsent saves the next time it loads.
- The pill in the bottom-right corner shows whether syncing works: green "Synced", red when it doesn't.
- Only the data lists are synced. The Dark Mode choice and the login stay in each browser.

Use the Full Backup button to keep your own copy of the data as well.

## Login and accounts

Login uses Supabase Auth. Open `login.html` and sign in with an email and password. There is no sign-up on the site: accounts are created only in the Supabase dashboard (Authentication > Users > Add user). Turn off "Allow new users to sign up" (Authentication > Sign In / Providers) so nobody can create their own account.

- A user with no role set has full (Admin) access.
- To limit a user, set `app_metadata` on them in Supabase (Authentication > Users > the user > Edit, or SQL):
  - `{"role": "reader", "brgys": ["Barangay A", "Barangay B"]}` - Municipal Subscribers only, limited to those barangays.
  - `{"role": "maint"}` - Water Meter Subscribers and Complaints only.
  - `{"role": "admin"}` - everything.
- When a reader or maintenance user deletes a record, it is NOT deleted. The Admin gets a notification (bell, top-left) and must confirm or reject it.

Role rules are at the top of `js/auth.js` (`ROLES`). The login only hides pages in the browser; it does not protect the data in `app_data`.

**Important:** `js/supabase-sync.js` currently connects to `app_data` with the public (publishable) key only, not with the logged-in user. That key is visible in the page code, so the data is only protected once both of these are done:

1. `supabase-sync.js` sends the logged-in user's login with every request (including the live updates).
2. Row Level Security on `app_data` allows only logged-in users (the `authenticated` role) to read, add and update rows. No one gets delete.

Turning on step 2 before step 1 stops syncing on every computer (the pill turns red). Because each list is one row, these rules can only tell "logged in" from "not logged in": they cannot limit a reader to their barangays.

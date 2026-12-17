# CLAUDE.md

Water Meter Subscriber System for the Office of the Administrator - Waterworks, LGU Mogpog.
A static website: plain HTML, CSS and JavaScript, with Supabase for login. No build step, no package manager, no tests. Open the `.html` files in a browser to see changes.

## Rules

1. **`main` is the live website.** Anything on `main` is what people use.
   - Always work on a separate branch. Make one before the first change (e.g. `git switch -c fix-login-text`).
   - **Never push to `main`, and never merge into `main`, without asking me first.** Pushing a branch other than `main` is fine.
2. **Don't commit `GitHelper.bat` or `setup-github.bat`** unless I ask. If either has changes, leave them out of the commit (`git add` only the files you mean).
3. **Explain things to me in plain words.** Say what changed and what it means for the site, not just the technical name. Keep jargon out, or explain it in a few words when it can't be avoided.

## Pages

| Page | What it is |
|---|---|
| `login.html` | Sign in (Supabase Auth, no sign-up) |
| `index.html` | Water Meter Subscribers, Complaints, Dashboard |
| `municipal.html` | Municipal Subscribers and Register Cards |
| `inventory.html` | Inventory (Admin, Waterworks, Slaughterhouse, Cemetery) |
| `accounts.html` | User accounts |
| `activity.html` | Activity Log (Admin): what the meter readers did in the phone app, and account changes from phones with Undo |

JavaScript is in `js/`. Account changes from the phone app (Supabase table `subscriber_edits`) are applied to the Municipal list and shown in the bell by `js/phone-edits.js`, loaded on every Admin page. Who can see what is set by `ROLES` at the top of `js/auth.js` (roles: admin, reader, maint). Record data is synced to Supabase by `js/supabase-sync.js`: each list is one row in the `app_data` table (`key` = list name, `value` = whole list), with a copy kept in each browser. See `README.md` ("Where the data is kept"). `app_data` is not yet protected by login: the sync uses only the public key. Read the README before changing the sync or the Supabase rules.

## Design: `css/theme.css`

- `css/theme.css` holds the current **"Civic blue"** design (from the clickable mockup, Dec 2026; replaced the maroon "Bright civic"). It is the **last** stylesheet on every page, so it overrides the older CSS files (`style.css`, `dashboard.css`, `extras.css`, etc.).
- The top bar (search, dark mode, bell, Log out), the sidebar icons and the user at the bottom of the sidebar are built by `buildUI()` in `js/auth.js`; sidebar icons are picked from each button's words (`NVI`).
- **Light is the default.** `body.dark` is the dark version, the same design in slate. The Dark Mode button adds the `dark` class to `<body>` and remembers the choice in the browser (`wm_dark`).
- Colors are CSS variables (`--bg`, `--sf`, `--tx`, `--acc`, ...) set for light at the top of the file and again under `body.dark`. Change colors there, not one element at a time.
- Design changes go in `theme.css`. When you change it, check the result in both light and dark mode.
- Keep `theme.css` as the last `<link rel="stylesheet">` on every page, including any new page.
- The theme only applies on screen (`@media screen`), so printing is unchanged.

## Privacy

Backups, exports and `app_data` contain residents' personal data. Never commit them (`.gitignore` already blocks the usual names). Don't add real subscriber data to the repo.

## Housekeeping

- `graphify-out/` is a generated knowledge graph of this repo. It is not part of the website.
- Don't open files in `.claude/completions/`, `.claude/sessions/` or `docs/archive/` unless asked.

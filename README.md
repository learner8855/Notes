# ClientDesk

A single-file web app for consultants who handle client helpdesk tickets and day-to-day client communication in one place.

- **Ticket tracker** – a spreadsheet-style table of helpdesk issues: saved views, Excel-style column filters, sorting, frozen / reorderable / resizable columns, inline editing, custom coloured tags, priority row colours, ageing, a quick-view strip, duplicate detection, bulk actions and CSV export.
- **Communication log** – emails, calls, video calls and physical contact (in-person meetings, site visits, letters / courier), linked to tickets, with follow-up dates you can tick off.
- **Clients** – contacts and an at-a-glance view of each account.
- **Dashboard** – open and overdue tickets, follow-ups due, recent communication, email vs physical contact.
- **Searchable dropdowns** everywhere.
- **Import from your helpdesk** – CSV / Excel export, or live details through a small script (see below).

There is no backend and no build step: everything is in `index.html`.

## Run it

Open `index.html` in a browser. Or serve the folder with any static server:

```bash
python -m http.server 8080      # then open http://localhost:8080
```

Data is stored in the browser's `localStorage` (key `clientdesk.v1`). It is **per browser and per device**, so use **Backup / Import** regularly to download a JSON backup.

The app starts with fictional sample data. Use **Clear sample data & start fresh** on the banner to begin empty.

## Cloud mode (sign-in and cloud storage)

By default data lives in your browser only. To get a login and keep your data in the cloud (so you can use it from any device), connect a free Supabase project: see [SETUP-CLOUD.md](SETUP-CLOUD.md). Until `config.js` is filled in, the app stays in local mode.

## Host it

Any static host works (GitHub Pages, Netlify, an internal web server). With GitHub Pages: *Settings → Pages → Deploy from branch → `main` / root*.

## Getting tickets in

1. **Add IDs** – paste one or many issue IDs in the box at the top of Tickets and press *Add*; then double-click cells to fill in details.
2. **Import a file** – *Backup / Import → CSV or Excel file*. Recognised columns include `id`, `desc`, `reported on`, `reported by`, `project`, `organization`, `category`, `priority`, `assigned to`, `status`, `ServerType`, `Reference IssueID`, `Dev Responsibility`, `Target Delivery Date`, `Zone Patch` and more. Existing IDs are updated; your own tags and remarks are kept. (Reading `.xlsx` loads the SheetJS library from cdnjs the first time.)
3. **Helpdesk grabber** – *Tickets → Get from helpdesk*. It hands you a small script (`tools/helpdesk-grabber.js` is the readable version) to run on your helpdesk page while signed in. It reads each issue page in your own browser session and copies the details to your clipboard; paste them back into ClientDesk. **No helpdesk login, cookie or password is ever stored or sent anywhere.**

The grabber expects a BugTracker.NET-style issue page (`/edit_bug.aspx?id=…` with form ids such as `short_desc`, `project`, `status`). If your helpdesk differs, edit the `val(d, '…')` ids in the script and in the `GRAB` constant in `index.html`.

## Settings worth knowing (Tickets → Settings → Tracker settings)

- *Helpdesk address* – makes numeric Issue IDs link to `…/edit_bug.aspx?id=ID`.
- *My helpdesk username* – drives the "Issue IDs created by others" view.
- Quick-view fields, frozen columns, priority colours, tags, closed-issue handling.

## Privacy

Everything stays in your browser. The only network request the app can make is loading the SheetJS library from cdnjs when you import an `.xlsx` file. The sample data in this repo is fictional; **don't commit real client data** (backups, exports, or edits to the seed data).

## Files

| Path | What it is |
| --- | --- |
| `index.html` | The whole app (HTML, CSS and JavaScript) |
| `tools/helpdesk-grabber.js` | Readable version of the script that reads issue details from your helpdesk |

## License

Add a license of your choice before publishing (for example MIT) if you want others to reuse it.

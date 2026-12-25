# Reading studio permissions

Use a private copy of the Realtime Database rules. Replace `__ADMIN_EMAIL__` with the verified Google admin email. It appears once, in `readerAdmin`. After publishing, sign in and open Analytics once: the site saves the author's account ID there and every other rule checks that ID. Until then nobody has admin access. Keep that copy outside this repository. Back up the database and check for any additional application rules before publishing.

## Username login

1. In the Firebase console open Authentication, then Sign-in method, and enable **Anonymous**.
2. Publish the whole private rules file from this folder.

A reader types a username and gets a Firebase guest account kept in that browser. Usernames and Google logins use the same records and permissions for notes, progress and activity, and look the same in Analytics. A name already in use gets a suffix such as `~2`. Typed names are not verified, so a familiar name is not proof of who it is.

There is no password, so a username login cannot move to another device and is lost after signing out or clearing browser data. **Add Google** links a Google account to the same account ID, which keeps the username, notes, place and activity. If that Google account has already been used here, the reader can switch to it, but the two records are not merged. Until Anonymous is enabled the form asks the reader to use Google.

Enabling Anonymous applies to the entire Firebase project. The separate BLACKWELL site uses the same project, including Firestore. Any rule there that only checks for a signed-in user will also accept guests, so check for that first.

## Progress storage

The live book data is at `readerProgress/<handle>/<book>`. A handle uses the verified Google email prefix. Periods become commas in database keys. The record stores the exact handle and a permanent owner UID. For a duplicate handle, the next account is assigned a suffix such as `~2`. The private `readerProgressKeys/<uid>` lookup keeps the selected key stable across sessions. Never merge records on the basis of matching handles.

After publishing the rules, open the site as the admin to migrate records with verified handles. Unidentified records stay under their old keys until the owner returns. The updated site handles restored sessions and retries if a tab was opened before the rules were published. Tabs running an older site release need to reload.

The rules freeze legacy writes. The client creates the destination and lookup together, checks the destination against the source, and only then removes the old progress entry and retired indexes. A mismatch leaves the source intact for review. The migration is safe to resume. Recordings use `chapters`, explicit line bookmarks use `bookmarks`, and silent reading stays under `reading`. Older combined records remain accessible as saved places.

## Notes

Notes stay in `bookReaderNotes`. Only the original UID and the verified admin can read, edit or delete a note. Reader queries must use `orderByChild('uid')` with `equalTo(user.uid)`. The admin can see all reader positions. Each reader can change only their own saved progress.


## Reader analytics

Publish the whole private Realtime Database rules file. Keep the actual email out of the repository. Refresh open tabs after publishing. Until the features probe succeeds, existing notes and progress use the earlier format. The Analytics link appears only after the verified admin probe for this UID succeeds. The static HTML and JavaScript are public. Reports and identities are protected by database rules. Test access both directly and through navigation.

Use a verified Google account or a username in a chapter to create a sample. Move to a passage and leave it visible for several seconds, then bookmark a line. Keep Analytics open from the author account; it updates by itself, usually within about 20 seconds of continuous reading. The author's own activity is excluded. Optionally set `readerTestAccounts/<uid>` to boolean true via the private console before using a test account. The rules reject activity for that account and the dashboard excludes its saved places and comments. Existing archived totals are anonymous.

The reader appends validated ranges to `readerActivity` with a server timestamp, UID, session, book, chapter, content ID, mode, next-chapter availability and elapsed milliseconds. Text ranges use one-based passage numbers. Audio ranges use recording milliseconds. Each visit to a chapter starts a session. A return after 30 idle minutes starts another. Time overlap within one account is counted once, with audio taking precedence. Browser observations are estimates and a client can misreport its own activity. Notes stay in the original notes system. No history is inferred from older positions.

The catalog uses the chapter layout. Give future chapters a `released_at` front matter value in ISO 8601 with timezone. When a chapter was unavailable at the time of a start and its release is unknown, that reader stays pending. The first observed start in the selected period sets the seven-day window. Readers reaching the latest ending count as caught up.

## Retention and checks

The read-only dashboard stays subscribed to the database and redraws when activity, notes or saved places change. A hidden tab catches up when reopened. It offers 7, 30, 60 and 90 days plus All time. It defaults to 30 days. All time loads the remaining detailed activity, current notes from all dates and archived daily totals. Only reading and listening times can include the anonymous daily summaries. The verified admin's Library visit runs maintenance at most once per day per browser. Complete Chicago days older than 90 days are summarized under `readerDaily/<date>/<book>` with active reader count, reading and listening milliseconds. The daily write and removal of its raw events are atomic. Saved positions and notes are unaffected. Details can persist longer between visits.

For unattended retention, run `node scripts/archive-reader-activity.mjs` daily on a trusted host with Node 22.12 or newer, firebase-admin installed, application default credentials for the project and BOOKS_DATABASE_URL set to the correct database URL. Never put service credentials in this repository or the browser. The normal admin visit works without that runner.

Run `node scripts/test-reader-analytics.mjs` to test metrics and archiving. With a disposable local Realtime Database emulator on port 9123, run `python scripts/test-analytics-rules.py`. This resets only the local demo-books namespace and uses invented users.

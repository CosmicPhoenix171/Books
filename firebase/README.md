# Reading studio permissions

Use a private copy of the Realtime Database rules with every occurrence of `__ADMIN_EMAIL__` replaced with the verified Google admin email. Keep that copy outside this repository. Back up the database and check for any additional application rules before publishing.

## Progress storage

The live book data is at `readerProgress/<handle>/<book>`. A handle uses the verified Google email prefix. Periods become commas in database keys. The record stores the exact handle and a permanent owner UID. For a duplicate handle, the next account is assigned a suffix such as `~2`. The private `readerProgressKeys/<uid>` lookup keeps the selected key stable across sessions. Never merge records on the basis of matching handles.

After publishing the rules, open the site as the admin to migrate records with verified handles. Unidentified records stay under their old keys until the owner returns. The updated site handles restored sessions and retries if a tab was opened before the rules were published. Tabs running an older site release need to reload.

The rules freeze legacy writes. The client creates the destination and lookup together, checks the destination against the source, and only then removes the old progress entry and retired indexes. A mismatch leaves the source intact for review. The migration is safe to resume. Bookmarks and audio remain under `chapters`. Silent reading stays under `reading`.

## Notes

Notes stay in `bookReaderNotes`. Only the original UID and the verified admin can read, edit or delete a note. Reader queries must use `orderByChild('uid')` with `equalTo(user.uid)`. The admin can see all reader positions. Each reader can change only their own saved progress.

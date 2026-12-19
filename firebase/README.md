# Reading studio permissions

The rules file is a template for Firebase Realtime Database. Replace every occurrence of `__ADMIN_EMAIL__` with the verified Google sign-in address in a private copy before publishing. Keep the configured copy outside the public repository. Check for any additional database branches in use before replacing live rules.

Google account IDs keep note ownership and bookmarks stable. The admin can read all recorded positions and manage notes. Each reader can manage their own notes and progress. Reader note queries must use `orderByChild('uid')` with `equalTo(user.uid)`.

The site uses the part before @ as the display label. It writes the verified label to `readerProgress/<uid>/handle` and adds a lookup under `readersByName/<label>/<uid>` on authenticated site visits, including restored Google sessions. Periods in directory keys become commas. The value preserves the original label. The UID distinguishes duplicate labels. The admin can browse `readerProgressByName/<label>/<uid>/<book>` in Firebase. This view copies only saved positions and the verified handle. The original records under `readerProgress/<uid>` remain the source for bookmarks and account ownership. The rules check copied fields against those records.

When an admin opens a chapter, the site fills in the named view for readers who already have a saved handle. Older accounts without a verified handle appear when their signed-in browser next loads the updated site. A tab that predates this feature needs a refresh or navigation. The updated client retries failed writes after reconnecting or a rules change.

Silent reading updates `reading/<chapter>` separately from the saved bookmark and playback state in `chapters/<chapter>`. The admin panel displays the newer recorded passage for each reader in the current chapter.

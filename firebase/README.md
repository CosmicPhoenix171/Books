# Reading studio permissions

The rules file is a template for Firebase Realtime Database. Replace every occurrence of `__ADMIN_EMAIL__` with the verified Google sign-in address in a private copy before publishing. Keep the configured copy outside the public repository. Check for any additional database branches in use before replacing live rules.

Google account IDs keep note ownership and bookmarks stable. The admin can read all recorded positions and manage notes. Each reader can manage their own notes and progress. Reader note queries must use `orderByChild('uid')` with `equalTo(user.uid)`.

The site uses the part before @ as the display label. It writes the verified label to `readerProgress/<uid>/handle` and adds a lookup under `readersByName/<label>/<uid>` on authenticated chapter visits. Periods in directory keys become commas. The value preserves the original label. The UID distinguishes duplicate labels. Older records show a short ID until the reader returns.

Silent reading updates `reading/<chapter>` separately from the saved bookmark and playback state in `chapters/<chapter>`. The admin panel displays the newer recorded passage for each reader in the current chapter.

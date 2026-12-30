# Our Little World

A small, dark-themed, two-person chat website using vanilla HTML/CSS/JS and Supabase.

## 1. Create the Supabase backend

1. Create a project at https://supabase.com/.
2. Open **SQL Editor**, create a new query, paste all of `supabase/schema.sql`, and run it.
3. Open **Authentication → Providers** and enable **Anonymous Sign-Ins**.
4. Open **Project Settings → API** and copy the Project URL and anon/public key.
5. In `app.js`, replace:
   - `YOUR_SUPABASE_URL`
   - `YOUR_SUPABASE_ANON_KEY`

The anon/public key is intended for browser use. Never put a `service_role` or secret key in frontend code.

## 2. Test locally

Because `app.js` uses JavaScript modules, serve the folder through a local static server (not by double-clicking `index.html`). For example, from this folder run:

```bash
python -m http.server 8000
```

Then open http://localhost:8000.

## 3. Create the room

1. Person A opens the site, enters a nickname, and creates a long unique room code.
2. Person A shares that code privately with Person B.
3. Person B opens the same site, selects **Join room**, enters a nickname and the exact same code.
4. Both can now exchange real-time text messages.

Use a random code of 16+ characters, not a guessable phrase. The app stores a salted hash of the room code, not the code itself.

## 4. Deploy with GitHub + Netlify

1. Create a new GitHub repository.
2. Upload `index.html`, `styles.css`, `app.js`, `README.md`, and the `supabase` folder to the repository root.
3. In Netlify, choose **Add new site → Import an existing project**.
4. Connect GitHub and select the repository.
5. Build command: leave blank. Publish directory: `.` (the repository root).
6. Deploy. Netlify will provide a public HTTPS URL.
7. Open the URL on both phones and follow the create/join steps above.

## Security and limitations

- This starter uses Supabase anonymous authentication. Each browser gets its own anonymous user identity; clearing browser data or switching browsers creates a new identity.
- Anyone who obtains the room code can join. Share it only with the intended person. This is room-code access, not end-to-end encryption.
- Messages are protected by database row-level security and only room members can read or send in that room.
- This starter is text-only. It does not yet include image/video uploads, voice notes, typing indicators, read receipts, push notifications, or account recovery.
- For stronger long-term identity, replace anonymous sign-in with verified accounts. Do not store private or highly sensitive information in this starter.

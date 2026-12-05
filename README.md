# Just For You ✨

A cute, low-pressure surprise site built with React, Vite, TypeScript, Express, Supabase and an installable-app-friendly layout.

## Run locally

1. Copy `server/.env.example` to `server/.env` and set `ALLOWED_NAMES`, `PROFILE_RULES`, `JWT_SECRET`, `SUPABASE_URL`, and `SUPABASE_SERVICE_ROLE_KEY`.
2. Install from the repository root with `npm install`.
3. Start the server with `npm run dev --workspace server`.
4. Start the client with `npm run dev --workspace client`.

Run the SQL in `supabase/schema.sql` in the Supabase SQL editor before using the unlock and message endpoints. If the server reports `Could not find the table 'public.unlock_logs'`, the SQL has not been run in this project yet. The service-role key is server-only; the client may use only the publishable key.

Unlocks request browser-native high-accuracy location for GPS accuracy testing while the unlock request proceeds independently. The browser controls its own permission prompt; if the visitor declines, the browser is unsupported, or a fix is not available within 20 seconds, unlocking still succeeds and the location columns remain null. A successful fix is attached to its matching unlock log. Coordinates, reported accuracy, optional altitude, and the browser position timestamp are stored in `public.unlock_logs`. Location requires HTTPS in production (localhost is allowed by browsers). Apply `supabase/schema.sql` to add the `event_id` correlation column and GPS fields before deploying the server update.

## Media and music configuration

- Copy `client/.env.example` to `client/.env`.
- Create a **private** Supabase Storage bucket matching `VITE_SUPABASE_STORAGE_BUCKET`. The Express server protects gallery/video paths with the JWT cookie and returns short-lived signed URLs; do not make this bucket public.
- Put gallery filenames in `client/src/content/config.ts` under `gallery`.
- To upload pictures: Supabase Dashboard -> Storage -> create `surprise-media` -> Upload files. The current config expects `her-image-01.jpg` and `her-image-02.jpg` in the bucket root.
- To upload videos: use the same private bucket and upload `.mp4` files. Videos are discovered from the signed, profile-filtered media response and render muted, autoplaying, looping, and inline.
- Update `client/src/content/config.ts` if you use folders such as `gallery/her-image-01.jpg` or `videos/moment-01.mp4`.
- Focus mode contains pre-added local/royalty-free tracks with title, artist, duration, thumbnail, and `audioSrc`. Replace those files and metadata in `client/src/content/config.ts`.
- Replace `audio/bg-music.wav`, `audio/focus-rain.wav`, and `audio/focus-lofi.wav` with your own royalty-free files when ready.


## Personalize before sharing

1. Replace `displayName` in `client/src/content/config.ts`.
2. Add her real compliments.
3. Replace the three gallery placeholders with your Supabase Storage media paths.
4. Replace the included gentle placeholder at `client/public/audio/bg-music.wav` with your own royalty-free track (or update the playlist source).
5. Choose a theme from `careThemes` in `client/src/content/config.ts` (`default`, `exam`, `birthday`, `missing_you`, or `celebration`), then assign its ID in `PROFILE_RULES`.
6. Add your own captions.
7. Expand the wish messages.
8. Configure `PROFILE_RULES` server-side. Example: `[{\"names\":[\"Prerona\"],\"id\":\"prerona\",\"themeId\":\"missing_you\",\"mediaPrefix\":\"prerona\"},{\"names\":[\"Bageesha\"],\"id\":\"bageesha\",\"themeId\":\"birthday\",\"mediaPrefix\":\"bageesha\"},{\"names\":[\"Your Name\"],\"id\":\"owner\",\"themeId\":\"default\",\"owner\":true}]`. Upload each recipient's media beneath its matching prefix (`prerona/...`, `bageesha/...`). Owner profiles receive all media.
9. Add Resend credentials and verify the sender domain. Unlock emails are skipped in development by default; set `SEND_UNLOCK_EMAILS_IN_DEV=true` on the server to send them during local testing.
10. Set a production `CLIENT_URL`, `JWT_SECRET`, Supabase project credentials, `SUPABASE_STORAGE_BUCKET`, and `MY_NAME` (the name used in email greetings/sign-offs).
11. In Resend, verify the domain used by `MAIL_FROM`. A personal address such as Outlook/Gmail may be rejected; use a verified domain address, for example `Just For You <hello@your-verified-domain.com>`. The server logs the Resend message ID for both unlock and postbox emails.

## Free hosting recommendation

Use **Vercel for the client and an Oracle Cloud VM for the Express server**, with Supabase for database and private storage. The Vercel rewrite in `client/vercel.json` sends `/api/*` to `https://api.stylnode.in:8443`. For local Vite development, `/api/*` is proxied to the local Express server at `http://localhost:4000` by default; set `VITE_API_PROXY_TARGET=https://api.stylnode.in:8443` in `client/.env` when you want to test against Oracle instead. Leave `VITE_API_URL` empty to use the proxy. Set `CLIENT_URL` on the server to the deployed client URL, and keep the server-only Supabase service-role key only on the VM.

The server exposes a public `GET /api/health` endpoint for health checks and uptime-monitoring cron jobs. It returns HTTP 200 with a small JSON response and does not require the unlock cookie.

Cloudflare Pages is good for the client, but it does not run this Express server. Choose Cloudflare Pages only after moving the API to Supabase Edge Functions or another serverless runtime.

## Assumptions

- “Sunshine” is a warm placeholder and is not intended to be the final name.
- The initial pass keeps the experience lightweight and dependency-safe while establishing all major content sections and API contracts.
- Protected media, full game persistence, and production PWA caching can be layered onto the existing authenticated API without changing the visual structure.

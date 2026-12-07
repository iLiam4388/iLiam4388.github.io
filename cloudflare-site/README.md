# Parallel Cloudflare Pages migration

GitHub remains the source of truth and GitHub Pages remains the primary public site until explicitly approved for cutover.

## Initial Pages project
- Connect GitHub repository `iLiam4388/iLiam4388.github.io`.
- Production branch: `main`.
- Framework preset: None.
- Root directory: `cloudflare-site` (isolates existing Firebase Functions from Pages Functions).
- Build command: `python3 build.py`.
- Build output directory: `dist`.

The build copies tracked frontend assets only. Firebase Functions, Firestore rules, payments-server, development tools and GitHub workflows are excluded from Cloudflare deployment. No migration of data or credentials.

## Before announcing the parallel address
1. Confirm Pages build succeeds and test static pages, gallery, downloads and games.
2. Add exact Cloudflare project hostname in Firebase Authentication authorized domains; test sign-in, community, public chat, direct messages and shared coin balances.
3. Test calls, service worker registration, browser-local downloads and preferences. Origin-specific IndexedDB/localStorage does not transfer automatically.
4. Payments: Render sandbox and live servers currently allow only the existing GitHub origin. Keep live checkout on existing site until exact new origin allowlist, redirects and Stripe integration are reviewed and tested in sandbox. Do not weaken origin checks.
5. Verify all links and hidden games on new host. Keep original URL active; no redirects or DNS changes before approval.

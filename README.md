# SpareLab CMS

The single SpareLab admin can sign in, edit the homepage, save a private draft and publish it directly.
The public site uses GET /api/v1/public/pages/home. Before the first publication it receives 404 and uses bundled content.

## Setup

Use Node 24 and PostgreSQL. Install with `npm ci`. Copy .env.example to .env locally. Set DATABASE_URL, SITE_ORIGIN and a random JWT_SECRET of at least 32 characters.
On a fresh installation set BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD (12 to 256 characters). Run `node db/migrate.js`. Remove the bootstrap credentials after successful setup. Start locally with `node --env-file=.env index.js`.

Development defaults to `http://localhost:3000`. With `NODE_ENV=production`, the backend uses `RENDER_EXTERNAL_URL` as its site origin and falls back to `SITE_ORIGIN` if unavailable. For Render use `node db/migrate.js && node index.js` as the start command. Open /admin on the frontend. Set ADMIN_ORIGINS to include its exact origin. Run node db/migrate.js before starting the updated API to add the session refresh hash (migration 3). Access JWTs last 15 minutes. POST /api/v1/auth/refresh rotates a single-use HttpOnly cookie and returns a new JWT. Sessions expire after seven idle days or 30 days total. Use HTTPS in production. Refreshing discards unsaved edits.

## Upgrade

The migration preserves existing drafts and published content. One active legacy super-admin is selected automatically. If there are several, set BOOTSTRAP_ADMIN_EMAIL to the exact address of the intended active super-admin. With no eligible account, configure a new email and password. Existing credentials are never overwritten. Old sessions are revoked. Legacy role and review tables are left in place for historical records and are not used for runtime authorization.

## Landing page customization

Run the CMS on port 4000 with `SITE_ORIGIN=http://localhost:3000`. Run `npm run dev` in `sparelab-landing-page`. For a production build set `NEXT_PUBLIC_CMS_URL` to the public HTTPS backend origin before building Next.js and set `SITE_ORIGIN` to the deployed frontend origin. Without a build-time CMS URL, production uses bundled content.

Open the backend at /admin/ and select a section. Save the draft before publishing. The public Next.js site fetches the published snapshot on load. Refresh to see changes. The API accepts the entire landing document. See API-TESTING.md for the request sequence.

- Set `landing.layout.sections` to an ordered list of visible sections. Omit a section to hide it without deleting its data. Use each name at most once and keep at least one. Available names are `navigation`, `hero`, `network`, `trust`, `search`, `products`, `oe-promise`, `workflow`, `telemetry`, `categories`, `footer` and `backToTop`.
- Edit `landing.layout` fields ending in `Href` for button destinations. Each item in `landing.categories.categories` has its own `href`. Update links if you hide their target section.
- Edit `landing.site` for branding, loading and theme labels. Edit the top-level `seo.title` and `seo.description` for browser metadata. Static HTML initially uses bundled metadata.
- Edit `landing.hero` for the headline, benefits and button text. Vehicle badges use `landing["vehicle-categories"].categories`. The vehicle model and animation remain frontend assets.
- Update both `image` and `webpImage` on product cards. Browsers with WebP support prefer the latter.

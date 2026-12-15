# SpareLab CMS

The backend serves the landing page as one versioned document. The Next.js components own the layout, styling and interactions. The initial draft uses a snapshot of the 14 JSON files in sparelab-landing-page/data, stored in db/landing.json. No frontend checkout is needed at runtime.

## Local development

Use Node 24.24 or the version in .nvmrc. Node runs the TypeScript files directly. The remaining Express modules use CommonJS. From the backend directory run `npm ci` and `npm test`. Tests use a disposable PGlite database.

For a persistent server, create a PostgreSQL database owned by the CMS user. Copy .env.example to .env and set DATABASE_URL, SITE_ORIGIN and a random JWT_SECRET of at least 32 characters. To create the first administrator, set BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD (12 or more characters). Run `node db/migrate.js`, remove the bootstrap credentials from .env and run `node --env-file=.env index.js`. The example uses port 4000 for Express and 3000 for Next.js.

## Editor contract

All paths below start with /api/v1. Sign in using POST /auth/login with email and password from the configured site origin. Send the returned data.accessToken as a Bearer token on /content requests. Use credentials: "include" for login, refresh and logout when using cookies across ports.

1. GET /content/home returns data.id. Use /content/pages/{id} as the base path for the following page operations.
2. GET /draft returns data.content and data.revision. Keep the ETag response header, including its quotes. If an older home has no landing property, GET /content/home/template returns a starter document. Merge its landing field into the draft without overwriting existing work.
3. Render the same Next.js components with data.content.landing. Edit fields such as landing.hero.title or landing.products.products[0].price. Use bracket notation for landing["oe-promise"] and landing["vehicle-categories"]. Product image fields accept site paths or HTTPS URLs. File uploads are separate and unavailable.
4. PUT /draft with the entire edited content object and If-Match set to the last ETag. A 412 means someone changed the draft. Reload and reconcile edits. GET /preview returns the saved draft for authenticated preview.
5. POST /submit and have a different reviewer POST /approve. Both take {"expectedRevision":2} with the actual saved revision. POST /publish with that revision and a unique Idempotency-Key header. Reuse the key only for retries of the same publication. An authorized administrator can explicitly override review with override set to true and a nonempty reason.

## Public page

GET /api/v1/public/pages/home returns data.landing with the published snapshot. It returns 404 before the first publication or after unpublishing. The Next.js homepage fetches this endpoint on load and keeps bundled content if there is no publication or the API is unavailable. Reload to see a new publication. Do not ship admin credentials or draft tokens to visitors.

The landing document includes its own navigation and site fields. The standalone navigation and settings APIs remain separate. Snapshots are independent of later frontend file changes.

## Landing page customization

Run the CMS on port 4000 with `SITE_ORIGIN=http://localhost:3000`. Run `npm run dev` in `sparelab-landing-page`. For a production build set `NEXT_PUBLIC_CMS_URL` to the public HTTPS backend origin before building Next.js and set `SITE_ORIGIN` to the deployed frontend origin. Without a build-time CMS URL, production uses bundled content.

Use the existing home draft, review and publish flow. The draft and preview responses include layout defaults for old snapshots. Keep the complete draft when saving. Use `GET /api/v1/content/home/template` to see all available fields.

- Set `landing.layout.sections` to an ordered list of visible sections. Omit a section to hide it without deleting its data. Use each name at most once and keep at least one. Available names are `navigation`, `hero`, `network`, `trust`, `search`, `products`, `oe-promise`, `workflow`, `telemetry`, `categories`, `footer` and `backToTop`.
- Edit `landing.layout` fields ending in `Href` for button destinations. Each item in `landing.categories.categories` has its own `href`. Update links if you hide their target section.
- Edit `landing.site` for branding, loading and theme labels. Edit the top-level `seo.title` and `seo.description` for browser metadata. Static HTML initially uses bundled metadata.
- Edit `landing.hero` for the headline, benefits and button text. Vehicle badges use `landing["vehicle-categories"].categories`. The vehicle model and animation remain frontend assets.
- Update both `image` and `webpImage` on product cards. Browsers with WebP support prefer the latter.

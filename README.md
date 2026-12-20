# DG Tours website

Public website, booking requests and an admin page.

```bash
npm install
npm start
```

- Website: http://localhost:3100
- Admin: http://localhost:3100/admin (any username, password is ADMIN_PASSWORD in .env)
- Tests: `npm test`

## Where things are
- Tours, prices, closed dates, contact details: edit in Admin. Saved to `data/settings.json`. Starting values are in `config/site.json`.
- Private Transportation page: `lib/transport.js`. Each ride has a "Type of ride" (Admin > Tour options) that decides which pickup, drop-off and flight questions customers get.
- Devon's original price sheet: `docs/price-sheet-2026-12-20.json`
- Home page text (FAQ, guide, cruise section): `lib/home.js`. Header and footer: `lib/layout.js`. Tour and booking pages: `lib/pages.js`
- Colours and layout: `public/css/site.css`
- Map positions: `lib/island.js` (shapes in `lib/island-shape.json`). Keep the OpenStreetMap credit under the map; its licence requires it

## Before launch
- Tour photos: Admin > Tour options > Upload a photo. Uploads are kept in `data/photos` (or in Redis on Vercel). The photos that came with the site are in `public/images` and listed in `config/photos.json`.
- Replace every placeholder: Admin marks them "Has placeholders".
- Add the SMTP settings in `.env` so emails are sent.
- Hosting on Vercel needs an Upstash Redis database to keep bookings.

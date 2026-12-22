# Duitrail (working name)

Spending tracker fed by iPhone notification and SMS automations. Next.js + Postgres.

## Run on your computer
    npm install
    npm test
    npm run dev          # http://localhost:3000, embedded database in .data/

## Deploy to Vercel
Deploys are done by GitHub Actions only (`.github/workflows/deploy.yml`); Vercel's own Git builds are switched off in `vercel.json`, so there are no preview deployments.
- Merging to `main` runs tests, builds and deploys to **production** (https://duitrail.khaw.cc), waits until it is live, then deletes every older deployment.
- Pull requests only run tests (`ci.yml`).
- GitHub `production` environment secrets: `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`, `VERCEL_TEAM_ID`, `VERCEL_TOKEN`.
- Vercel project env: `DATABASE_URL` (Neon, set by the Marketplace integration) and `SIGNUP_CODE` (a long random phrase; sign-up stays closed without it). Tables are created on first request.
- Sign up, open **Connect phone**, create a key, set up the automations.

If you protect the project with Vercel Authentication, the iPhone cannot reach the API on that URL. Use the production domain.

## Design and screens
Orange theme (#ff7a1a, #ff9e00, #ffce00, #111827 ink, #00bcd4 accent) with Apple-style navigation: frosted top bar, bottom tab bar on phones, large titles, 44px touch targets, light and dark mode. Layouts are fluid from 320px (folded phone cover screens) through unfolded foldables and tablets to wide desktops. Screenshots of every size are in `docs/screenshots/` (sample data). The landing page says plainly that Duitrail is iPhone only (iOS Shortcuts and Automation).

## Rename
Change `APP_NAME` in `lib/config.ts` (and the title of this file).

## API
`POST /api/v1/ingest` with header `Authorization: Bearer <your key>`.
The key identifies the user, so everyone shares one URL and has their own credential.

    { "source": "tng", "title": "Payment", "body": "You have paid RM0.90 for ..." }
    { "source": "uob", "body": "RM0 UOB: DuitNow QR was made ..." }
    { "source": "boost", "amount": "12.50", "merchant": "..." }

Text with "Balance as at <date> = RM<before> - RM<amount> <label> = RM<after>" lines is logged to the Household fund page instead, with each sum checked.

Reply: `{ "ok": true, "status": "saved|points|duplicate|ignored|unrecognised", "message": "..." }`

## Add a bank or wallet
Add a `Parser` to `PARSERS` in `lib/parsers.ts` and a test with real sample messages in `tests/`.

## Known limits
- If the phone is offline when an alert arrives, that send is lost. Add it by hand, or paste it under Connect phone > Try a message.
- Two identical payments with no reference number within two minutes are treated as one.
- No password reset or account deletion screen yet.
- The same purchase reported by two sources (for example a bank alert and a wallet alert) is counted twice. Mark one as a transfer.

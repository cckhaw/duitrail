# iPhone automations

Create a key first (Connect phone). Replace YOUR-DOMAIN and YOUR-KEY.

## A. Touch 'n Go eWallet (iOS 27 or later)
1. Trigger: **When I receive a notification from** TNG eWallet. No filter. Run immediately.
2. Delete your existing Match, If and Show Alert actions.
3. **Get Contents of URL**: `https://YOUR-DOMAIN/api/v1/ingest`
   - Method: POST
   - Header: `Authorization` = `Bearer YOUR-KEY`
   - Request Body: JSON, three Text fields: `source` = `tng`, `title` = Shortcut Input > Title, `body` = Shortcut Input > Body
4. While testing only: **Get Dictionary Value** `message` from Contents of URL, then **Show Notification**.

## B. UOB SMS
1. Trigger: **Message**. Message Contains: `was made fr yr`. Run immediately.
2. Same Get Contents of URL, with JSON fields `source` = `uob`, `body` = Shortcut Input.

If UOB uses different wording for some payments (cards, for example), add a second automation with a phrase from that message.
Do not use a filter as broad as `UOB`, which could forward one-time codes.

## Check
Make one small payment, then look at Overview. If nothing shows, check "Last used" beside your key:
never used means the automation did not run or the URL or header is wrong; used means look in Inbox.

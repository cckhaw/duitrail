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

## C. Household fund updates (shared from WhatsApp)
iOS cannot run an automation when a WhatsApp message arrives, so this one is a share-sheet shortcut you tap.
Any text with "Balance as at" lines goes to the Household fund page instead of Transactions.
Share the whole message every time: lines already recorded are only counted once, and a corrected date or balance updates the old entry.

1. Shortcuts > **+** > name it **Log household fund**. Open its settings (i), turn on **Show in Share Sheet**, set input to **Text**, and set "If there's no input" to **Get Clipboard**.
2. **Get Contents of URL**: `https://YOUR-DOMAIN/api/v1/ingest`, Method POST, Header `Authorization` = `Bearer YOUR-KEY`, Request Body **File** = Shortcut Input.
3. **Get Dictionary Value** `message` from Contents of URL, then **Show Notification** with Dictionary Value. It tells you how many lines were new, the balance, and any sum that does not add up.

To use it: in WhatsApp, long-press the message > **Copy**, then run the shortcut (or long-press > **Forward** > the Share button > Log household fund).

To correct an entry, open Household fund in the portal, tap **Edit** on the entry and fix the line. Your corrections and removals stay as they are when a later message repeats that line.

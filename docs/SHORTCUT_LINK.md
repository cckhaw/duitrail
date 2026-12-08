# Publishing the one-tap Duitrail shortcut

Apple only imports shortcuts that are signed, and signing happens when you share from the Shortcuts app.
So the shortcut is built once on an iPhone, shared as an iCloud link, and that link goes in `SHORTCUT_URL`.
Everyone then installs it with one tap and pastes their own key.

## Build it once (about 5 minutes)
1. Shortcuts > **+** > name it **Duitrail**. Open its settings (i) and turn on **Receive** input from Share Sheet, Quick Actions and Automation.
2. Add **Get Contents of URL**
   - URL: `https://duitrail.khaw.cc/api/v1/ingest`
   - Method **POST**
   - Header `Authorization` = `Bearer ` followed by the text **YOUR KEY HERE**
   - Request Body **File**, value **Shortcut Input**. (The server accepts the message as plain text and works out whether it is Touch 'n Go or UOB.)
3. Optional: add **Show Notification** with the response while testing.
4. Share the shortcut (Share > **Copy iCloud Link**). In the sharing options, tap **Setup** and add an **Import Question** that fills the key text, for example "Paste your Duitrail key". The header value is `Bearer ` followed by that answer, so users paste only the key.
5. Set the link in Vercel (Project > Settings > Environment Variables) as `SHORTCUT_URL`, for Production, and deploy.
   The Connect page then shows an **Add to Shortcuts** button.

## Then, per person
Two automations, each with one action, **Run Shortcut: Duitrail**:
- **When I receive a notification from** TNG eWallet, run immediately.
- **Message** contains `was made fr yr`, run immediately.

Pass the notification or message through as the shortcut's input. For Touch 'n Go on iOS 27, if plain input arrives without the body text, use the manual JSON setup in `docs/IOS_SETUP.md`.

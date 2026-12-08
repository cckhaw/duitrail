# Other banks and wallets (researched 8 Dec 2026)

| App | Likely route | Status of evidence | Needed from you |
|---|---|---|---|
| Maybank (MAE) | App notification automation | Maybank documents push notifications for QR payments and has moved several alerts from SMS to MAE | One real payment notification |
| Public Bank (PB engage / MyPB) | App notification automation | PB engage lists push alerts; exact payment wording not found | One real alert (push or SMS) |
| Boost | App notification; manual share of e-receipt as fallback | Wallet payment push wording not found | One real notification |
| ShopeePay | App notification from Shopee | Not confirmed | One real notification |
| GrabPay | App notification; or Grab's daily email / downloadable statement (up to 300 transactions, 6 months) | Statement options documented by Grab | One notification, or a statement for an importer |
| Apple Pay cards | Shortcuts "Transaction" (Wallet) automation sending amount + merchant | Existing Shortcuts trigger, not tested here | Nothing: use the amount/merchant form of the API |

## Collecting samples without extra work
Set up the same automation as TnG for the app, with `source` = `maybank`, `publicbank`, `boost`, `shopeepay` or `grabpay`.
Nothing is counted until a parser exists; the messages wait in **Inbox**, ready to be turned into a parser and tests.
Only do this for payment apps, and filter out login or code notifications.

Not recommended: asking for bank logins or scraping banking sites.

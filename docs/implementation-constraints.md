# Sandbox behaviour and limits

The [interactive contract](https://paysplit-be-dev-14573850302.europe-west1.run.app/docs) describes requests in more detail than many successful responses. On 17 December 2026 the public health check returned an object, countries returned six items with dial codes, currency and identity methods, and categories returned eleven records with stable IDs. Authenticated data shapes and provider outcomes still require live validation. Treat missing values as unavailable.

| Area | Behaviour and remaining limit |
| --- | --- |
| Registration | Email verification precedes password creation. An incomplete login already sends a code. The app avoids an extra resend. The documented password reset uses email and new password after code verification. |
| Session | Remembered login requests a longer lifetime. Cold restoration requires a known expiry. There is no documented refresh operation. Online sign-out revokes all sessions for the account. Device enumeration and biometric unlock are unavailable in this client. |
| Verification | The server supplies country methods and the current step. A successful document upload alone cannot enable transfers. Approval and an active salary account are checked separately. |
| Income | Paydays are estimates in Lagos. A short month uses its last day and leaves the stored preference unchanged. No local calendar event moves money. The amount editor targets NGN in kobo. |
| Destinations | Wallets use a category and an accent colour. A nullable goal is supported. Deleting a destination removes its linked rule. The server resolves beneficiary names. |
| Rule order | The API accepts priority 1–100. The editor creates priorities 1–10 and preserves higher existing values. Server order resolves ties. Paused rules are server records. A draft belongs to this device. |
| Projection | Fixed values travel in kobo and percentages in percent units. The rule summary describes monthly allocation. Run Now refers to the current balance. Rounding and the base used for each rule are unverified, so the review lists instructions and history shows server outcomes. |
| Money movement | A review refreshes data before confirmation. No documented idempotency key or preview operation was found. An ambiguous submission leaves a local block and requires reconciliation. The client cannot guarantee exactly-once execution. No advance fee quote is available. |
| History | Filters use inclusive Lagos dates. CSV export is capped at 5,000 rows. Narrow the period if the limit is reached. A statement PDF is a locally formatted copy of paginated transactions, gated on matching counts, references, NGN and signed amounts. A receipt requires a successful transaction. PDF layout and sharing need device verification. |
| Notifications | The API supports an unread filter. The Read tab shows confirmed reads on the current page and keeps paging available even when none match. Preferences cover email, push and SMS. Only email delivery is documented. |

The review picker currently reads up to 100 destinations and rules at a time. Run review stops at a full page of active rules to avoid presenting a truncated set. The app does not expose account administration, salary simulation or external wallet withdrawals.

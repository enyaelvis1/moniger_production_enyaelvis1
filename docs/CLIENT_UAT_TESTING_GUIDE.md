# Client UAT Testing Guide

Last updated: 2027-01-01

## Purpose

Use this guide to test what has already been implemented in Moniger so far.

This is a client-facing user acceptance testing guide for the current release candidate:

- Release: `v0.1.0-rc.4`
- Focus: implemented product improvements, admin tools, payment flow hardening, and security-related UX fixes

## Before You Start

Please test with these account types where possible:

- `Platform admin`
- `Workspace owner` or `subscriber`
- `Non-admin user` for access-control checks

Recommended test order:

1. Authentication and session behavior
2. Customer and vendor data management
3. Bills and payments
4. Admin tools and controls
5. Subscription and payment confirmation flows

## Important Notes

- Production Paystack Live invoice processing and an active Live Growth subscription were observed on 2027-01-01. This does not complete the hosted Growth and Business checkout, renewal, or subscription-record verification.
- Paystack Test mode still contains legacy subscriptions at NGN 29,000 and NGN 89,000. Confirm the selected dashboard mode before testing or acting on a subscription. See `docs/tracking/PRODUCTION_BILLING_RECONCILIATION_CHECKLIST.md`.
- `Mark as Paid` for bills currently marks the bill paid immediately inside Moniger and creates the related payment record. It does **not** yet send an automated vendor bank transfer.
- Complete the remaining live subscription and receipt verification using the approved UAT procedure. Avoid creating an unintended recurring enrollment or making a charge solely for this checklist.

## 1. Authentication And Session Behavior

### 1.1 Login and admin access

Test steps:

1. Sign in as a platform admin.
2. Open `/admin`.
3. Visit `Users`, `Payments`, `Businesses`, and `Settings`.
4. Sign out.
5. Sign in as a normal non-admin user.
6. Try to open `/admin`.

Expected result:

- Admin users can access admin pages.
- Non-admin users are blocked from admin pages.

### 1.2 Email confirmation OTP

Test steps:

1. Begin registration, choose Starter, Growth, and Business in turn, and confirm each selection advances directly to workspace details.
2. Use Back to return to plan selection, choose the intended plan, and confirm the selected plan remains reflected in the signup flow.
3. On the account details step, open Terms of Use and Privacy Policy. Confirm each opens in a scrollable dialog, then close it and verify the registration values remain in place without restarting signup.
4. Register a new Starter account with an inbox you can access.
5. Confirm the signup completion page shows an email code field without asking you to go to the login page.
6. Refresh the signup completion page and confirm the code field and email address are still shown.
7. Open the Moniger confirmation email, select and copy the six-digit code, and confirm the confirmation link remains available as a fallback.
8. Enter an incorrect code and confirm the app stays on the signup page with a safe error.
9. Enter the correct code and confirm the account continues to its requested destination (or the existing MFA step, if enabled).
10. For an older unconfirmed account, sign in with the correct password to reach the login OTP fallback, then request a new code; confirm a second resend is disabled for 60 seconds and Supabase also enforces the project rate limit.

Expected result:

- A valid password for an unconfirmed account does not open the workspace before email verification.
- The user sees a clear inbox prompt and can enter the six-digit code on the signup success page.
- Refreshing the same tab preserves the pending verification page and its resend cooldown without storing passwords or OTP values.
- The login page offers the six-digit verification step for existing unconfirmed accounts.
- An email belonging to an unconfirmed account is not reported as already taken; signup can continue to email verification. Confirmed accounts remain protected against duplicate registration.
- A successful code confirms the email and starts the normal authenticated flow, including MFA when configured.
- Resend remains rate-limited by Supabase Auth; the client countdown is only a usability aid and not the security boundary.

### 1.3 Auto sign-out after inactivity

Test steps:

1. Sign in as a workspace user or admin.
2. Open `Settings -> Security`.
3. Set inactivity timeout to `1 minute` for quick testing.
4. Stop all interaction with the app.
5. Wait for the warning prompt.
6. Let the timeout finish once.
7. Sign in again and repeat, but this time click `Stay signed in` at the warning.

Expected result:

- A warning appears before timeout.
- If no action is taken, the app signs out and redirects to `/login`.
- If `Stay signed in` is used, the session continues.

### 1.4 Forgot password flow

Test steps:

1. Open `/login`.
2. Click `Forgot password?`.
3. Confirm it opens `/forgot-password`.
4. Submit a real user email.
5. Open the reset email.
6. Open the reset link and observe the browser URL after the page loads.
7. Set a new password and complete the flow.

Expected result:

- The link goes to the correct forgot-password page.
- The email is sent successfully.
- The email content is personalized when the user name is available.
- The browser URL is cleaned after the reset session is prepared.

### 1.5 Paid signup and checkout continuation

Test steps:

1. Create a new Starter, Growth, or Business account with an email address you can access.
2. For Growth or Business, confirm that Paystack checkout opens immediately after account creation.
3. Complete the test checkout and confirm the browser lands directly on `/dashboard`, not `/pricing/confirmed`.
4. Confirm the dashboard shows the active paid plan after server-side payment reconciliation.

Expected result:

- Paid checkout opens immediately after account creation.
- A paid workspace cannot use operational dashboard tabs until Paystack payment is confirmed.
- After successful payment reconciliation, the user is taken directly to the dashboard.

### 1.6 Session persistence security check

Test steps:

1. Sign in on one browser tab.
2. Refresh the same tab.
3. Confirm the session still works there.
4. Close the tab completely.
5. Open a fresh tab and return to the app.

Expected result:

- Refreshing the same tab keeps the session.
- Closing the tab/browser requires sign-in again.
- A new tab should not inherit the session as broadly as before.

### 1.7 Temporary paid-feature test access

Test steps:

1. Have an authorized operator provision a time-limited Business test-access override for the intended workspace owner account.
2. Sign in as that exact account and confirm the sidebar shows the actual billing plan separately from the test-access badge.
3. Open Growth/Business-only pages and exercise the higher-tier workflows, including invoice/customer/vendor limits where applicable.
4. Confirm the workspace subscription still shows its real plan and no Paystack checkout, subscription, or revenue record was created by the override.
5. Sign in as another active member of the same workspace and confirm the override does not grant that member paid features.
6. After the override expiry (or Super Admin revocation), refresh and confirm paid-only access and Starter limit bypasses are removed.

Expected result:

- The override is bound to one user and one workspace and has an explicit expiry.
- The highest Business feature set can be exercised without representing the account as paid or changing its Paystack billing state.
- Database policies and Starter quota triggers enforce the same user-specific boundary as the UI.

## 2. Customer And Vendor Data Management

### 2.0 Starter receiving account and invoice routing

Test steps:

1. Sign in to a new active Starter workspace as its owner or admin, before configuring a receiving account.
2. On `Dashboard`, confirm the onboarding checklist places `Connect your receiving account` near the start and labels it as required for invoice payments.
3. Start an invoice and save it as a draft. Confirm the app explains that routing must be ready before sending the invoice or activating its payment link.
4. Open `Finance -> Marketplace Routing`, then save and sync the workspace bank account with Paystack.
5. Confirm a platform admin has configured the workspace fee rule and the routing status is ready.
6. Send the invoice and complete a low-value checkout using the approved test method/environment.
7. Check the Paystack transaction details and Moniger payment record for routing/settlement metadata.

Expected result:

- Starter owners/admins can save and sync the workspace receiving account; this is separate from record-keeping bank details on a customer profile.
- The dashboard clearly explains that receiving-account verification and active routing are required before customers can pay invoices.
- Draft invoices and workspace Funding wallet top-ups remain available while routing setup is incomplete.
- The checkout routes only after both the payout destination and platform fee rule are ready. Existing completed payments are not rerouted.
- Workspace users cannot edit Moniger fee rules.

### 2.1 Customer business name

Test steps:

1. Open `Customers`.
2. Add a customer with:
   - Customer name: `Ada Okafor`
   - Business name: `Ada Ventures Ltd`
3. Save the customer.
4. Reopen the customer and edit the business name.

Expected result:

- Customer name and business name are saved separately.
- Both values persist after refresh.

### 2.2 Split address fields

Test steps:

1. Add or edit a customer.
2. Enter:
   - Street address: `12 Marina Rd`
   - City/State: `Lagos, LA`
3. Save and refresh.

Expected result:

- The split address fields save correctly.
- They display correctly after refresh.

### 2.3 Customer form draft persistence

Test steps:

1. Open `Customers -> Add customer`.
2. Fill part of the form only.
3. Open another browser tab.
4. Return to the original customer form tab.
5. Save the customer successfully.

Expected result:

- Draft values remain when returning to the tab.
- After successful save, the old draft does not reappear.

### 2.4 Phone format guidance

Test steps:

1. Open a customer or vendor create form.
2. Look at the phone-number field.
3. Enter a valid number in the suggested format.
4. Save it.
5. Repeat with an invalid number.

Expected result:

- The input shows format guidance in the placeholder.
- Valid numbers save correctly.
- Invalid numbers are blocked with a clear error.

### 2.5 Customer deletion protection

Test steps:

1. Create or find a customer linked to an open invoice, pending payment, or scheduled transaction.
2. Try to delete that customer.
3. Then test another customer with no linked records.

Expected result:

- Customers with linked active or historical finance records should not delete in a way that breaks data.
- The app should show a clear reason when deletion is blocked.
- A safe customer with no linked history should delete normally.

### 2.6 Vendor bank list and Lotus Bank

Test steps:

1. As admin, open bank management.
2. Confirm `Lotus Bank` exists.
3. As a workspace user, open `Vendors -> Add vendor`.
4. Open the bank dropdown.

Expected result:

- `Lotus Bank` appears in the vendor bank list.
- The list is admin-managed, not hardcoded only.

## 3. Bills And Payments

### 3.0 Pay an outstanding bill from the Bills or Vendors table

Deployment note (2026-11-28): the `workspace-payout-execution` runtime error caused by a missing numeric helper was fixed and deployed as version 18. The workspace funding balance is separate from the connected Paystack transfer balance; Paystack must have enough available balance for the payout and its fee, and recently collected funds may still be settling. Before retrying, confirm the prior attempt did not create a payout or transfer, then use an approved controlled UAT payment and check both Moniger payout history and Paystack Transfers.

Test steps:

1. On an active workspace with an available funding balance, confirm the connected Paystack account has enough transfer balance for the bill and its fee, then open **Bills**.
2. Confirm an unpaid or overdue bill row has a visible **Pay now** button beside its other row actions.
3. Click the row's **Pay now** button for an approved controlled UAT bill and confirm it follows the existing payout and approval flow.
4. Open **Vendors** and choose a vendor with valid payout bank details. Confirm the vendor row shows **Pay now** when it has an unpaid or overdue bill with an amount due; vendors without outstanding bills should have the action disabled.
5. Click the vendor-row **Pay now** shortcut and confirm the dialog lists only payable bills and shows each remaining amount due, including partial payments.
6. Select a bill and submit the payout. Confirm the payout appears once in Funding history and follows the same payout execution path as the Bills row action.
7. For a vendor with incomplete bank details, confirm the dialog explains what is missing and links to edit the vendor payout details.
8. If Paystack rejects a transfer for insufficient provider balance, confirm the message identifies the Paystack transfer balance and distinguishes it from the workspace funding balance.

Expected result:

- The vendor shortcut always pays a specific outstanding bill using its remaining balance and existing payout safeguards.
- The Bills table exposes **Pay now** directly on outstanding bill rows.
- No payout can be submitted from the shortcut until the vendor bank details are ready.

### 3.1 Naira symbol in bill amount

Test steps:

1. Open `Bills -> Add bill`.
2. Look at the amount field.
3. Enter an amount and save.

Expected result:

- The amount input shows `₦` or `NGN`.
- Amount saving and calculations still work correctly.

### 3.2 Admin-managed bill categories

Test steps:

1. As admin, add a category such as `Office Snacks`.
2. As a workspace user, create a bill and choose that category.
3. As admin, disable or archive the category.
4. Return to the bill form.

Expected result:

- New categories can be added by admin.
- Workspace users can select active categories.
- Archived categories remain visible on old bills but are not available for new selection.

### 3.3 Scheduled payment versus mark paid immediately

Test steps:

1. Create a bill and choose `Schedule Payment` for a future date.
2. Confirm it saves as scheduled.
3. Create another bill and choose `Mark as Paid`.

Expected result:

- Scheduled payments remain scheduled.
- `Mark as Paid` marks the bill paid immediately.
- A corresponding payment record is created.

### 3.4 Admin Payments reconciliation

Test steps:

1. As admin, open `Admin -> Payments`.
2. Find an older `Pending` item tied to an invoice or bill.
3. Use the `Reconcile` action.
4. Refresh the page.

Expected result:

- If the linked source is already paid, the payment becomes `Completed`.
- If the linked invoice was cancelled, the payment becomes `Failed`.
- If the source is still open/overdue, the payment remains `Pending` but now shows a clearer stale/open explanation and `Last checked`.

## 4. Admin Tools And Controls

### 4.1 Danger Zone

Test steps:

1. As admin, open `Admin -> Settings -> Danger Zone`.
2. Review the descriptions.
3. Confirm the typed confirmation behavior.
4. If possible, repeat with a lower-privilege user.

Expected result:

- Danger Zone actions explain their purpose clearly.
- Access is restricted appropriately.
- Destructive actions require stronger confirmation.

### 4.2 Announcements and Support Lookup

Test steps:

1. As admin, open `Admin -> Announcements`.
2. Review the page guidance.
3. Open `Admin -> Support Lookup`.
4. Run a safe lookup if you have a valid test reference.

Expected result:

- Both pages clearly explain what they are for.
- They are admin-only.
- Support lookup still works normally.

### 4.3 Bank management

Test steps:

1. As admin, open the bank management page.
2. Add or disable a test bank.
3. As a workspace user, reopen a vendor form.

Expected result:

- Admin changes to the bank list affect the vendor selection list correctly.

### 4.4 Admin workspace support session

Test steps:

1. Sign in as a Super Admin with MFA completed when enrolled, then open `Admin -> Users` or `Admin -> Businesses`.
2. Choose an owner or active workspace member, select the workspace, enter a support reason of at least 12 characters, and choose `Open as user`.
3. Confirm the separate tab accepts the support session and reaches the user's dashboard without asking for the user's password. The admin tab must remain signed in as the super admin while the support tab uses its own isolated Supabase auth channel. The read-only support banner must identify the admin, user, workspace, reason, and expiry.
4. While support access is open, sign in normally as the selected customer in a separate browser tab or profile. Confirm the normal sign-in reaches the workspace without a support banner or read-only restrictions. The support start must not change the customer's account-wide auth metadata.
5. Navigate the support tab's dashboard and read-only workspace pages, including invoices, bills, vendors, and reports.
6. Attempt a harmless database write through a normal workspace action and confirm the UI blocks it or the server returns a permission error. Do not submit a payment, payout, email, or other live financial action.
7. End the support session and confirm the support tab signs out. Confirm a reload or further query cannot read workspace data after ending the session.
8. Repeat with a non-Super Admin and confirm the server denies session start. Confirm access to another workspace and to an inactive member is denied.

Expected result:

- The support session opens the real workspace UI as the selected owner/member without changing the admin tab's authentication.
- Reads are limited to the selected workspace and session. Writes, payouts, payments, email actions, and private Storage objects remain unavailable.
- The session ends immediately from the admin action and expires automatically after 20 minutes. The support tab clears its session when it detects either condition, and database access is denied after ending or expiry.
- A normal login created while an admin starts a support session remains a normal workspace session. Support read-only status is bound only to the support auth session ID.
- Start, end, and failed-start events are audit logged with the admin, target, workspace, reason, and support session ID.

## 5. Workspace Subscription And Payment Confirmation Flows

### 5.1 Marketplace payout destination and Paystack subaccount creation

Test steps:

1. Sign in as a workspace owner or subscriber admin.
2. Open `Settings -> Business`.
3. Find the payout-routing or payout-destination section.
4. Choose the bank.
5. Enter the account number.
6. Enter or confirm the account name if required.
7. Click `Save & Sync Paystack`.
8. Wait for the response and refresh the page if needed.
9. Complete any pending subaccount verification in the Paystack dashboard, return to Moniger, and click `Check Paystack verification`.

Expected result:

- The payout account saves successfully.
- Moniger attempts to create or update the linked Paystack subaccount automatically.
- The account stays `Pending verification` until Paystack itself marks the subaccount verified; syncing bank details alone does not make invoice routing ready.
- A Paystack subaccount code should be visible once sync succeeds.
- After Paystack verification, `Check Paystack verification` refreshes status with a read-only Paystack request and shows whether invoice routing is ready.
- Starter workspaces can configure their receiving account too.

### 5.2 Applying the current catalog price to an existing Paystack plan

Test steps:

1. In an approved Paystack test environment, sign in as a Super Admin and open `Admin -> Subscriptions`.
2. Find a Paystack-managed Growth or Business subscription whose recorded recurring amount differs from the current catalog amount.
3. Confirm the row shows both the current recorded amount and the catalog amount, then choose `Update price`.
4. Review how many subscriptions share the provider plan. Type `APPLY CURRENT PRICE` and confirm.
5. Check the Paystack plan and Moniger subscription rows. Confirm the provider plan interval/currency were checked and all linked rows now show the catalog amount.
6. Confirm the update makes no immediate charge and the new amount is scheduled for the next renewal. Check the next renewal reminder amount after the local update.
7. Repeat with a non-Super Admin and confirm the server rejects the action. For a mismatched provider/local amount or mixed plan group, confirm the action fails closed and makes no change.

Expected result:

- Growth monthly is NGN 5,000 and Business monthly is NGN 8,000. Annual plan amounts follow the configured annual calculation.
- Every subscriber attached to the same Paystack plan receives the updated recurring price on the next cycle, without an immediate debit.
- Provider failures leave local subscription amounts unchanged. If a provider update succeeds but local synchronization fails, the admin gets a clear reconciliation error and must verify the provider plan before retrying.

### 5.2 Platform default routing fee and invoice-send gate

Test steps:

1. Apply the routing-readiness migration and deploy the matching Edge Functions to the UAT environment as a single controlled change.
2. Sign in as a Super Admin and open **Admin -> Marketplace Fees** (`/admin/marketplace-fees`); no workspace selection is required.
3. Set the platform-wide default fee mode, currency, and amount; save it. Confirm the page shows `Default active`.
4. Configure and verify a receiving account for a workspace using section 5.1. The admin fee is global by default; a ready workspace-specific fee rule remains an explicit override.
5. As that workspace owner, create an invoice and save it as a draft before routing is ready. Confirm draft saving still works.
6. Try to send the draft before Paystack verification or without an active fee. Confirm sending is unavailable and the page directs you to Marketplace Routing.
7. After both the receiving account is verified and an applicable fee is active, send the invoice and open its public payment link.
8. Repeat with a flat fee larger than the invoice total; the invoice should not be sent with an unusable payment link.

Expected result:

- Draft invoices remain available during setup.
- Sending an invoice, enabling its public payment link, and initializing Paystack checkout require a Paystack-verified, active subaccount and an aligned workspace override or active platform default in the same currency.
- A workspace-specific rule can override the platform default when it has been successfully synced to the current receiving account.
- Already-completed payments are not changed by fee-setting updates.
- After a successful routed invoice payment, the Dashboard's **Invoice proceeds routed** figure shows Paystack's reported subaccount share; **Funding balance** remains the separate outgoing-payout wallet amount.

Important note:

- Workspace users do not create Paystack subaccounts directly inside the Paystack dashboard for this flow.
- The subaccount is created from inside Moniger when payout details are saved and synced.

### 5.3 Pricing confirmation page for signed-out users

Test steps:

1. Open a valid or testable `/pricing/confirmed?reference=...` URL while signed out.
2. Observe the page content.

Expected result:

- A completed paid checkout shows a prominent payment-success state.
- The page automatically sends the user to sign in and provides a manual `Continue to dashboard` fallback.
- The confirmation email remains the activation step for the workspace dashboard.
- It does not expose private workspace details such as business name or internal identifiers.

### 5.3 Public payment confirmation and invalid invoice-link states

Test steps:

1. Open a payment confirmation path such as `/pay/<token>/confirmed`.
2. Repeat with a placeholder or invalid token if you do not have a real test invoice link.
3. Open `/pay/<token>` with a fabricated token. Confirm the page stops showing loading placeholders and does not display a zero balance when invoice details cannot be loaded.

Expected result:

- The route loads correctly.
- Invalid or placeholder references show a safe confirmation/error state instead of a broken route.
- An invalid invoice payment link shows a clear alert, marks invoice/date/balance fields unavailable, and never offers a payment action.

### 5.4 Marketplace payout-routing admin controls

Test steps:

1. As a workspace user, open `Settings -> Business`.
2. Confirm payout destination setup is available.
3. Confirm Moniger fee-rule editing is **not** shown there.
4. As platform admin, open `Admin -> Businesses`.
5. Open a workspace and then open the `Payout` tab.

Expected result:

- Workspace users can manage payout destination details only.
- Workspace users cannot edit Moniger fee rules.
- Platform admins can manage payout fee rules from the admin side.

### 5.5 Admin fee-rule sync after payout setup

Test steps:

1. As platform admin, open `Admin -> Businesses`.
2. Open the relevant workspace.
3. Open the `Payout` tab.
4. Choose the fee mode and fee value.
5. Click `Save & Sync Paystack`.
6. If the workspace payout account was changed earlier, repeat this sync step again.

Expected result:

- The admin-side fee rule saves successfully.
- The related Paystack split configuration is created or updated.
- If payout details changed earlier, the admin sync clears the `Needs re-sync` state.

### 5.6 Starter feature limits

Test steps:

1. Sign in to a Starter workspace.
2. Confirm Dashboard, Customers, Invoices, and Payments are available.
3. Confirm Bills, Reports, Team, and Audit Trail are visible but dimmed with a lock icon. Vendors and Funding should be available on Starter within their existing limits and role checks; Marketplace Routing remains available as documented.
4. Open a locked route directly, for example `/bills`.

Expected result:

- The locked navigation item cannot be opened from the sidebar.
- Direct navigation shows the in-dashboard Growth/Business upgrade screen.
- The underlying database does not return Starter data for the locked feature tables.
- After upgrading to an active Growth or Business subscription, the locked areas become available.

For Starter wallet funding, confirm the Funding tab is enabled, open `/wallet`, and start a top-up as the workspace owner or admin. Confirm funding history and the wallet balance update only after Paystack confirms the payment. Non-finance roles must not be able to initialize funding.

On `/wallet`, confirm **Incoming invoice proceeds** shows successful routed Paystack subaccount shares for the current month, grouped by currency, with recent payment references. Confirm these proceeds stay separate from the **Available** outgoing-payout wallet balance and are not offered as a Moniger withdrawal; funds route to the linked receiving subaccount/bank.

For an initialized top-up that Paystack shows as successful but Moniger still shows as pending, sign in as the workspace owner/admin and click **Verify payment** on that funding-history row. Confirm the authenticated server-side verification checks the Paystack reference, amount, currency, business, and wallet before crediting the wallet. Repeating the action must not credit the same reference twice. A non-finance member should not see the action, and direct requests from that role must be rejected.

If Supabase logs show `errorCode: 42501`, `Financial mutation is not authorized for this workspace.`, and `processingStage: wallet_funding_settlement`, apply migration `20261120195000_read_financial_actor_from_jwt_claims.sql` to the same production project as the Edge Function. Redeploying the Edge Function alone cannot update the database actor-check function. Then verify the pending reference again and confirm exactly one completed funding session, one ledger entry, and a wallet balance increase equal to the verified amount.

If verification fails, inspect the `workspace-wallet-funding` Edge Function invocation logs for that click (not only `paystack-webhook`). The log should identify the stage and safe error code/message; keep the customer-facing response generic.

For webhook retry behavior in staging, cause a temporary processing failure after signature validation. Confirm the webhook records the failing stage and safe diagnostic, returns a retryable non-2xx response, and a repeated delivery settles at most once. Do not simulate this against production money.

### 5.7 Invoice creation and Starter invoice limits

Test steps:

1. Open `Invoices -> New Invoice` as a Starter user.
2. Confirm the wizard identifies the three steps and explains that the invoice number is automatic.
3. Confirm the due date defaults to 14 days from today.
4. Try to continue without a customer or due date and confirm the inline guidance explains what is missing.
5. Confirm `Advanced Filters` and `Download PDF` are not shown for Starter.
6. Create invoices until the Starter monthly limit is reached.

Expected result:

- The first step clearly identifies the customer and due date requirements.
- The invoice wizard prevents moving forward until required details are present.
- Starter displays monthly usage and sends the user to subscription management after 10 invoices.
- The database also rejects an 11th Starter invoice for the same calendar month.

## 6. What Is Not Ready For Final Client Sign-Off Yet

Please do **not** use the following as final go-live checks yet:

- confirmation that the live invoice receipt reaches the customer
- complete hosted Live Growth and Business subscription checkout and renewal verification
- automated vendor bank transfer behavior from the `Mark as Paid` bill action

The production domain and Paystack Live mode are already in use. These specific end-to-end checks remain pending. See the production billing reconciliation checklist for current provider and account-access findings.

## 7. Recommended Client Feedback Format

When reporting a test result, please include:

1. Page or feature tested
2. Account type used
3. Exact steps taken
4. Expected result
5. Actual result
6. Screenshot or screen recording if possible

Example:

```text
Feature: Customers -> Add customer
Account: Workspace owner
Steps: Added customer with business name and split address, saved, refreshed
Expected: Both fields persist
Actual: Business name saved, but City/State did not persist
```

## 8. Summary

The current release is ready for structured client UAT around:

- login and admin access
- session timeout and password reset
- customer and vendor data improvements
- bills, categories, and reconciliation
- admin operations clarity
- subscription and payment confirmation UX
- payout-routing role separation

### Directory spreadsheet and form checks

1. On an active Growth or Business workspace, open **Customers** and **Vendors**. Confirm **Download template**, **Download records**, and **Upload CSV** are visible.
2. Download each template and confirm the headers match [CLIENT_DIRECTORY_SPREADSHEET_FORMAT.md](./CLIENT_DIRECTORY_SPREADSHEET_FORMAT.md).
3. Upload a valid CSV, review the preview, and import it. Confirm the new records appear after the import completes.
4. Upload a file with a phone number shorter than 8 digits, longer than 15 digits, or containing invalid characters. Confirm the preview blocks import and identifies the row.
5. On Starter, confirm the spreadsheet tools show the Growth/Business upgrade message and do not provide upload or export actions.
6. Open **Add Customer**, enter a long form, scroll inside the form, and confirm the **Add Customer** / **Save Changes** button remains visible at the bottom.
7. Enter a phone number with letters or an invalid digit count. Confirm invalid characters are filtered and the validation message explains the accepted digit range.
8. Use the City / State field and confirm Nigerian state suggestions appear while typing.

### Invoice email payment link

1. On an active Growth or Business workspace, create an invoice with a customer email and complete the invoice review flow.
2. Send the invoice email and confirm delivery succeeds.
3. Open the email and confirm the primary action says **Pay invoice securely** and points to a `/pay/<token>` URL. The plain-text version should contain the same URL.
4. Open the link while signed out or in a private browser window. Confirm the public invoice page shows the correct customer-facing invoice details and payment action.
5. Confirm that opening the link does not mark the invoice paid; only a successful Paystack checkout and webhook settlement should do that.
6. Repeat with a resent invoice and confirm the same payment route remains usable.

### Bill breakdown summary

1. Open **Bills -> Add Bill** on an active workspace.
2. Select a vendor, add line items totaling `10000`, and confirm tax defaults to `7.5%` and is calculated as `750` automatically.
3. Confirm the read-only **Total amount** immediately shows `10750`.
4. Change the rate to `5%` and confirm tax recalculates to `500`; change it to `0%` and confirm tax is zero.
5. Save the bill, reopen it, and confirm its subtotal, tax rate, and total remain correct.
6. Open the bill's details and confirm the same breakdown is visible before using **Pay now** or **Schedule Payment**.

### Invoice tax calculation

1. Open **Invoices -> Create Invoice**, continue to line items, and add an item totaling `5000`.
2. Confirm **Tax %** defaults to `7.5`, tax shows `375`, and the grand total shows `5375`.
3. Change the tax rate to `0` and confirm tax becomes zero and the grand total equals the subtotal.
4. Set the rate to `5` and confirm tax recalculates to `250` and the grand total to `5250`.

### Workspace subscription prices

1. Open `/pricing` and confirm Growth is NGN 5,000/month and Business is NGN 8,000/month.
2. Start a new paid checkout in the approved test environment and confirm the Paystack amount matches the selected plan.
3. Confirm an existing active subscription continues to show its saved renewal amount until its owner completes the explicit replacement checkout. The catalog change alone must not imply the Paystack recurring plan changed.
4. For an active subscription whose stored amount differs from the catalog, open **Settings -> Profile -> Review subscription price** and confirm both amounts and the replacement behavior are explained.
5. In a disposable/test workspace, complete the replacement checkout and confirm the subscription row uses the current catalog amount and the previous Paystack recurring subscription is disabled after verification. Cancel checkout once and confirm the existing subscription remains active.
6. Sign in as the active Growth test user, refresh and re-login, and confirm Bills, Vendors, Reports, and Team are enabled.
7. Confirm the Dashboard and Funding balance load without `permission denied for function has_workspace_operational_access`. Verify the authenticated user can check access only for a workspace where they are an active member.

### Admin subscription reconciliation

1. Use a staging or disposable admin account and open **Admin -> Subscriptions**. Do not use the production price-update action until Paystack Live plan alignment and provider permissions are confirmed.
2. Confirm MRR and annualized revenue include eligible active Paystack Growth/Business subscriptions with a provider subscription ID. Annual amounts are divided by 12 for MRR.
3. Confirm Starter rows with stale non-zero amounts, cancelled/expired/past-due/paused/trial rows, manual/free rows, and rows without a provider subscription ID do not add to MRR.
4. Confirm **Update recurring price** is hidden for Starter rows, inactive rows, missing provider subscription/plan links, zero catalog prices, and rows already at the catalog amount.
5. In a disposable provider-linked Growth or Business fixture whose amount differs from the catalog, confirm the action opens typed confirmation. Do not confirm a real Paystack plan change during display-only UAT.
6. Confirm the server rejects direct repricing attempts for unlinked or inactive records and refuses to update a provider plan when active linked subscription records are incomplete or inconsistent.
7. Match any MRR figure used for production reporting against Paystack Live. Moniger does not yet persist a Live/Test marker on subscription rows, so local row eligibility alone does not prove the subscription is live.

### Vendor invoice attachments

1. On an active Growth or Business workspace, open **Bills**, create and save a bill, then reopen it.
2. Select **Attach file** and upload a PDF, JPG, PNG, or WEBP smaller than 10 MB.
3. Confirm the attachment appears in the bill, opens in a new tab, and can be removed.
4. Try a text file and a file larger than 10 MB. Confirm both are rejected with a clear message.
5. Repeat as Starter. Confirm the attachment control is unavailable and the upgrade message is shown.
6. Use a second workspace account and confirm it cannot see or open the first workspace's attachment.

### Security remediation smoke checks

1. Create two disposable workspaces and verify that a payout, vendor, bill, wallet, or bank identifier from workspace A cannot be used by workspace B; the UI should show a generic not-found/forbidden result and create no side effect.
2. As a normal authenticated client, verify wallet balances and ledger history remain readable where permitted, but direct mutations are rejected.
3. Create a notification with an internal path and confirm it navigates inside Moniger. Confirm protocol-relative, absolute, backslash, and control-character destinations are rejected.
4. Open login, registration, password reset, and notification links containing encoded external destinations. Confirm they remain on Moniger or fall back to the safe default.
5. Confirm paid-link and renewal emails use the configured application URL and never the browser request's `Origin` header.
6. Run `pnpm audit --prod --audit-level=high` and confirm it reports no known vulnerabilities.

Run the two-workspace, storage, and provider checks only with disposable/staging fixtures. The production verification scripts can create records and payment side effects and must not be used as casual production smoke tests.

### Admin read-only workspace verification

1. Sign in as a super admin with MFA and open **Admin -> Users**. Confirm direct support-session API calls are also rejected until MFA is satisfied.
2. In that user's row, choose **Verify workspace**. If the button is disabled and the page reports missing workspace identifiers, deploy the matching `admin-console` function to the test environment and refresh.
3. Confirm a workspace can be selected, a reason of at least 12 characters is required, and the confirmation explains that the session is audited and expires after 20 minutes.
4. Start the session and confirm the verification page shows the admin identity, selected user, workspace, subscription status, wallet totals, and recent invoices, bills, customers, vendors, team, and payments. The admin remains signed in as themselves; this is read-only support access, not a user login.
5. Confirm there are no edit, payment, payout, credential, or vendor bank-account-number controls or values in the verification page.
   Confirm the support tab does not call `upsert_account_session_inventory` or show a `42501` read-only-session error. A normal user session should continue to sync its session inventory.
6. End the session and confirm the page closes. Try reloading its URL and confirm the server rejects the ended session.
7. Confirm the audit log contains session start and end entries with the admin actor, target user, workspace, reason, and session ID.
8. Repeat as a support-role admin and confirm the session cannot be started or read.
9. Use an active recovery session and confirm the existing recovery exception remains supported.

For billing and real-money verification, wait for the Paystack live approval step before treating those flows as final production sign-off.

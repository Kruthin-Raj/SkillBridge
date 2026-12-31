# Online payments with Cashfree

Students can pay for a task online. Cashfree holds the money and pays the student who did the work once the payer approves it. SkillBridge's own bank account never receives the students' money.

Everything stays **off** until the keys are set. Until then students pay each other directly, as before.

## 1. Before you apply

Cashfree checks the live website, so set these on the **frontend** Vercel project and redeploy:

| Setting | What to enter |
| --- | --- |
| `VITE_BUSINESS_NAME` | Your name exactly as on your PAN, or your registered business name |
| `VITE_CONTACT_EMAIL` | An email address you read |
| `VITE_CONTACT_PHONE` | A working phone number |
| `VITE_CONTACT_ADDRESS` | A postal address, if you want to show one |

They are public: everybody can see them on `/contact`, `/terms` and in the footer.

| What Cashfree asks for | Page |
| --- | --- |
| About us | `/about` |
| Terms and conditions | `/terms` |
| Refunds and cancellations | `/refunds` |
| Privacy policy | `/privacy` |
| Contact us | `/contact` |
| Services and prices in rupees | `/pricing` |
| Delivery | `/delivery` |

Read these pages yourself first. They contain promises you have to keep, such as deciding reported payments within 7 days. They were not written by a lawyer.

## 2. Ask Cashfree first

1. Can an unregistered individual use **Easy Split** for a student freelancing site? Is there a minimum turnover or a GST requirement?
2. What do payments, vendor payouts and vendor checks cost?
3. Please enable **deferred vendor settlement**. What is the longest hold? (`PAYMENT_MAX_HOLD_DAYS` must not be higher.)
4. Please confirm that the settlement eligibility date can be changed through the API, both later and earlier.
5. Which vendor category fits students doing small tasks? (`CASHFREE_VENDOR_CATEGORY`)

Do not switch to real money before 3 and 4 are confirmed. Without them Cashfree pays the student on its normal schedule, whether or not the work is approved.

## 3. Test with pretend money

1. Run `backend/db/migrations/2026-12-31_payments.sql` in the Supabase SQL editor.
2. In the Cashfree dashboard choose **Switch to Test** and create API keys under Developers.
3. Put them in `backend/.env` as `CASHFREE_APP_ID` and `CASHFREE_SECRET_KEY`, with `CASHFREE_MODE=sandbox`. Never put the secret key in the frontend, in a chat or in Git.
4. In the backend folder run `node scripts/cashfreeSandbox.js` once.
5. Start the site. As the worker, open Settings, Payments and use the values from Cashfree's [test data page](https://www.cashfree.com/docs/payments/split/data-to-test). Test accounts are approved after about 10 minutes.
6. As the owner of the task, pay. Then try a release, a report and a refund.

## 4. Go live

1. In the live dashboard, whitelist the website address under Developers, Whitelisting.
2. Turn on deferred settlement in the Easy Split settings.
3. Under Developers, Webhooks add `https://<your backend>/api/payments/webhook`, version 2025-01-01 or newer. Choose the payment success, refund status and vendor status events.
4. On the **backend** Vercel project set the live `CASHFREE_APP_ID` and `CASHFREE_SECRET_KEY`, `CASHFREE_MODE=production` and `PAYMENT_FEE_PERCENT`, then redeploy.
5. Make one small real payment between two accounts you control and check the hold date in the Cashfree dashboard before telling students.

`PAYMENT_FEE_PERCENT` is added to the price and shown to the payer first. With `0`, Cashfree's charges come out of your own Cashfree balance.

## How it works

`created → held → released`, or `held → refunded`. Either student can report a problem, which keeps the money held until the owner decides in Admin, Payments.

- The worker's share is fixed when the order is created. Cashfree pays an order without a split to the account owner, which must never happen here.
- A payment counts only after Cashfree's API confirms it. The browser and the webhook are only reasons to ask.
- If nobody acts, the worker is paid 5 days after the deadline (at least 7 days after the payment).
- PAN and ID numbers go straight to Cashfree and are neither stored nor logged.
- Code: `backend/src/services/{cashfree,paymentsService}.js`, `backend/src/modules/payments`, `frontend/src/components/TaskPayment.jsx`. Tests: `backend/tests/payments.test.js`.

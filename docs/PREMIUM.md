# Premium: Boost, Urgent and the pass

Students can buy three small extras from the owner of SkillBridge. Cashfree takes the payment and pays it to the owner's bank account.

| What | Price | Effect |
| --- | --- | --- |
| Boost | ₹19 | A post stays above others for 24 hours, marked “Boosted” |
| Urgent | ₹5 | A quick task moves to the top until its time is up, marked “Urgent”, and phones are alerted once more |
| Premium pass | ₹49 | 30 days: 5 free boosts or urgent marks, word alerts, profile colours, number of profile visitors, 6 quick tasks at once |

The prices are in `PRODUCTS` in `backend/src/services/premiumService.js`. The website reads them from there.

**It is off.** Nobody sees it and nobody can pay until all three are true: `PREMIUM_ENABLED=true`, both Cashfree keys are set, and the tables exist. Money for tasks is separate: students always pay each other directly.

## Before you switch it on

1. **Hosting.** Vercel's free Hobby plan is for personal, non-commercial use, and taking payments counts as commercial. Move both projects to Vercel Pro, or to a host that allows it. See [Vercel's fair use guidelines](https://vercel.com/docs/limits/fair-use-guidelines).
2. **Database.** Run `backend/db/migrations/2026-12-31_quick_picks_alerts_premium.sql` in the Supabase SQL editor.
3. **Texts.** Read `/pricing`, `/refunds`, `/terms` and `/privacy` with Premium switched on. They contain promises you have to keep, such as refunding within the days named there. They were not written by a lawyer.
4. **Costs.** Look up Cashfree's charge per payment in your dashboard. On a ₹5 payment a fixed charge would take a large share.

## Test with pretend money

1. In the Cashfree dashboard choose **Switch to Test** and create API keys under Developers.
2. Put them in `backend/.env` as `CASHFREE_APP_ID` and `CASHFREE_SECRET_KEY`, with `CASHFREE_MODE=sandbox` and `PREMIUM_ENABLED=true`. Never put the secret key in the frontend, in a chat or in Git.
3. Start the site and buy each of the three. Then refund one in Admin, Premium.

## Go live

1. In the live Cashfree dashboard, whitelist the website address under Developers, Whitelisting.
2. Under Developers, Webhooks add `https://<your backend>/api/payments/webhook`. Choose the payment success and refund status events.
3. On the **backend** Vercel project set the live keys, `CASHFREE_MODE=production` and `PREMIUM_ENABLED=true`, then redeploy.
4. Make one small real payment and refund it before telling students.

## How it works

- Prices come from the server, never from the browser. A purchase counts only after Cashfree's API confirms it. The browser and the webhook are only reasons to ask.
- What somebody has is worked out from all their paid purchases, so a repeated message cannot give it twice.
- If a post closed before the payment arrived, or was paid twice, the money goes back by itself.
- Code: `backend/src/services/{cashfree,premiumService}.js`, `backend/src/modules/payments`. Tests: `backend/tests/premium.test.js`.
- Apps sold through Google Play or the App Store may have to use their payment systems for extras like these. The Android app is a direct download, so this does not apply now.

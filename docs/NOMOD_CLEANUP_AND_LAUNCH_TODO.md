# Nomod Payment Cleanup & Launch TODO (Deferred)

> **Status:** Deferred — **Do NOT execute until the user explicitly approves.** Ask the user before making any of these changes.

---

## 1. Remove Hardcoded Static `NOMOD_LINKS` & Fallback URLs
- **Why:** Leftover static `pay.nomodapp.com/en/l/...` URLs do not attach `reference_id` (`applicationId`) or `success_url` (`/dashboard` redirect), and can cause reconciliation mismatches or double-tab bugs.
- **Files:**
  - `components/pre-payment/Step4Payment.tsx`: Remove `NOMOD_LINKS` constant and static URL fallback in `handleNomodHandoff`.
  - `lib/nomod.ts`: Remove `NOMOD_CONFIG.URLS` and `getNomodCheckoutUrl` once static links are no longer needed.
- **Error Handling:** If `createNomodCheckoutSession` fails or `checkoutUrl` is missing, display a clear error banner in `Step4Payment.tsx` instead of silently falling back to a static link.

---

## 2. Fix / Remove Static 1 AED `<a>` Link Conflict
- **Issue:** In `components/pre-payment/Step4Payment.tsx` (lines 423–431), `<a href={NOMOD_LINKS.TEST_1_AED} target="_blank" onClick={handleNomodHandoff}>` opens the static 1 AED link in a new tab while `handleNomodHandoff` simultaneously redirects the current tab to a separate live API checkout session (at 999 / 1,799 AED unless the checkbox is ticked).
- **Action (when approved):** Remove the static `<a>` link (or replace with a button if still needed for QA).

---

## 3. Remove QA / Simulation Controls Before Final Launch
- **Files:**
  - `components/pre-payment/Step4Payment.tsx`: Remove the `Testing Mode (1 AED)` checkbox UI, `⚡ Simulate test payment (Instant Access)` button, and bottom testing controls bar.
  - `app/api/checkout/initial/route.ts`: Remove `is1AedTestMode` handling so `chargeAmount` always uses `serviceFeeAed` (`999.0` or `1799.0`).
  - `app/api/checkout/simulate/route.ts` & `app/api/webhooks/nomod/route.ts`: Optionally disable/remove `SIM-NOMOD-` simulation bypass in production once live 1 AED testing is complete.

---

## 4. Pre-Launch Verification Reminder
Before applying the cleanup above:
1. Ensure `NOMOD_API_KEY`, `NOMOD_WEBHOOK_SECRET`, and `NEXT_PUBLIC_APP_URL=https://app.onlinewillsadvisor.com` are set in Vercel Environment Variables.
2. Run one live **1 AED** test payment on `https://app.onlinewillsadvisor.com/start`.
3. Confirm Nomod redirects back to `/dashboard?appId=...&payment=nomod_return` and `charge.completed` returns `200 OK` in Nomod Dashboard → Webhooks.

---

## 5. Webhook Fixes Discovered During Live 1 AED Test (`2026-12-08`)
- **Test Reference:** Live AED 1.00 payment succeeded (`Application` `cmxf02wpz0003nik0s0ixonke`, unlocked via `/api/checkout/status` redirect check).
- **Observed Webhook Issue:** Webhook ID `370` (`msg_3NCYmtThLYELj0eASkgpV2Cpj0Z`) showed `Status: FAILED` after 4 retry attempts to `https://app.onlinewillsadvisor.com/api/webhooks/nomod`.
- **Fixes to Apply to `app/api/webhooks/nomod/route.ts` (when approved):**
  1. **Match Checkout ID via `data.link.id`:** In `charge.completed`, `data.id` is the charge ID (`2d4ebf1d-...`), while `Payment.transactionRef` stores the checkout ID (`data.link.id` = `e71ff4e7-...`). Look up `Payment` by `data.link?.id` as well as `txId`.
  2. **Extract `appId` from `data.successUrl`:** Nomod sets `data.referenceId` to a sequential integer (`2`), not our `applicationId`. Parse `appId` from `data.successUrl` (in addition to `data.metadata?.applicationId` and `data.link?.id` / `email` fallback).
  3. **Read Amount from `data.total`:** Nomod sends `"total": "1.000"` (not `data.amount`). Read `data.total || data.originalTotal || data.amount`.
  4. **Prevent Duplicate `Payment` Rows:** If `targetApplication` already has a `COMPLETED` `INITIAL_SERVICE_FEE` payment (e.g. already confirmed by `/api/checkout/status`), return `200 OK` (`duplicate: true, alreadyProcessed: true`) instead of creating a second `Payment` row.
  5. **Verify `NOMOD_WEBHOOK_SECRET` in Vercel:** Confirm the Vercel env var matches Webhook ID `370`'s `whsec_...` signing secret, redeploy, and click **Resend** on `msg_3NCYmtThLYELj0eASkgpV2Cpj0Z` in Nomod Dashboard to confirm `200 OK`.



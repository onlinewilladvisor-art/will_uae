# Deferred & Confirmed Items — OWA Checkout & Support Handoff

Recorded on 2026-12-15 per user instructions.

## Confirmed Policy
- **Page 5 (Age Requirement):** Confirmed **21 years or above** is the legal age to make an ADJD Will. Existing `Step1ChoosePackage.tsx` ("Are you aged 21 or above?" / "Is your partner aged 21 or above?") remains unchanged.

## Deferred / Skipped for Later
1. **Page 1 — Public ADJD Will FAQ Launcher:** Skipped (lives on external public website `onlinewillsadvisor.com`).
2. **Page 6 — Terms of Service Court Fee Wording (External Site):**
   - `app/terms/page.tsx` in this repo already states that the ADJD fee is paid directly to ADJD (`"This statutory fee is paid directly to the Abu Dhabi Judicial Department court registry."`).
   - The sentence `"OWA collects the authority's registration fee from you and remits it on your behalf"` lives on the external site (`https://onlinewillsadvisor.com/terms-of-service/`) and should be replaced there (along with the matching short-version / service-scope / POA bullets) with:
     > For ADJD, OWA submits your Will application through the ADJD court portal, and you sign in with your UAE Pass to pay the authority's registration fee directly to ADJD when requested.
3. **Page 7 — Staging Email Gate & Payment Outcomes QA:** Skipped (manual staging verification checklist).
4. **Page 11 — Six Paid Questionnaire Sections QA:** Skipped (manual staging verification checklist).
5. **Page 12 — Support Ticket Path & Release Checks:** Skipped (manual staging verification checklist).
6. **Page 13 — Botpress Webchat Embed Integration:** Skipped for now; will be wired after pre-Botpress fixes are verified and published Botpress Webchat embed code is supplied.
7. **Botpress Cross-Domain Chat History (`onlinewillsadvisor.com` ↔ `app.onlinewillsadvisor.com`):** **PM confirmed (2026-12-18):** Use a shared custom cookie on `domain=.onlinewillsadvisor.com` (coordinated with Developer 1 on `onlinewillsadvisor.com`) so both sites pass the same Botpress user/session identifier when initializing Webchat.
8. **Meta Pixel Phase 2 (Server-Side CAPI):** Pending (1) Phase 1 browser events verified in Meta Events Manager → Test Events, and (2) `META_CAPI_ACCESS_TOKEN` requested from PM (Dataset `1695021788796441`).
9. **Security & Route Cleanup (`readme_v2.md`):** Pending — `/admin/login` Default Admin / Fill Demo removal, `/handbook` lock/removal, demo/simulate endpoints removal/403, legacy court-fee/auth routes, `/api/checkout/status` lookup hardening, and wills/tickets empty-list fix. Ask PM for any remaining required items together once ready.


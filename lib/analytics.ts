export const META_PIXEL_ID = "1695021788796441";

declare global {
  interface Window {
    fbq?: (...args: any[]) => void;
  }
}

export type PlanPackageType = "INDIVIDUAL" | "COUPLES" | string | null | undefined;

export function getPlanContentId(packageType: PlanPackageType): "individual-will" | "wills-for-couples" {
  return packageType === "COUPLES" ? "wills-for-couples" : "individual-will";
}

export function getPlanValueAed(packageType: PlanPackageType): 999 | 1799 {
  return packageType === "COUPLES" ? 1799 : 999;
}

/**
 * Fires Meta Pixel PageView on client-side step changes inside /start.
 * Initial page load PageView is already fired by the base code in MetaPixelPrePayment.
 */
export function trackPageView(): void {
  if (typeof window === "undefined") return;
  if (typeof window.fbq === "function") {
    window.fbq("track", "PageView");
  }
}

/**
 * Fires Meta Pixel Lead once per verified application (Step 3 OTP success).
 * Strictly non-PII parameters only.
 */
export function trackLeadVerified(params: {
  applicationOrUserId: string;
  packageType: PlanPackageType;
}): void {
  if (typeof window === "undefined") return;
  const dedupeKey = `owa_pixel_lead_${params.applicationOrUserId}`;
  try {
    if (localStorage.getItem(dedupeKey)) return;
    localStorage.setItem(dedupeKey, "1");
  } catch {
    // Continue even if storage is restricted
  }

  const contentCategory = getPlanContentId(params.packageType);
  const eventID = `${params.applicationOrUserId}-lead`;

  if (typeof window.fbq === "function") {
    window.fbq(
      "track",
      "Lead",
      {
        content_name: "Email Verified",
        content_category: contentCategory,
      },
      { eventID }
    );
  }
}

/**
 * Fires Meta Pixel InitiateCheckout when Step 4 Payment screen is shown.
 * Strictly non-PII parameters only.
 */
export function trackInitiateCheckout(params: {
  applicationId: string;
  packageType: PlanPackageType;
  attemptId: string;
}): string {
  const eventID = `${params.applicationId}-checkout-${params.attemptId}`;
  if (typeof window === "undefined") return eventID;
  const contentId = getPlanContentId(params.packageType);
  const value = getPlanValueAed(params.packageType);

  if (typeof window.fbq === "function") {
    window.fbq(
      "track",
      "InitiateCheckout",
      {
        value,
        currency: "AED",
        content_ids: [contentId],
        content_type: "product",
      },
      { eventID }
    );
  }
  return eventID;
}

/**
 * Fires Meta Pixel Purchase once per confirmed payment ID.
 * Refreshing the confirmation page will not refire this event.
 */
export function trackPurchaseCompleted(params: {
  paymentId: string;
  packageType: PlanPackageType;
  valueAed?: number;
}): void {
  if (typeof window === "undefined" || !params.paymentId) return;
  const dedupeKey = `owa_pixel_purchase_${params.paymentId}`;
  try {
    if (localStorage.getItem(dedupeKey)) return;
    localStorage.setItem(dedupeKey, "1");
  } catch {
    // Continue even if storage is restricted
  }

  const contentId = getPlanContentId(params.packageType);
  const value =
    typeof params.valueAed === "number" && params.valueAed > 0
      ? params.valueAed
      : getPlanValueAed(params.packageType);

  if (typeof window.fbq === "function") {
    window.fbq(
      "track",
      "Purchase",
      {
        value,
        currency: "AED",
        content_ids: [contentId],
        content_type: "product",
      },
      { eventID: params.paymentId }
    );
  }
}

import crypto from "crypto";

export const NOMOD_CONFIG = {
  API_BASE: process.env.NOMOD_API_BASE || "https://api.nomod.com/v1",
  MERCHANT_NAME: "Juris Zone Corporate Services Provider (CSP) CO. LLC",
  URLS: {
    INDIVIDUAL: process.env.NEXT_PUBLIC_NOMOD_URL_INDIVIDUAL || "https://pay.nomodapp.com/en/l/3de8ba889b5942b8",
    COUPLES: process.env.NEXT_PUBLIC_NOMOD_URL_COUPLES || "https://pay.nomodapp.com/en/l/d5c977670ef34c97",
    TEST_1_AED: process.env.NEXT_PUBLIC_NOMOD_URL_TEST || "https://pay.nomodapp.com/en/l/a45add7431954cf8",
  },
  SERVICE_FEES_AED: {
    INDIVIDUAL: 999.0,
    COUPLES: 1799.0,
    TEST_1_AED: 1.0,
  },
  COURT_FEES_AED: {
    INDIVIDUAL: 950.0,
    COUPLES: 1900.0,
  },
};

export function getNomodCheckoutUrl(
  packageType: "INDIVIDUAL" | "COUPLES",
  isTestMode: boolean = false
): string {
  if (isTestMode) {
    return NOMOD_CONFIG.URLS.TEST_1_AED;
  }
  return packageType === "COUPLES" ? NOMOD_CONFIG.URLS.COUPLES : NOMOD_CONFIG.URLS.INDIVIDUAL;
}

export function getServiceFeeAed(packageType: "INDIVIDUAL" | "COUPLES"): number {
  return packageType === "COUPLES"
    ? NOMOD_CONFIG.SERVICE_FEES_AED.COUPLES
    : NOMOD_CONFIG.SERVICE_FEES_AED.INDIVIDUAL;
}

export function getCourtFeeAed(packageType: "INDIVIDUAL" | "COUPLES"): number {
  return packageType === "COUPLES"
    ? NOMOD_CONFIG.COURT_FEES_AED.COUPLES
    : NOMOD_CONFIG.COURT_FEES_AED.INDIVIDUAL;
}

export function getAppBaseUrl(reqOrigin?: string): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured) return configured.replace(/\/+$/, "");
  if (reqOrigin) return reqOrigin.replace(/\/+$/, "");
  return "https://app.onlinewillsadvisor.com";
}

export interface CreateCheckoutParams {
  applicationId: string;
  packageType: "INDIVIDUAL" | "COUPLES";
  amountAed: number;
  fullName: string;
  email: string;
  phoneNumber?: string | null;
  appBaseUrl?: string;
}

export interface NomodCheckoutSessionResult {
  checkoutId: string;
  checkoutUrl: string;
  raw: any;
}

export class NomodValidationError extends Error {
  statusCode = 400;
  constructor(message: string) {
    super(message);
    this.name = "NomodValidationError";
  }
}

/**
 * Create a live Nomod Hosted Checkout session via POST /v1/checkout
 */
export async function createNomodCheckoutSession(
  params: CreateCheckoutParams
): Promise<NomodCheckoutSessionResult> {
  const apiKey = process.env.NOMOD_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("NOMOD_API_KEY is not configured.");
  }

  const baseUrl = getAppBaseUrl(params.appBaseUrl);
  const amountStr = params.amountAed.toFixed(2);
  const nameParts = (params.fullName || "Client").trim().split(/\s+/);
  const firstName = nameParts[0] || "Client";
  const lastName = nameParts.slice(1).join(" ") || "Applicant";

  const itemName =
    params.packageType === "COUPLES"
      ? "Wills for Couples – ADJD Will Preparation"
      : "Individual Will – ADJD Will Preparation";

  const payload: Record<string, any> = {
    reference_id: params.applicationId,
    amount: amountStr,
    currency: "AED",
    items: [
      {
        item_id: params.packageType === "COUPLES" ? "owa_couples_will" : "owa_individual_will",
        name: itemName,
        quantity: 1,
        unit_amount: amountStr,
        total_amount: amountStr,
        net_amount: amountStr,
      },
    ],
    customer: {
      first_name: firstName,
      last_name: lastName,
      email: params.email.trim().toLowerCase(),
      ...(params.phoneNumber?.trim() ? { phone_number: params.phoneNumber.trim() } : {}),
    },
    success_url: `${baseUrl}/checkout/confirmed?appId=${encodeURIComponent(params.applicationId)}&payment=nomod_return`,
    failure_url: `${baseUrl}/start?step=4&payment=failed`,
    cancelled_url: `${baseUrl}/start?step=4&payment=cancelled`,
  };

  const res = await fetch(`${NOMOD_CONFIG.API_BASE}/checkout`, {
    method: "POST",
    headers: {
      "X-API-KEY": apiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  const text = await res.text();
  let json: any = {};
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`Nomod Checkout API returned non-JSON (${res.status}): ${text.slice(0, 200)}`);
  }

  if (!res.ok) {
    const rawMsg =
      (typeof json?.error?.message === "string" && json.error.message) ||
      (typeof json?.message === "string" && json.message) ||
      (typeof json?.errors?.[0]?.message === "string" && json.errors[0].message);
    const errMsg = rawMsg || (json?.error ? JSON.stringify(json.error) : `HTTP ${res.status}`);
    console.error("[Nomod Checkout API Error]", res.status, text);
    if (res.status >= 400 && res.status < 500) {
      throw new NomodValidationError(errMsg);
    }
    throw new Error(`Nomod Checkout API error (${res.status}): ${errMsg}`);
  }

  const data = json?.data || json;
  const checkoutId = data?.id || data?.checkout_id || "";
  const checkoutUrl = data?.url || data?.checkout_url || data?.hosted_url || "";

  if (!checkoutUrl) {
    throw new Error("Nomod Checkout API succeeded but did not return a checkout URL.");
  }

  return {
    checkoutId: String(checkoutId),
    checkoutUrl: String(checkoutUrl),
    raw: json,
  };
}

/**
 * Retrieve an existing Nomod Hosted Checkout session via GET /v1/checkout/:id
 */
export async function getNomodCheckoutSession(checkoutId: string): Promise<{
  id: string;
  status: string;
  paid: boolean;
  amount: number;
  referenceId?: string;
  raw: any;
} | null> {
  const apiKey = process.env.NOMOD_API_KEY?.trim();
  if (!apiKey || !checkoutId) return null;

  const res = await fetch(
    `${NOMOD_CONFIG.API_BASE}/checkout/${encodeURIComponent(checkoutId)}`,
    {
      method: "GET",
      headers: {
        "X-API-KEY": apiKey,
        "Content-Type": "application/json",
      },
      cache: "no-store",
    }
  );

  if (!res.ok) {
    return null;
  }

  const json = await res.json();
  const data = json?.data || json;
  const status = String(data?.status || "").toLowerCase();
  const paid =
    status === "completed" ||
    status === "paid" ||
    status === "succeeded" ||
    status === "charged";

  return {
    id: String(data?.id || checkoutId),
    status,
    paid,
    amount: Number(data?.amount || 0),
    referenceId: data?.reference_id,
    raw: json,
  };
}

/**
 * Verify Svix (Standard Webhooks) HMAC-SHA256 signature used by Nomod webhooks.
 */
export function verifySvixWebhookSignature(
  payloadRaw: string,
  headers: {
    svixId?: string | null;
    svixTimestamp?: string | null;
    svixSignature?: string | null;
  },
  secret?: string
): boolean {
  if (!secret) return true;
  const { svixId, svixTimestamp, svixSignature } = headers;
  if (!svixId || !svixTimestamp || !svixSignature) return false;

  // Replay protection: allow up to 5 minutes skew
  const ts = parseInt(svixTimestamp, 10);
  if (isNaN(ts)) return false;
  const nowSec = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSec - ts) > 300) return false;

  // Strip "whsec_" prefix and Base64 decode
  const cleanSecret = secret.startsWith("whsec_") ? secret.slice(6) : secret;
  const secretBytes = Buffer.from(cleanSecret, "base64");

  const signedContent = `${svixId}.${svixTimestamp}.${payloadRaw}`;
  const expectedSig = crypto
    .createHmac("sha256", secretBytes)
    .update(signedContent)
    .digest("base64");

  const expectedBuf = Buffer.from(expectedSig, "utf8");
  const candidates = svixSignature.split(" ");
  for (const part of candidates) {
    const [, sigValue] = part.split(",");
    if (!sigValue) continue;
    const sigBuf = Buffer.from(sigValue, "utf8");
    if (sigBuf.length === expectedBuf.length && crypto.timingSafeEqual(sigBuf, expectedBuf)) {
      return true;
    }
  }
  return false;
}

/**
 * Legacy fallback HMAC verifier if x-nomod-signature header is used.
 */
export function verifyNomodSignature(
  payloadRaw: string,
  signatureHeader?: string | null,
  secret?: string
): boolean {
  if (!secret) return true;
  if (!signatureHeader) return false;
  const hmac = crypto.createHmac("sha256", secret).update(payloadRaw).digest("hex");
  const a = Buffer.from(hmac);
  const b = Buffer.from(signatureHeader);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

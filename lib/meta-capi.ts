import crypto from "crypto";
import { NextRequest } from "next/server";
import { getPlanContentId, getPlanValueAed, PlanPackageType } from "@/lib/analytics";

const META_GRAPH_VERSION = "v21.0";

export type MetaCapiEventName = "Lead" | "InitiateCheckout" | "Purchase";

export interface SendMetaCapiEventParams {
  eventName: MetaCapiEventName;
  eventId: string;
  eventSourceUrl: string;
  packageType?: PlanPackageType;
  valueAed?: number;
  email?: string | null;
  phone?: string | null;
  req?: NextRequest;
}

function sha256(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function normalizePhoneDigits(phone?: string | null): string | null {
  if (!phone) return null;
  let digits = phone.replace(/\D/g, "");
  if (digits.startsWith("00")) {
    digits = digits.slice(2);
  }
  return digits.length >= 7 ? digits : null;
}

/**
 * Sends a server-side conversion event (Lead, InitiateCheckout, or Purchase ONLY)
 * to Meta Conversions API (CAPI) with matching event_id for browser deduplication.
 * Never logs tokens or personal data. Never sends PageView.
 */
export async function sendMetaCapiEvent(params: SendMetaCapiEventParams): Promise<void> {
  const accessToken = process.env.META_CAPI_ACCESS_TOKEN?.trim();
  if (!accessToken) {
    return;
  }

  const pixelId = process.env.META_PIXEL_ID?.trim() || "1695021788796441";
  const contentId = getPlanContentId(params.packageType);
  const value =
    typeof params.valueAed === "number" && params.valueAed > 0
      ? params.valueAed
      : getPlanValueAed(params.packageType);

  const userData: Record<string, any> = {};

  if (params.email?.trim()) {
    userData.em = [sha256(params.email.trim().toLowerCase())];
  }

  const phoneDigits = normalizePhoneDigits(params.phone);
  if (phoneDigits) {
    userData.ph = [sha256(phoneDigits)];
  }

  if (params.req) {
    const fbp = params.req.cookies.get("_fbp")?.value;
    const fbc = params.req.cookies.get("_fbc")?.value;
    const ua = params.req.headers.get("user-agent");
    const ip =
      params.req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      params.req.headers.get("x-real-ip");

    if (fbp) userData.fbp = fbp;
    if (fbc) userData.fbc = fbc;
    if (ua) userData.client_user_agent = ua;
    if (ip) userData.client_ip_address = ip;
  }

  const customData =
    params.eventName === "Lead"
      ? {
          content_name: "Email Verified",
          content_category: contentId,
        }
      : {
          value,
          currency: "AED",
          content_ids: [contentId],
          content_type: "product",
        };

  const payload: Record<string, any> = {
    data: [
      {
        event_name: params.eventName,
        event_time: Math.floor(Date.now() / 1000),
        event_id: params.eventId,
        event_source_url: params.eventSourceUrl,
        action_source: "website",
        user_data: userData,
        custom_data: customData,
      },
    ],
  };

  const testEventCode = process.env.META_TEST_EVENT_CODE?.trim();
  if (testEventCode) {
    payload.test_event_code = testEventCode;
  }

  try {
    const res = await fetch(
      `https://graph.facebook.com/${META_GRAPH_VERSION}/${encodeURIComponent(pixelId)}/events?access_token=${encodeURIComponent(accessToken)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }
    );

    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      console.error(`[Meta CAPI] ${params.eventName} failed (${res.status}):`, json?.error?.message || "Unknown error");
    } else {
      console.log(`[Meta CAPI] ${params.eventName} sent (events_received=${json?.events_received ?? "?"})`);
    }
  } catch (err: any) {
    console.error(`[Meta CAPI] ${params.eventName} network error:`, err?.message || "Unknown error");
  }
}


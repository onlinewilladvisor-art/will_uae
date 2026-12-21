export interface FirstTouchUtm {
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmContent?: string;
  utmTerm?: string;
  landingPage?: string;
  referrerDomain?: string;
}

const UTM_STORAGE_KEY = "owa_first_touch_utm";

/**
 * Captures UTM parameters, landing page path, and referrer domain on initial arrival.
 * First-touch wins: if already stored in sessionStorage, does not overwrite.
 * Never passed to Meta Pixel parameters.
 */
export function captureFirstTouchUtm(): void {
  if (typeof window === "undefined") return;
  try {
    if (sessionStorage.getItem(UTM_STORAGE_KEY)) return;

    const params = new URLSearchParams(window.location.search);
    const utmSource = params.get("utm_source")?.trim() || undefined;
    const utmMedium = params.get("utm_medium")?.trim() || undefined;
    const utmCampaign = params.get("utm_campaign")?.trim() || undefined;
    const utmContent = params.get("utm_content")?.trim() || undefined;
    const utmTerm = params.get("utm_term")?.trim() || undefined;
    const landingPage = window.location.pathname || "/start";

    let referrerDomain: string | undefined;
    if (document.referrer) {
      try {
        referrerDomain = new URL(document.referrer).hostname || undefined;
      } catch {
        referrerDomain = undefined;
      }
    }

    const payload: FirstTouchUtm = {
      ...(utmSource ? { utmSource } : {}),
      ...(utmMedium ? { utmMedium } : {}),
      ...(utmCampaign ? { utmCampaign } : {}),
      ...(utmContent ? { utmContent } : {}),
      ...(utmTerm ? { utmTerm } : {}),
      landingPage,
      ...(referrerDomain ? { referrerDomain } : {}),
    };

    sessionStorage.setItem(UTM_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage errors
  }
}

export function getStoredUtm(): FirstTouchUtm | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(UTM_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as FirstTouchUtm;
  } catch {
    return null;
  }
}


export const BOTPRESS_BASE_URL = "https://vdk-viber-runtime-prod.bot.botpress.host";
export const BOTPRESS_BOT_ID = "bab641db-178c-42d4-b7c3-c0b91f6a6a74";
export const BOTPRESS_CSS_URL = `${BOTPRESS_BASE_URL}/edge/webchat.css`;
export const BOTPRESS_JS_URL = `${BOTPRESS_BASE_URL}/edge/webchat.js`;
export const BOTPRESS_CONFIG_URL = `${BOTPRESS_BASE_URL}/edge/bots/${BOTPRESS_BOT_ID}/config`;
export const BOTPRESS_SHARED_COOKIE = "owa_bp_uid";
export const WHATSAPP_FALLBACK_URL = "https://wa.me/message/LSVU6M6BKVASD1";

declare global {
  interface Window {
    VdkEdgeWebchat?: {
      mount: (config: Record<string, any>) => {
        open?: () => void;
        close?: () => void;
        destroy?: () => void;
      } | void;
      setUserData?: (data: Record<string, any>) => void;
    };
    __owaBotpressFailed?: boolean;
  }
}

/**
 * Reads or creates the shared cross-subdomain Botpress user ID cookie
 * (domain=.onlinewillsadvisor.com) so chat history can persist between
 * onlinewillsadvisor.com and app.onlinewillsadvisor.com.
 */
export function getOrCreateSharedBotpressUserId(): string {
  if (typeof window === "undefined") return "";

  const match = document.cookie
    .split("; ")
    .find((row) => row.startsWith(`${BOTPRESS_SHARED_COOKIE}=`));
  const existing = match ? decodeURIComponent(match.split("=")[1] || "") : "";
  if (existing) return existing;

  const newId =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `owa-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

  const hostname = window.location.hostname;
  const isProdDomain =
    hostname === "onlinewillsadvisor.com" || hostname.endsWith(".onlinewillsadvisor.com");
  const maxAge = 60 * 60 * 24 * 30; // 30 days

  const cookieParts = [
    `${BOTPRESS_SHARED_COOKIE}=${encodeURIComponent(newId)}`,
    "path=/",
    `max-age=${maxAge}`,
    "SameSite=Lax",
  ];
  if (isProdDomain) {
    cookieParts.push("domain=.onlinewillsadvisor.com", "Secure");
  }
  document.cookie = cookieParts.join("; ");

  return newId;
}

/**
 * Triggers the mounted Botpress pre-payment widget to open, or falls back to WhatsApp
 * if Webchat failed to load or is unavailable. Never fires any Meta Pixel events.
 */
export function openBotpressOrWhatsApp(): void {
  if (typeof window === "undefined") return;
  if (window.__owaBotpressFailed) {
    window.open(WHATSAPP_FALLBACK_URL, "_blank", "noopener,noreferrer");
    return;
  }
  window.dispatchEvent(new CustomEvent("owa-open-botpress-chat"));
}


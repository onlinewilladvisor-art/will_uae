"use client";

import { useEffect, useRef } from "react";
import {
  BOTPRESS_BASE_URL,
  BOTPRESS_BOT_ID,
  BOTPRESS_CONFIG_URL,
  BOTPRESS_CSS_URL,
  BOTPRESS_JS_URL,
  WHATSAPP_FALLBACK_URL,
  getOrCreateSharedBotpressUserId,
} from "@/lib/botpress";

interface BotpressPrePaymentWidgetProps {
  enabled: boolean;
}

let scriptLoadPromise: Promise<void> | null = null;

function ensureStylesheet(): void {
  if (typeof document === "undefined") return;
  if (document.querySelector(`link[href="${BOTPRESS_CSS_URL}"]`)) return;
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = BOTPRESS_CSS_URL;
  document.head.appendChild(link);
}

function ensureScript(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (window.VdkEdgeWebchat?.mount) return Promise.resolve();
  if (scriptLoadPromise) return scriptLoadPromise;

  scriptLoadPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${BOTPRESS_JS_URL}"]`
    );
    if (existing) {
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener("error", () => reject(new Error("Botpress script failed")), {
        once: true,
      });
      return;
    }

    const script = document.createElement("script");
    script.src = BOTPRESS_JS_URL;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Botpress script failed"));
    document.body.appendChild(script);
  });

  return scriptLoadPromise;
}

export function BotpressPrePaymentWidget({ enabled }: BotpressPrePaymentWidgetProps) {
  const instanceRef = useRef<{
    open?: () => void;
    close?: () => void;
    destroy?: () => void;
  } | null>(null);

  useEffect(() => {
    if (!enabled) {
      instanceRef.current?.destroy?.();
      instanceRef.current = null;
      return;
    }

    let cancelled = false;

    async function mountWidget() {
      try {
        ensureStylesheet();
        await ensureScript();
        if (cancelled) return;

        const res = await fetch(BOTPRESS_CONFIG_URL);
        if (!res.ok) throw new Error(`Botpress config HTTP ${res.status}`);
        const data = await res.json();
        if (cancelled) return;

        const webchat = data?.webchat || {};
        const sharedUserId = getOrCreateSharedBotpressUserId();

        if (!window.VdkEdgeWebchat?.mount) {
          throw new Error("VdkEdgeWebchat.mount unavailable");
        }

        window.__owaBotpressFailed = false;
        const mounted = window.VdkEdgeWebchat.mount({
          ...webchat,
          mode: "bubble",
          baseUrl: BOTPRESS_BASE_URL,
          botId: BOTPRESS_BOT_ID,
          ...(sharedUserId ? { userId: sharedUserId } : {}),
        });

        if (cancelled) {
          mounted?.destroy?.();
          return;
        }
        instanceRef.current = mounted || null;
      } catch (err) {
        console.warn("[Botpress] Failed to initialize pre-payment widget:", err);
        window.__owaBotpressFailed = true;
      }
    }

    mountWidget();

    const handleOpenChat = () => {
      if (window.__owaBotpressFailed || !instanceRef.current) {
        window.open(WHATSAPP_FALLBACK_URL, "_blank", "noopener,noreferrer");
        return;
      }
      if (typeof instanceRef.current.open === "function") {
        instanceRef.current.open();
        return;
      }
      // Fallback: click the mounted bubble launcher button
      const launcherBtn = document.querySelector<HTMLButtonElement>(
        ".vdk-edge-launcher, button[class*='vdk-edge'], [id*='vdk-edge'] button"
      );
      if (launcherBtn) {
        launcherBtn.click();
      } else {
        window.open(WHATSAPP_FALLBACK_URL, "_blank", "noopener,noreferrer");
      }
    };

    window.addEventListener("owa-open-botpress-chat", handleOpenChat);

    return () => {
      cancelled = true;
      window.removeEventListener("owa-open-botpress-chat", handleOpenChat);
      instanceRef.current?.destroy?.();
      instanceRef.current = null;
    };
  }, [enabled]);

  return null;
}


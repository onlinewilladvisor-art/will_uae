"use client";

import React, { useState, useEffect, useRef } from "react";
import { ArrowRight, Loader2, CheckCircle2 } from "lucide-react";
import { PrePaymentJourneyState } from "@/types/pre-payment";
import { trackInitiateCheckout } from "@/lib/analytics";

interface Step4PaymentProps {
  state: PrePaymentJourneyState;
  onOpenSample: () => void;
  onOpenHelp: () => void;
  onEditPackage: () => void;
  onEditContact: () => void;
  onPay: (options?: {
    createCheckoutSession?: boolean;
    couponCode?: string;
    validateCouponOnly?: boolean;
  }) => Promise<any>;
  onPaymentConfirmed?: (data: any) => void;
  loading: boolean;
  error: string | null;
}

const NOMOD_LINKS = {
  INDIVIDUAL: process.env.NEXT_PUBLIC_NOMOD_URL_INDIVIDUAL || "https://pay.nomodapp.com/en/l/3de8ba889b5942b8",
  COUPLES: process.env.NEXT_PUBLIC_NOMOD_URL_COUPLES || "https://pay.nomodapp.com/en/l/d5c977670ef34c97",
  TEST_1_AED: process.env.NEXT_PUBLIC_NOMOD_URL_TEST || "https://pay.nomodapp.com/en/l/a45add7431954cf8",
};

export function Step4Payment({
  state,
  onOpenSample,
  onOpenHelp,
  onEditPackage,
  onEditContact,
  onPay,
  onPaymentConfirmed,
  loading,
  error,
}: Step4PaymentProps) {
  const isCouples = state.packageType === "COUPLES";
  const serviceFee = isCouples ? 1799 : 999;
  const courtFee = isCouples ? 1900 : 950;
  const packageTitle = isCouples ? "Wills for Couples" : "Individual Will";
  const standardNomodUrl = isCouples ? NOMOD_LINKS.COUPLES : NOMOD_LINKS.INDIVIDUAL;

  const [showPromoInput, setShowPromoInput] = useState(false);
  const [promoInput, setPromoInput] = useState("");
  const [appliedPromo, setAppliedPromo] = useState<{
    code: string;
    amountAed: number;
    label: string;
  } | null>(null);
  const [promoLoading, setPromoLoading] = useState(false);
  const [promoError, setPromoError] = useState<string | null>(null);

  const payableAmount = appliedPromo ? appliedPromo.amountAed : serviceFee;
  const nomodUrl = standardNomodUrl;

  const [activeAppId, setActiveAppId] = useState<string | null>(state.applicationId || null);
  const [hasOpenedNomod, setHasOpenedNomod] = useState(false);
  const [isPolling, setIsPolling] = useState(false);
  const [pollStatusText, setPollStatusText] = useState<string | null>(null);
  const [simulating, setSimulating] = useState(false);
  const pollTimerRef = useRef<NodeJS.Timeout | null>(null);
  const checkoutTrackedRef = useRef(false);
  const checkoutAttemptRef = useRef<string>(`${Date.now()}`);

  // Fire InitiateCheckout once when Step 4 Payment screen is shown (StrictMode-guarded)
  // Sends identical eventID to browser pixel and server-side CAPI for deduplication.
  useEffect(() => {
    if (checkoutTrackedRef.current) return;
    checkoutTrackedRef.current = true;
    const eventId = trackInitiateCheckout({
      applicationId: state.applicationId || "pre-checkout",
      packageType: state.packageType,
      attemptId: checkoutAttemptRef.current,
    });
    fetch("/api/analytics/capi", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        eventName: "InitiateCheckout",
        eventId,
        packageType: state.packageType,
        eventSourceUrl: window.location.href,
      }),
    }).catch(() => {});
  }, [state.applicationId, state.packageType]);

  // Keep activeAppId in sync if state.applicationId updates
  useEffect(() => {
    if (state.applicationId && state.applicationId !== activeAppId) {
      setActiveAppId(state.applicationId);
    }
  }, [state.applicationId, activeAppId]);

  // Poll for payment completion ONLY when Nomod checkout is opened AND we have activeAppId
  useEffect(() => {
    if (!hasOpenedNomod || !activeAppId) return;

    let attempts = 0;
    const maxAttempts = 60; // 3 minutes (every 3 seconds)

    const checkStatus = async () => {
      try {
        attempts++;
        const res = await fetch(
          `/api/checkout/status?applicationId=${encodeURIComponent(activeAppId)}`
        );
        const data = await res.json();
        if (data.success && data.paid) {
          setIsPolling(false);
          setPollStatusText("Payment confirmed! Loading your questionnaire...");
          if (pollTimerRef.current) clearInterval(pollTimerRef.current);
          if (onPaymentConfirmed) {
            onPaymentConfirmed(data);
          }
          return;
        }

        if (attempts >= maxAttempts) {
          setIsPolling(false);
          setPollStatusText("Waiting for payment. If you already completed checkout, click 'Check status'.");
          if (pollTimerRef.current) clearInterval(pollTimerRef.current);
        }
      } catch (err) {
        console.warn("Status poll error:", err);
      }
    };

    setIsPolling(true);
    pollTimerRef.current = setInterval(checkStatus, 3000);

    return () => {
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
    };
  }, [hasOpenedNomod, activeAppId, onPaymentConfirmed]);

  const handleApplyPromo = async () => {
    const trimmed = promoInput.trim();
    if (!trimmed) {
      setPromoError("Please enter a promo code.");
      return;
    }
    setPromoError(null);
    setPromoLoading(true);
    try {
      const res = await fetch("/api/checkout/initial", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: state.fullName.trim(),
          email: state.email.trim().toLowerCase(),
          packageType: state.packageType,
          couponCode: trimmed,
          validateCouponOnly: true,
        }),
      });
      const data = await res.json();
      if (!data.success || !data.valid) {
        setAppliedPromo(null);
        setPromoError(data.error || "Invalid or expired promo code.");
        return;
      }
      setAppliedPromo({
        code: trimmed,
        amountAed: Number(data.amountAed),
        label: data.label || "Promo applied",
      });
    } catch {
      setPromoError("Could not validate promo code. Please try again.");
    } finally {
      setPromoLoading(false);
    }
  };

  const handleNomodHandoff = async () => {
    setPollStatusText(
      payableAmount === 0
        ? "Confirming complimentary access..."
        : "Redirecting to Nomod secure checkout..."
    );
    try {
      const initRes = await onPay({
        createCheckoutSession: true,
        ...(appliedPromo ? { couponCode: appliedPromo.code } : {}),
      });
      if (initRes?.applicationId) {
        setActiveAppId(initRes.applicationId);
      }
      if (initRes?.paid && initRes?.applicationId) {
        window.location.href = `/checkout/confirmed?appId=${encodeURIComponent(initRes.applicationId)}&payment=coupon`;
        return;
      }
      if (initRes?.alreadyPaid && initRes?.applicationId) {
        window.location.href = `/dashboard?appId=${encodeURIComponent(initRes.applicationId)}`;
        return;
      }
      if (initRes?.checkoutUrl) {
        window.location.href = initRes.checkoutUrl;
        return;
      }
      // Fallback to static hosted link if checkoutUrl wasn't returned
      setHasOpenedNomod(true);
      window.open(nomodUrl, "_blank", "noopener,noreferrer");
    } catch (e) {
      setPollStatusText(null);
    }
  };

  const handleManualCheckStatus = async () => {
    if (!activeAppId) {
      setPollStatusText("Please click the 'Pay AED ...' button above to open Nomod checkout first.");
      setTimeout(() => setPollStatusText(null), 4000);
      return;
    }
    setIsPolling(true);
    setPollStatusText("Checking status with Nomod...");
    try {
      const res = await fetch(
        `/api/checkout/status?applicationId=${encodeURIComponent(activeAppId)}`
      );
      const data = await res.json();
      if (data.success && data.paid) {
        setPollStatusText("Payment confirmed! Loading your questionnaire...");
        if (onPaymentConfirmed) {
          onPaymentConfirmed(data);
        }
      } else {
        setPollStatusText("No completed payment received for this session yet. Complete checkout on Nomod.");
        setTimeout(() => setPollStatusText(null), 4000);
      }
    } catch {
      setPollStatusText("Could not verify status right now. Please try again.");
    } finally {
      setIsPolling(false);
    }
  };

  // Simulation mode for both Development and Production testing
  const handleSimulatePayment = async () => {
    setSimulating(true);
    try {
      // 1. Ensure initial checkout application exists
      let appId = activeAppId;
      if (!appId) {
        const initRes = await onPay();
        appId = initRes?.applicationId;
        if (appId) {
          setActiveAppId(appId);
        }
      }

      if (!appId) {
        throw new Error("Could not initialize application for simulation.");
      }

      // 2. Direct simulation API (fast, robust, supported across dev & prod)
      const simRes = await fetch("/api/checkout/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          applicationId: appId,
          email: state.email.trim().toLowerCase(),
        }),
      });

      const simData = await simRes.json();
      if (simData.success && onPaymentConfirmed) {
        onPaymentConfirmed(simData);
        return;
      }

      // 3. Fallback to webhook simulation
      const webhookRes = await fetch("/api/webhooks/nomod", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          event: "payment.succeeded",
          isSimulation: true,
          data: {
            id: `SIM-NOMOD-${Date.now().toString(36).toUpperCase()}`,
            amount: payableAmount,
            currency: "AED",
            status: "paid",
            isSimulation: true,
            customer: {
              email: state.email.trim().toLowerCase(),
              name: state.fullName,
            },
            metadata: {
              applicationId: appId,
            },
          },
        }),
      });

      const webhookData = await webhookRes.json();
      if (webhookData.success && onPaymentConfirmed) {
        onPaymentConfirmed(webhookData);
      }
    } catch (err) {
      console.error("Simulation error:", err);
    } finally {
      setSimulating(false);
    }
  };

  return (
    <div className="pre-step-4">
      {/* Pagehead */}
      <div className="pagehead saas-checkout-head">
        <span className="eyebrow">STEP 4 OF 4 · PAYMENT</span>
        <h1>Pay for your Will preparation</h1>
        <p className="sub">After payment is confirmed, you can open your Will questionnaire and start adding your details and documents.</p>
      </div>

      <div className="saas-checkout">
        {/* Left Section: Order Summary */}
        <section className="saas-order" aria-label="Order summary">
          <div className="saas-order-top">
            <span className="saas-label">YOUR ORDER</span>
            <button type="button" onClick={onEditPackage}>
              Change
            </button>
          </div>
          <div className="saas-product">
            <span className="saas-product-icon" aria-hidden="true">
              <svg viewBox="0 0 40 44" fill="none">
                <path
                  d="M9 4h16l8 8v28H9zM25 4v9h8M15 21h12M15 27h12M15 33h8"
                  stroke="currentColor"
                  strokeWidth="1.8"
                />
              </svg>
            </span>
            <div>
              <h2>{packageTitle}</h2>
              <p>{isCouples ? "Two separate Wills" : "One Will"} · English & Arabic</p>
            </div>
          </div>
          <div className="saas-order-name">
            Prepared for <strong>{state.fullName || "you"}{isCouples ? " and your partner" : ""}</strong>
          </div>
          <div className="saas-price-block">
            <span>Payable now to OWA</span>
            <div className="saas-price">
              <span>AED</span>
              <strong>{serviceFee.toLocaleString("en-US")}</strong>
            </div>
            <p>OWA service fee</p>
          </div>
          <div className="saas-inclusions">
            <h3>Your package includes</h3>
            <ul>
              <li>Six-section questionnaire with auto-save</li>
              <li>English and Arabic Will draft</li>
              <li>Document assistance and in-app support</li>
              <li>Application review and ADJD submission</li>
            </ul>
          </div>
          <button type="button" className="saas-sample" onClick={onOpenSample}>
            View a sample Will <ArrowRight className="icon inline w-3.5 h-3.5 ml-1" aria-hidden="true" />
          </button>
          <p className="saas-court">
            ADJD court fee: <strong>AED {courtFee.toLocaleString("en-US")}{isCouples ? " for two Wills" : " per Will"}</strong>, paid directly to ADJD later (not charged by OWA).
          </p>
          <details className="saas-mobile-included">
            <summary>View package inclusions</summary>
            <ul>
              <li>Six-section questionnaire with auto-save</li>
              <li>English and Arabic Will draft</li>
              <li>Document assistance and in-app support</li>
              <li>Application review and ADJD submission</li>
            </ul>
            <button type="button" className="saas-sample" onClick={onOpenSample}>
              View a sample Will
            </button>
          </details>
        </section>

        {/* Right Section: Payment Details */}
        <section className="saas-pay" aria-label="Payment">
          <div className="saas-pay-heading">
            <h2>Payment details</h2>
            <span className="saas-test-tag">NOMOD CHECKOUT</span>
          </div>
          <div className="saas-customer">
            <div className="saas-customer-top">
              <span>Contact details</span>
              <button type="button" className="link" onClick={onEditContact}>
                Edit
              </button>
            </div>
            <strong>{state.email || "Your email"}</strong>
            <span>{state.phoneNumber || "Your phone number"}</span>
          </div>
          <div className="saas-method-label">Payment method</div>
          <div className="saas-method">
            <span className="saas-method-check" aria-hidden="true">
              ✓
            </span>
            <svg viewBox="0 0 32 24" fill="none" aria-hidden="true">
              <rect x="1" y="1" width="30" height="22" rx="3" stroke="currentColor" strokeWidth="1.5" />
              <path d="M1 8h30M6 17h7" stroke="currentColor" strokeWidth="1.5" />
            </svg>
            <div>
              <strong>Pay securely with Nomod</strong>
              <span>Choose your payment method on the next page</span>
            </div>
          </div>
          <p className="saas-demo-info">
            You will be redirected to Nomod&apos;s secure checkout page and returned to your dashboard automatically once payment is confirmed.
          </p>
          {error && (
            <div className="saas-error" role="status">
              <strong>Payment wasn’t completed.</strong>
              <span>Your answers are saved. You can try again below.</span>
            </div>
          )}
          {/* Promo Code */}
          <div className="mb-3">
            {!showPromoInput && !appliedPromo ? (
              <button
                type="button"
                onClick={() => setShowPromoInput(true)}
                className="text-xs font-medium text-[#6243AD] hover:underline"
              >
                Have a promo code?
              </button>
            ) : (
              <div className="p-2.5 rounded-lg bg-[#FAF9F6] border border-[#E4DFEE] space-y-2">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={promoInput}
                    onChange={(e) => setPromoInput(e.target.value)}
                    placeholder="Enter promo code"
                    disabled={Boolean(appliedPromo) || promoLoading}
                    className="flex-1 px-2.5 py-1.5 text-xs rounded-md border border-[#E4DFEE] bg-white text-[#29213F] focus:outline-none focus:border-[#6243AD]"
                  />
                  {appliedPromo ? (
                    <button
                      type="button"
                      onClick={() => {
                        setAppliedPromo(null);
                        setPromoInput("");
                        setPromoError(null);
                      }}
                      className="px-2.5 py-1.5 text-xs font-medium text-gray-600 hover:text-gray-900"
                    >
                      Remove
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleApplyPromo}
                      disabled={promoLoading}
                      className="px-3 py-1.5 text-xs font-semibold rounded-md bg-[#6243AD] text-white hover:bg-[#443074] disabled:opacity-50"
                    >
                      {promoLoading ? "..." : "Apply"}
                    </button>
                  )}
                </div>
                {promoError && <p className="text-[11px] text-red-600">{promoError}</p>}
                {appliedPromo && (
                  <p className="text-[11px] text-emerald-700 font-medium">{appliedPromo.label}</p>
                )}
              </div>
            )}
          </div>

          <div className="saas-total">
            <span>Payable now</span>
            <strong>AED {payableAmount.toLocaleString("en-US")}</strong>
          </div>

          <button
            type="button"
            className="btn primary saas-pay-cta w-full"
            onClick={handleNomodHandoff}
            disabled={loading || simulating}
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Preparing checkout...</span>
              </>
            ) : (
              <>
                <span>
                  {payableAmount === 0
                    ? "Complete Free Access (AED 0)"
                    : `Pay AED ${payableAmount.toLocaleString("en-US")}`}
                </span>
                <ArrowRight className="icon inline w-4 h-4 ml-1" aria-hidden="true" />
              </>
            )}
          </button>

          {/* Instant Simulation Action (Development only) */}
          {process.env.NODE_ENV !== "production" && (
          <div className="mt-2 text-center">
            <button
              type="button"
              onClick={handleSimulatePayment}
              disabled={simulating}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-[#FAF7F3] hover:bg-[#F2ECE1] text-[#8C6D41] hover:text-[#5A3F1A] text-xs font-semibold border border-[#E5DACB] transition-colors"
            >
              {simulating ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Simulating payment...</span>
                </>
              ) : (
                <span>⚡ Simulate test payment (Instant Access)</span>
              )}
            </button>
          </div>
          )}

          <p className="saas-nocharge">
            Payment is collected on Nomod by Juris Zone Corporate Services Provider (CSP) CO. LLC.
          </p>

          {/* Polling / Status feedback */}
          {hasOpenedNomod && (
            <div className="p-3.5 bg-[#FAF7F3] border border-[#E4D8C7] rounded-xl text-xs mt-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[#27173B] flex items-center gap-1.5">
                  {isPolling && <Loader2 className="w-3.5 h-3.5 animate-spin text-[#8C6D41]" />}
                  {pollStatusText || "Nomod checkout opened. Waiting for payment..."}
                </span>
                <button
                  type="button"
                  className="link text-xs font-semibold text-[#8C6D41] hover:underline shrink-0"
                  onClick={handleManualCheckStatus}
                  disabled={isPolling}
                >
                  Check status
                </button>
              </div>
              <p className="text-[11px] text-[#5B5268] leading-relaxed">
                If your bank shows a charge and your questionnaire is still locked, contact our team before trying another payment.
              </p>
              <div>
                <a
                  href="https://wa.me/message/LSVU6M6BKVASD1"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#E4D8C7] text-[11px] font-semibold text-[#27173B] hover:border-[#8C6D41] transition-colors"
                >
                  Get payment help on WhatsApp
                </a>
              </div>
            </div>
          )}
        </section>
      </div>

      <p className="small muted nomod-handoff-note text-center max-w-2xl mx-auto px-4">
        Already paid? Your questionnaire unlocks automatically upon payment receipt. If needed, click &lsquo;Check status&rsquo; or sign in with your email.
      </p>

      {/* Testing & Verification Controls (Development only) */}
      {process.env.NODE_ENV !== "production" && (
      <div className="flex flex-wrap items-center justify-center gap-4 my-4">
        <a
          href={NOMOD_LINKS.TEST_1_AED}
          target="_blank"
          rel="noopener noreferrer"
          onClick={handleNomodHandoff}
          className="text-xs text-[#6243AD] hover:text-[#392750] underline font-medium cursor-pointer"
        >
          🧪 Open 1 AED Nomod Test Checkout directly
        </a>
        <span className="text-gray-300">|</span>
        <button
          type="button"
          onClick={handleSimulatePayment}
          disabled={simulating}
          className="text-xs text-[#8C6D41] hover:text-[#5A3F1A] underline font-medium cursor-pointer bg-transparent border-0"
        >
          {simulating ? "Simulating payment..." : "⚡ Simulate test payment (Bypass Nomod)"}
        </button>
      </div>
      )}

      {/* Footer Navigation */}
      <div className="saas-checkout-foot">
        <button type="button" className="link" onClick={onEditContact}>
          ← Back to review
        </button>
        <button type="button" className="link" onClick={onOpenHelp}>
          Questions before paying?
        </button>
      </div>

      {/* Mobile Sticky Pay Bar */}
      <div className="saas-mobile-pay">
        <span>
          <small>OWA service fee{appliedPromo ? " (Promo applied)" : ""}</small>
          <strong>AED {payableAmount.toLocaleString("en-US")}</strong>
        </span>
        <button
          type="button"
          className="btn primary"
          onClick={handleNomodHandoff}
          disabled={loading || simulating}
        >
          <span>
            {loading
              ? "Preparing..."
              : payableAmount === 0
              ? "Complete Free Access (AED 0)"
              : `Pay AED ${payableAmount.toLocaleString("en-US")}`}
          </span>
          <ArrowRight className="icon inline w-4 h-4 ml-1" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

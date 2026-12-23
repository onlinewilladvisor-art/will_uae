"use client";

import React, { useState, useEffect } from "react";
import { ArrowRight, ArrowLeft, Mail, CheckCircle2, ShieldCheck, Loader2 } from "lucide-react";
import {
  PrePaymentJourneyState,
  PrePaymentInclusionTab,
} from "@/types/pre-payment";
import { trackLeadVerified } from "@/lib/analytics";
import { getStoredUtm } from "@/lib/utm";

interface Step3ReviewCheckoutProps {
  state: PrePaymentJourneyState;
  onUpdateEmail: (email: string) => void;
  onUpdatePhone: (phone: string) => void;
  onVerifyEmail?: (verified: boolean) => void;
  onUpdateInclusionTab: (tab: PrePaymentInclusionTab) => void;
  onEditDetails: () => void;
  onEditPackage: () => void;
  onOpenSample: () => void;
  onOpenHelp: () => void;
  onNext: () => void;
}

export function Step3ReviewCheckout({
  state,
  onUpdateEmail,
  onUpdatePhone,
  onVerifyEmail,
  onUpdateInclusionTab,
  onEditDetails,
  onEditPackage,
  onOpenSample,
  onOpenHelp,
  onNext,
}: Step3ReviewCheckoutProps) {
  const isCouples = state.packageType === "COUPLES";
  const serviceFee = isCouples ? 1799 : 999;
  const courtFee = isCouples ? 1900 : 950;
  const packageTitle = isCouples ? "Wills for Couples" : "Individual Will";

  const [errors, setErrors] = useState<string[]>([]);
  const [otpCode, setOtpCode] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otpLoading, setOtpLoading] = useState(false);
  const [otpError, setOtpError] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [debugCode, setDebugCode] = useState<string | null>(null);
  const [existingPaidAppId, setExistingPaidAppId] = useState<string | null>(null);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setTimeout(() => setResendCooldown((prev) => prev - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  const handleSendOtp = async () => {
    if (!state.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(state.email.trim())) {
      setOtpError("Please enter a valid email address above before requesting a code.");
      return;
    }
    setOtpError(null);
    setOtpLoading(true);
    try {
      const res = await fetch("/api/auth/otp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: state.email }),
      });
      const data = await res.json();
      if (!data.success) {
        throw new Error(data.error || "Failed to dispatch verification code.");
      }
      setOtpSent(true);
      setResendCooldown(60);
      if (data.debugCode) {
        setDebugCode(data.debugCode);
      }
    } catch (err: any) {
      setOtpError(err.message || "Failed to send code.");
    } finally {
      setOtpLoading(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (!otpCode || otpCode.trim().length !== 6) {
      setOtpError("Please enter the 6-digit verification code.");
      return;
    }
    setOtpError(null);
    setOtpLoading(true);
    try {
      const res = await fetch("/api/auth/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: state.email,
          code: otpCode.trim(),
          utmData: getStoredUtm(),
          packageType: state.packageType,
          applicationId: state.applicationId,
        }),
      });
      const data = await res.json();
      if (!data.success) {
        throw new Error(data.error || "Invalid or expired verification code.");
      }
      if (data.hasPaidApplication && data.existingApplicationId) {
        setExistingPaidAppId(data.existingApplicationId);
      }
      trackLeadVerified({
        applicationOrUserId:
          data.existingApplicationId ||
          state.applicationId ||
          data.user?.id ||
          "verified-user",
        packageType: state.packageType,
      });
      onVerifyEmail?.(true);
      setErrors([]);
    } catch (err: any) {
      setOtpError(err.message || "Verification failed.");
    } finally {
      setOtpLoading(false);
    }
  };

  const phoneKey = (p: string) => String(p || "").replace(/\D/g, "").replace(/^00/, "");

  const getContactErrors = (): string[] => {
    const e: string[] = [];
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(state.email.trim())) {
      e.push("Enter a valid email address.");
    }
    if (state.phoneNumber && state.phoneNumber.trim()) {
      const cleanPhone = "+" + phoneKey(state.phoneNumber);
      if (!/^\+[1-9]\d{6,14}$/.test(cleanPhone)) {
        e.push("Enter a valid phone number with country code (e.g. +971 50 000 0001), or leave blank.");
      }
    }
    return e;
  };

  const handleCheckoutAction = () => {
    const errs = getContactErrors();
    if (errs.length > 0) {
      setErrors(errs);
      const errBox = document.getElementById("pre-errors") || document.getElementById("checkout-email");
      if (errBox) {
        errBox.scrollIntoView({ behavior: "smooth", block: "center" });
        errBox.focus();
      }
      return;
    }
    if (!state.isEmailVerified) {
      setErrors(["Please verify your email address below to secure your application before continuing to payment."]);
      const emailInput = document.getElementById("checkout-email");
      if (emailInput && !otpSent) {
        emailInput.focus();
      }
      const verifyBox = document.getElementById("email-verification-box");
      if (verifyBox) {
        verifyBox.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      return;
    }
    setErrors([]);
    onNext();
  };

  return (
    <div className="pre-step-3">
      {/* Pagehead */}
      <div className="pagehead cro-checkout-head">
        <div className="eyebrow">STEP 3 OF 4 · REVIEW</div>
        <h1>Review your Will package</h1>
        <p className="sub">
          Check what’s included and verify your email to continue to payment.
        </p>
        <div className="cro-mobile-price">
          <strong>AED {serviceFee.toLocaleString("en-US")} payable to OWA</strong>
          <button
            id="mobile-checkout-action"
            className="btn primary small"
            onClick={handleCheckoutAction}
          >
            Continue to payment →
          </button>
        </div>
        <div className="cro-assurance">
          <span>✓ No documents needed at checkout</span>
          <span>✓ Save and return to your questionnaire</span>
        </div>
      </div>

      <div className="pre-checkout cro-checkout">
        {/* Package Inclusions Card */}
        <section className="card cro-included">
          <div className="cardbody">
            <div className="cro-application">
              <div>
                <span className="eyebrow">
                  {isCouples ? "TWO SEPARATE WILLS" : "ONE INDIVIDUAL WILL"}
                </span>
                <h2>{packageTitle}</h2>
                <p className="small muted">
                  Prepared for {state.fullName || "you"}{isCouples ? " and your partner" : ""}
                </p>
              </div>
              <button className="link small" onClick={onEditDetails}>
                Edit details
              </button>
            </div>
            <hr className="divider" />
            <h3>What’s included</h3>

            {/* Inclusion Explorer Tabs & Stage */}
            <div className="cro-benefit-explorer">
              <div className="cro-benefit-tabs" role="tablist" aria-label="Explore what is included">
                <button
                  type="button"
                  className={state.activeInclusionTab === "guided" ? "active" : ""}
                  aria-pressed={state.activeInclusionTab === "guided"}
                  onClick={() => onUpdateInclusionTab("guided")}
                >
                  <span className="cro-tab-number">01</span>
                  <span>Will questionnaire with autosave</span>
                </button>
                <button
                  type="button"
                  className={state.activeInclusionTab === "bilingual" ? "active" : ""}
                  aria-pressed={state.activeInclusionTab === "bilingual"}
                  onClick={() => onUpdateInclusionTab("bilingual")}
                >
                  <span className="cro-tab-number">02</span>
                  <span>English and Arabic Will draft</span>
                </button>
                <button
                  type="button"
                  className={state.activeInclusionTab === "support" ? "active" : ""}
                  aria-pressed={state.activeInclusionTab === "support"}
                  onClick={() => onUpdateInclusionTab("support")}
                >
                  <span className="cro-tab-number">03</span>
                  <span>In-app support and document help</span>
                </button>
                <button
                  type="button"
                  className={state.activeInclusionTab === "court" ? "active" : ""}
                  aria-pressed={state.activeInclusionTab === "court"}
                  onClick={() => onUpdateInclusionTab("court")}
                >
                  <span className="cro-tab-number">04</span>
                  <span>Application review and ADJD submission</span>
                </button>
              </div>

              <div className="cro-benefit-stage">
                {state.activeInclusionTab === "guided" && (
                  <section className="cro-benefit-panel">
                    <svg viewBox="0 0 250 158" role="img" aria-label="Illustration of the guided questionnaire with saved sections">
                      <rect width="250" height="158" rx="12" fill="#efe9f7" />
                      <rect x="22" y="17" width="206" height="124" rx="9" fill="white" stroke="#ded3ec" />
                      <rect x="22" y="17" width="206" height="29" rx="9" fill="#302342" />
                      <circle cx="40" cy="31" r="4" fill="#d7c4eb" />
                      <rect x="52" y="28" width="91" height="6" rx="3" fill="#d7c4eb" />
                      <rect x="39" y="60" width="84" height="6" rx="3" fill="#4c3a62" />
                      <rect x="39" y="74" width="170" height="8" rx="4" fill="#eee9f3" />
                      <rect x="39" y="90" width="170" height="8" rx="4" fill="#eee9f3" />
                      <rect x="39" y="108" width="112" height="8" rx="4" fill="#eee9f3" />
                      <circle cx="194" cy="112" r="13" fill="#e6f4e9" />
                      <path d="m188 112 4 4 8-9" fill="none" stroke="#357956" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    <div>
                      <span className="eyebrow">SIX SECTIONS · SAVE AS YOU GO</span>
                      <strong>Make your wishes clear, step by step</strong>
                      <p>A six-section questionnaire guides your beneficiaries, executors and guardians where needed. Progress saves automatically.</p>
                    </div>
                  </section>
                )}

                {state.activeInclusionTab === "bilingual" && (
                  <section className="cro-benefit-panel">
                    <svg viewBox="0 0 250 158" role="img" aria-label="Illustration of an English and Arabic draft side by side">
                      <rect width="250" height="158" rx="12" fill="#efe9f7" />
                      <rect x="36" y="14" width="178" height="132" rx="5" fill="white" stroke="#d4c7e4" />
                      <rect x="53" y="27" width="68" height="8" rx="4" fill="#3c2a58" />
                      <rect x="128" y="27" width="68" height="8" rx="4" fill="#3c2a58" />
                      <path d="M125 44v86" stroke="#ddd2e9" />
                      <path d="M53 50h58M53 63h57M53 76h48M53 89h57M53 102h52M53 115h40M139 50h57M139 63h57M147 76h49M139 89h57M143 102h53M156 115h40" stroke="#b6a8ca" strokeWidth="4" strokeLinecap="round" />
                    </svg>
                    <div>
                      <span className="eyebrow">ENGLISH + ARABIC</span>
                      <strong>Your Will in English and Arabic</strong>
                      <p>A bilingual draft prepared using the ADJD Will template, with your details and choices. You can review the generated draft after completing the questionnaire.</p>
                    </div>
                  </section>
                )}

                {state.activeInclusionTab === "support" && (
                  <section className="cro-benefit-panel">
                    <svg viewBox="0 0 250 158" role="img" aria-label="Illustration of a document and in-app support conversation">
                      <rect width="250" height="158" rx="12" fill="#efe9f7" />
                      <rect x="28" y="20" width="112" height="116" rx="7" fill="white" stroke="#d4c7e4" />
                      <path d="M45 47h69M45 61h69M45 75h50M45 90h63" stroke="#c3b4d6" strokeWidth="5" strokeLinecap="round" />
                      <rect x="117" y="64" width="100" height="52" rx="10" fill="#38254d" />
                      <path d="m134 116-13 13 2-14" fill="#38254d" />
                      <circle cx="146" cy="90" r="4" fill="#efe3fd" />
                      <circle cx="167" cy="90" r="4" fill="#efe3fd" />
                      <circle cx="188" cy="90" r="4" fill="#efe3fd" />
                    </svg>
                    <div>
                      <span className="eyebrow">HELP AFTER PAYMENT</span>
                      <strong>Help with documents and questions</strong>
                      <p>In-app support tickets and document assistance are included after payment.</p>
                    </div>
                  </section>
                )}

                {state.activeInclusionTab === "court" && (
                  <section className="cro-benefit-panel">
                    <svg viewBox="0 0 250 158" role="img" aria-label="Document reviewed and submitted to ADJD">
                      <rect x="42" y="12" width="164" height="134" rx="3" fill="#fff" stroke="#b9c1cd" />
                      <path d="M64 39h121M64 52h97M64 69h121M64 82h107M64 99h82" stroke="#c8ced6" strokeWidth="4" strokeLinecap="round" />
                      <circle cx="174" cy="111" r="19" fill="#e7ecea" />
                      <path d="m165 111 6 6 12-14" fill="none" stroke="#245c4a" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    <div>
                      <span className="eyebrow">AFTER YOU APPROVE YOUR WILL</span>
                      <strong>ADJD application and court fee</strong>
                      <p>After we submit your Will application through the ADJD court portal, sign in with your UAE Pass and pay the court fee when requested. We then book your video notarization appointment.</p>
                    </div>
                  </section>
                )}
              </div>
            </div>

            <button
              type="button"
              className="link draft-preview-link"
              onClick={onOpenSample}
            >
              View a sample bilingual Will <ArrowRight className="icon inline w-4 h-4 ml-1" aria-hidden="true" />
            </button>
          </div>
        </section>

        {/* Unified Contact Details & Email Security Card */}
        <section id="email-verification-box" className="card cro-contact" style={{ borderRadius: "16px", overflow: "hidden" }}>
          <div className="cardhead" style={{ borderTop: "3px solid #A37E44", borderTopLeftRadius: "16px", borderTopRightRadius: "16px" }}>
            <div>
              <span className="eyebrow" style={{ color: "#A37E44" }}>APPLICATION ACCESS & SECURITY</span>
              <h3>Verify your email</h3>
            </div>
          </div>
          <div className="cardbody">
            <p className="small muted cro-contact-intro" style={{ marginBottom: "1.25rem" }}>
              We’ll send a six-digit code to this address. Use the same email to sign in and return to your questionnaire.
            </p>

            {otpError && (
              <div style={{ background: "#FEE2E2", border: "1px solid #EF4444", borderRadius: "8px", padding: "10px 14px", color: "#991B1B", fontSize: "13px", marginBottom: "16px" }}>
                {otpError}
              </div>
            )}

            {state.isEmailVerified ? (
              <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "16px", background: "#E6F4EA", border: "1px solid #34A853", padding: "16px 20px", borderRadius: "10px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                    <CheckCircle2 style={{ width: "24px", height: "24px", color: "#137333", flexShrink: 0 }} />
                    <div>
                      <strong style={{ color: "#137333", display: "block", fontSize: "15px" }}>
                        Email Verified: {state.email}
                      </strong>
                      <span style={{ color: "#2D3748", fontSize: "13px" }}>
                        Your application is secured and linked to your account. You can now proceed to payment.
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn primary"
                    style={{ whiteSpace: "nowrap" }}
                    onClick={() => {
                      if (existingPaidAppId) {
                        window.location.href = `/dashboard?appId=${encodeURIComponent(existingPaidAppId)}`;
                      } else {
                        handleCheckoutAction();
                      }
                    }}
                  >
                    <span>{existingPaidAppId ? "Continue Your Saved Will" : "Proceed to payment"}</span>
                    <ArrowRight className="icon inline w-4 h-4 ml-1" aria-hidden="true" />
                  </button>
                </div>

                {existingPaidAppId && (
                  <div style={{ background: "#FAF7EE", border: "1px solid #D4B896", padding: "14px 18px", borderRadius: "10px", fontSize: "13px", color: "#0B1528" }}>
                    <strong>Existing Will Found:</strong> This email already has a paid Will application in progress. Click <strong>Continue Your Saved Will</strong> above to resume where you left off without paying again.
                  </div>
                )}

                <div className="grid2">
                  <label className="field">
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span>Email address (verified)</span>
                      <button
                        type="button"
                        className="link small"
                        style={{ fontSize: "12px", color: "#A37E44", fontWeight: 600, textDecoration: "underline" }}
                        onClick={() => {
                          onVerifyEmail?.(false);
                          setOtpSent(false);
                          setOtpCode("");
                          setOtpError(null);
                        }}
                      >
                        Change email
                      </button>
                    </div>
                    <input
                      type="email"
                      value={state.email}
                      disabled
                      style={{ background: "#F8F5FC", color: "#555" }}
                    />
                  </label>
                  <label className="field">
                    Phone number (optional)
                    <input
                      type="tel"
                      autoComplete="tel"
                      placeholder="+971 50 000 0001"
                      value={state.phoneNumber}
                      onChange={(e) => {
                        onUpdatePhone(e.target.value);
                        if (errors.length > 0) setErrors([]);
                      }}
                    />
                    <span className="hint">Include country code. OWA may contact you about your application.</span>
                  </label>
                </div>
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                <div className="grid2">
                  <label className="field">
                    Email address *
                    <input
                      id="checkout-email"
                      type="email"
                      autoComplete="email"
                      aria-required="true"
                      placeholder="you@example.com"
                      value={state.email}
                      disabled={otpSent}
                      onChange={(e) => {
                        onUpdateEmail(e.target.value);
                        if (errors.length > 0) setErrors([]);
                        setOtpError(null);
                      }}
                    />
                    <span className="hint">We&apos;ll send a 6-digit verification code to this address.</span>
                  </label>

                  <label className="field">
                    Phone number (optional)
                    <input
                      type="tel"
                      autoComplete="tel"
                      placeholder="+971 50 000 0001"
                      value={state.phoneNumber}
                      onChange={(e) => {
                        onUpdatePhone(e.target.value);
                        if (errors.length > 0) setErrors([]);
                      }}
                    />
                    <span className="hint">Include country code. OWA may contact you about your application.</span>
                  </label>
                </div>

                {!otpSent ? (
                  <div style={{ display: "flex", alignItems: "center", gap: "14px", flexWrap: "wrap", marginTop: "4px" }}>
                    <button
                      type="button"
                      className="btn primary"
                      style={{ display: "inline-flex", alignItems: "center", gap: "8px", padding: "10px 22px", fontSize: "14px" }}
                      onClick={handleSendOtp}
                      disabled={otpLoading || !state.email || !state.email.includes("@")}
                    >
                      {otpLoading ? <Loader2 className="animate-spin w-4 h-4" /> : <Mail className="w-4 h-4" />}
                      <span>Send 6-Digit Verification Code</span>
                    </button>
                    <span className="small muted">
                      Dispatched securely from <code>noreply@onlinewillsadvisor.com</code>
                    </span>
                  </div>
                ) : (
                  <div style={{ background: "#FBF9F5", border: "1px solid #E5E0D8", borderRadius: "10px", padding: "20px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px", flexWrap: "wrap", gap: "8px" }}>
                      <p style={{ margin: 0, fontSize: "14px", color: "#0B1528", fontWeight: 600 }}>
                        Enter the 6-digit code sent to <span style={{ textDecoration: "underline" }}>{state.email}</span>:
                      </p>
                      <button
                        type="button"
                        className="link small"
                        onClick={() => {
                          setOtpSent(false);
                          setOtpCode("");
                          setOtpError(null);
                        }}
                      >
                        Change email
                      </button>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap", marginBottom: "12px" }}>
                      <input
                        type="text"
                        maxLength={6}
                        placeholder="123456"
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ""))}
                        style={{
                          width: "150px",
                          height: "46px",
                          letterSpacing: "5px",
                          fontSize: "18px",
                          fontWeight: 700,
                          textAlign: "center",
                          padding: "0 10px",
                          borderRadius: "8px",
                          border: "2px solid #A37E44",
                          background: "#FFFFFF",
                          outline: "none",
                        }}
                      />
                      <button
                        type="button"
                        className="btn primary"
                        style={{ height: "46px", padding: "0 22px", fontSize: "14px", display: "inline-flex", alignItems: "center", gap: "6px", borderRadius: "8px" }}
                        onClick={handleVerifyOtp}
                        disabled={otpLoading || otpCode.length !== 6}
                      >
                        {otpLoading ? <Loader2 className="animate-spin w-4 h-4" /> : <ShieldCheck className="w-4 h-4" />}
                        <span>Verify email</span>
                      </button>

                      <button
                        type="button"
                        className="btn secondary small"
                        onClick={handleSendOtp}
                        disabled={otpLoading || resendCooldown > 0}
                        style={{ height: "46px", fontSize: "13px", padding: "0 16px", borderRadius: "8px" }}
                      >
                        {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : "Resend code"}
                      </button>
                    </div>

                    {debugCode && (
                      <div style={{ fontSize: "12px", color: "#666", marginTop: "8px" }}>
                        Demo debug code: <strong>{debugCode}</strong>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </section>

        {/* Order Wrap Aside */}
        <aside className="cro-order-wrap">
          <div className="card cro-order">
            <div className="cardbody">
              <div className="spread">
                <span className="eyebrow">DUE TODAY TO ONLINE WILLS ADVISOR</span>
                <button className="link small" onClick={onEditPackage}>
                  Change package
                </button>
              </div>
              <div className="pre-price premium-price">
                <span className="premium-price__currency">AED</span>
                <strong>{serviceFee.toLocaleString("en-US")}</strong>
              </div>
              <p className="cro-package-label">
                {packageTitle} · {isCouples ? "two Wills" : "one Will"}
              </p>

              {/* OWA service fee breakdown */}
              <div className="my-3 p-3 rounded-lg bg-[#FAF7F2] border border-[#E5E0D8] text-xs text-left">
                <div className="flex justify-between font-bold text-[#0B1528]">
                  <span>Due today to Online Wills Advisor:</span>
                  <span className="text-[#8C6D41]">AED {serviceFee.toLocaleString("en-US")}</span>
                </div>
              </div>

              <div id="checkout-action-slot">
                <button
                  id="checkout-action"
                  className="btn primary pre-pay-button"
                  onClick={handleCheckoutAction}
                >
                  <span>{state.isEmailVerified ? "Continue to payment" : "Verify Email to Continue"}</span>
                  <ArrowRight className="icon inline w-4 h-4 ml-1" aria-hidden="true" />
                </button>
                <p id="checkout-action-hint" className="cro-cta-hint">
                  {state.isEmailVerified
                    ? "Continue to the payment screen; no card details are collected here."
                    : "Verify your email to unlock payment and save your application progress."}
                </p>
                {errors.length > 0 && (
                  <div className="mt-3 p-2.5 rounded bg-red-50 border border-red-200 text-xs text-red-700 text-left">
                    {errors.map((err, i) => (
                      <div key={i} className="py-0.5">• {err}</div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
          <p className="cro-court-line">
            ADJD court fee: AED {courtFee.toLocaleString("en-US")}{isCouples ? " for two Wills" : " per Will"}, paid directly to ADJD later (not charged by OWA).
          </p>
        </aside>

        {/* Questions FAQ */}
        <section className="cro-questions">
          <h3>What to expect after checkout</h3>
          <div className="pre-faq">
            <details>
              <summary>When do I upload my documents?</summary>
              <p>
                Add your identity documents in the questionnaire after payment. Complete the required details and uploads before generating your draft.
              </p>
            </details>
            <details>
              <summary>Can I finish the questionnaire later?</summary>
              <p>
                Yes. Your progress saves as you go. Sign in with your verified email to return to the questionnaire.
              </p>
            </details>
            <details>
              <summary>When do I pay the ADJD fee?</summary>
              <p>
                After we submit your Will application through the ADJD court portal, sign in with your UAE Pass and pay the court fee when requested. We then book your video notarization appointment.
              </p>
            </details>
          </div>
          <button className="link small pre-gap" onClick={onOpenHelp}>
            Still have a question? Get help →
          </button>
        </section>
      </div>

      {/* Error alert box */}
      {errors.length > 0 && (
        <div
          id="pre-errors"
          className="errorbox show pre-gap"
          role="alert"
          tabIndex={-1}
        >
          <strong>Please check:</strong>
          <ul>
            {errors.map((err, i) => (
              <li key={i}>{err}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Bottom Actions */}
      <div className="actions">
        <button className="link small" onClick={onEditDetails}>
          ← Back to your details
        </button>
        <span className="savehint">Saved on this browser</span>
      </div>
    </div>
  );
}

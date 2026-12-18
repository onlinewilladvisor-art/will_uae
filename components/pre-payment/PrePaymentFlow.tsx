"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import "@/components/pre-payment/pre-payment.css";

import {
  PrePaymentJourneyState,
  PrePaymentPackageType,
  PrePaymentApplicant,
  PrePaymentInclusionTab,
  PrePaymentModalType,
  DEFAULT_PREPAYMENT_STATE,
} from "@/types/pre-payment";

import { PrePaymentProgress } from "./PrePaymentProgress";
import { Step1ChoosePackage } from "./Step1ChoosePackage";
import { Step2AboutYou } from "./Step2AboutYou";
import { Step3ReviewCheckout } from "./Step3ReviewCheckout";
import { Step4Payment } from "./Step4Payment";
import { PrePaymentModals } from "./PrePaymentModals";
import { OwaFooter } from "@/components/common/OwaFooter";
import { trackPurchaseCompleted } from "@/lib/analytics";
import { BotpressPrePaymentWidget } from "@/components/botpress/BotpressPrePaymentWidget";

const DRAFT_STORAGE_KEY = "owa_prepayment_draft_v2";

interface PrePaymentFlowProps {
  onSuccess?: (data: any) => void;
}

export function PrePaymentFlow({ onSuccess }: PrePaymentFlowProps) {
  const router = useRouter();
  const { refreshUser } = useAuth();

  const [state, setState] = useState<PrePaymentJourneyState>(DEFAULT_PREPAYMENT_STATE);
  const [loading, setLoading] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);

  // Restore draft from localStorage on mount (hydration safety)
  useEffect(() => {
    try {
      const saved = localStorage.getItem(DRAFT_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed.step === "number") {
          setState((prev) => ({
            ...prev,
            ...parsed,
            activeModal: null, // Always close modal on load
          }));
        }
      }

      // Sync step from URL parameter if present
      const params = new URLSearchParams(window.location.search);
      const stepParam = parseInt(params.get("step") || "0", 10);
      if (stepParam >= 1 && stepParam <= 4) {
        setState((prev) => ({ ...prev, step: stepParam as 1 | 2 | 3 | 4 }));
      }
    } catch (e) {
      console.warn("Failed to restore saved pre-payment draft from localStorage", e);
    }

    // Listen for modal triggers from the unified blended Navbar on /start
    const handleNavbarModal = (event: Event) => {
      const customEvent = event as CustomEvent<PrePaymentModalType>;
      if (customEvent.detail) {
        handleOpenModal(customEvent.detail);
      }
    };

    window.addEventListener("owa-open-prepayment-modal", handleNavbarModal);
    return () => {
      window.removeEventListener("owa-open-prepayment-modal", handleNavbarModal);
    };
  }, []);

  // Sync step on browser Back/Forward navigation
  useEffect(() => {
    const handlePopState = () => {
      try {
        const params = new URLSearchParams(window.location.search);
        const stepParam = parseInt(params.get("step") || "1", 10);
        if (stepParam >= 1 && stepParam <= 4) {
          setState((prev) => ({ ...prev, step: stepParam as 1 | 2 | 3 | 4 }));
        }
      } catch (_) {}
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  // Save to localStorage whenever meaningful state changes (functional updater prevents stale closures)
  const saveDraft = useCallback(
    (updater: PrePaymentJourneyState | ((prev: PrePaymentJourneyState) => PrePaymentJourneyState)) => {
      setState((prev) => {
        const nextState = typeof updater === "function" ? updater(prev) : updater;
        try {
          const { activeModal, ...persistentData } = nextState;
          localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(persistentData));
        } catch (e) {
          console.warn("Failed to persist pre-payment draft to localStorage", e);
        }
        return nextState;
      });
    },
    []
  );

  const handleUpdatePackage = (pkg: PrePaymentPackageType) => {
    saveDraft((prev) => ({
      ...prev,
      packageType: pkg,
    }));
  };

  const handleUpdateApplicantEligibility = (
    isPartner: boolean,
    field: keyof PrePaymentApplicant,
    value: boolean
  ) => {
    saveDraft((prev) =>
      isPartner
        ? {
            ...prev,
            partnerApplicant: {
              ...prev.partnerApplicant,
              [field]: value,
            },
          }
        : {
            ...prev,
            primaryApplicant: {
              ...prev.primaryApplicant,
              [field]: value,
            },
          }
    );
  };

  const handleUpdateFullName = (fullName: string) => {
    saveDraft((prev) => ({
      ...prev,
      fullName,
    }));
  };

  const handleUpdateApplicantDetails = (
    isPartner: boolean,
    field: "married" | "children",
    value: boolean
  ) => {
    saveDraft((prev) =>
      isPartner
        ? {
            ...prev,
            partnerApplicant: {
              ...prev.partnerApplicant,
              [field]: value,
            },
          }
        : {
            ...prev,
            primaryApplicant: {
              ...prev.primaryApplicant,
              [field]: value,
            },
          }
    );
  };

  const handleUpdateEmail = (email: string) => {
    saveDraft((prev) => ({
      ...prev,
      email,
      isEmailVerified: false,
    }));
  };

  const handleVerifyEmail = (isEmailVerified: boolean) => {
    saveDraft((prev) => ({
      ...prev,
      isEmailVerified,
    }));
  };

  const handleUpdatePhone = (phoneNumber: string) => {
    saveDraft((prev) => ({
      ...prev,
      phoneNumber,
    }));
  };

  const handleUpdateInclusionTab = (activeInclusionTab: PrePaymentInclusionTab) => {
    saveDraft((prev) => ({
      ...prev,
      activeInclusionTab,
    }));
  };

  const handleToggleTerms = (termsAccepted: boolean) => {
    saveDraft((prev) => ({
      ...prev,
      termsAccepted,
    }));
  };

  const handleOpenModal = (modal: PrePaymentModalType) => {
    setState((prev) => ({ ...prev, activeModal: modal }));
  };

  const handleCloseModal = () => {
    setState((prev) => ({ ...prev, activeModal: null }));
  };

  const handleGoToStep = (step: 1 | 2 | 3 | 4) => {
    saveDraft((prev) => ({
      ...prev,
      step,
    }));
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("step", String(step));
      window.history.pushState(null, "", url.toString());
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleResumeEmail = (lookupEmail: string) => {
    // If the lookup matches the saved email or state, populate and jump to review
    if (state.email && state.email.toLowerCase() === lookupEmail) {
      handleCloseModal();
      handleGoToStep(3);
    } else {
      saveDraft((prev) => ({
        ...prev,
        email: lookupEmail,
        step: 1,
      }));
      handleCloseModal();
    }
  };

  const handlePay = async (options?: { createCheckoutSession?: boolean; is1AedTestMode?: boolean }) => {
    if (!state.fullName.trim() || !state.email.trim()) {
      setPayError("Full name and email address are required to finalize checkout.");
      return;
    }

    setPayError(null);
    setLoading(true);

    try {
      const isCouples = state.packageType === "COUPLES";
      const res = await fetch("/api/checkout/initial", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: state.fullName.trim(),
          email: state.email.trim().toLowerCase(),
          phoneNumber: state.phoneNumber.trim(),
          packageType: state.packageType,
          createCheckoutSession: Boolean(options?.createCheckoutSession),
          is1AedTestMode: Boolean(options?.is1AedTestMode),
          qualifications: {
            testatorAge21: state.primaryApplicant.age21 ?? true,
            nonUaeNational: state.primaryApplicant.nonUae ?? true,
            uaeAssets: state.primaryApplicant.uaeAssets ?? true,
            married: state.primaryApplicant.married ?? (isCouples ? true : false),
            childrenUnder18: state.primaryApplicant.children ?? false,
            partnerAge21: isCouples ? (state.partnerApplicant.age21 ?? true) : null,
            partnerNonUae: isCouples ? (state.partnerApplicant.nonUae ?? true) : null,
            partnerAssets: isCouples ? (state.partnerApplicant.uaeAssets ?? true) : null,
            partnerMarried: isCouples ? (state.partnerApplicant.married ?? true) : null,
            partnerChildrenUnder18: isCouples ? (state.partnerApplicant.children ?? false) : null,
          },
        }),
      });

      const data = await res.json();
      if (!data.success) {
        throw new Error(data.error || "Payment verification failed. Please try again.");
      }

      if (data.applicationId) {
        saveDraft({
          ...state,
          applicationId: data.applicationId,
        });
      }

      return data;
    } catch (err: any) {
      setPayError(err.message || "An unexpected error occurred during checkout.");
      throw err;
    } finally {
      setLoading(false);
    }
  };

  const handlePaymentConfirmed = async (data: any) => {
    const paymentId =
      data?.payment?.id ||
      data?.paymentId ||
      data?.transactionRef ||
      data?.applicationId;
    if (paymentId) {
      trackPurchaseCompleted({
        paymentId: String(paymentId),
        packageType: state.packageType,
        valueAed: state.packageType === "COUPLES" ? 1799 : 999,
      });
    }

    try {
      localStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch (e) {
      // ignore
    }

    await refreshUser();

    if (onSuccess) {
      onSuccess(data);
    } else {
      router.push(`/dashboard?appId=${data?.applicationId || ""}`);
    }
  };

  return (
    <div className="pre-wrapper">
      {/* Main Container */}
      <main id="main" className="pre-main">
        {/* 4-Step Stepper */}
        <PrePaymentProgress
          currentStep={state.step}
          onStepClick={(step) => handleGoToStep(step)}
        />

        {/* Dynamic Step View */}
        {state.step === 1 && (
          <Step1ChoosePackage
            state={state}
            onUpdatePackage={handleUpdatePackage}
            onUpdateApplicantEligibility={handleUpdateApplicantEligibility}
            onOpenHelp={() => handleOpenModal("help")}
            onNext={() => handleGoToStep(2)}
          />
        )}

        {state.step === 2 && (
          <Step2AboutYou
            state={state}
            onUpdateFullName={handleUpdateFullName}
            onUpdateApplicantDetails={handleUpdateApplicantDetails}
            onBack={() => handleGoToStep(1)}
            onNext={() => handleGoToStep(3)}
          />
        )}

        {state.step === 3 && (
          <Step3ReviewCheckout
            state={state}
            onUpdateEmail={handleUpdateEmail}
            onUpdatePhone={handleUpdatePhone}
            onVerifyEmail={handleVerifyEmail}
            onUpdateInclusionTab={handleUpdateInclusionTab}
            onEditDetails={() => handleGoToStep(2)}
            onEditPackage={() => handleGoToStep(1)}
            onOpenSample={() => handleOpenModal("sample")}
            onOpenHelp={() => handleOpenModal("help")}
            onNext={() => handleGoToStep(4)}
          />
        )}

        {state.step === 4 && (
          <Step4Payment
            state={state}
            onOpenSample={() => handleOpenModal("sample")}
            onOpenHelp={() => handleOpenModal("help")}
            onEditPackage={() => handleGoToStep(1)}
            onEditContact={() => handleGoToStep(3)}
            onPay={handlePay}
            onPaymentConfirmed={handlePaymentConfirmed}
            loading={loading}
            error={payError}
          />
        )}
      </main>

      {/* Botpress Webchat (Pre-payment Steps 1-3 only; unmounted on Step 4 & post-payment) */}
      <BotpressPrePaymentWidget enabled={state.step <= 3} />

      {/* Footer matching OWA official specification (no dead links) */}
      <OwaFooter />

      {/* Interactive Modals */}
      <PrePaymentModals
        activeModal={state.activeModal}
        onClose={handleCloseModal}
        onResumeEmail={handleResumeEmail}
      />
    </div>
  );
}

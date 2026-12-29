"use client";

import React, { useEffect, useState, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, Clock, ArrowRight, Loader2 } from "lucide-react";
import { MetaPixelPrePayment } from "@/components/analytics/MetaPixelPrePayment";
import { trackPurchaseCompleted } from "@/lib/analytics";
import { OwaFooter } from "@/components/common/OwaFooter";

function CheckoutConfirmedContent() {
  const searchParams = useSearchParams();
  const appId = searchParams.get("appId") || searchParams.get("applicationId") || "";

  const [loading, setLoading] = useState(true);
  const [paid, setPaid] = useState(false);
  const [packageType, setPackageType] = useState<string>("INDIVIDUAL");
  const [amountAed, setAmountAed] = useState<number>(999);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function verifyPayment() {
      try {
        const url = appId
          ? `/api/checkout/status?applicationId=${encodeURIComponent(appId)}`
          : "/api/checkout/status";
        const res = await fetch(url);
        const data = await res.json();
        if (!active) return;

        if (!res.ok || !data.success) {
          setErrorMsg(data.error || "Unable to verify payment status. Please sign in to check your application.");
          return;
        }

        const isPaid = Boolean(data.paid);
        const resolvedAmount =
          typeof data.amountAed === "number"
            ? data.amountAed
            : data.packageType === "COUPLES"
            ? 1799
            : 999;
        setPaid(isPaid);
        setPackageType(data.packageType || "INDIVIDUAL");
        setAmountAed(resolvedAmount);

        if (isPaid && resolvedAmount > 1) {
          const paymentId = String(data.transactionRef || data.applicationId || appId);
          if (paymentId) {
            trackPurchaseCompleted({
              paymentId,
              packageType: data.packageType,
              valueAed: resolvedAmount,
            });
          }
        }
      } catch {
        if (active) {
          setErrorMsg("Network error while verifying payment.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    verifyPayment();
    return () => {
      active = false;
    };
  }, [appId]);

  const dashboardHref = appId
    ? `/dashboard?appId=${encodeURIComponent(appId)}`
    : "/dashboard";

  return (
    <div className="min-h-[82vh] bg-[#FAF9F6] text-[#29213F] flex flex-col justify-between">
      <MetaPixelPrePayment trackStepChanges={false} />

      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="max-w-lg w-full bg-[#FFFEFA] border border-[#E4DFEE] rounded-2xl p-8 shadow-2xs text-center space-y-5">
          {loading ? (
            <div className="py-8 flex flex-col items-center gap-3">
              <Loader2 className="w-8 h-8 animate-spin text-[#6243AD]" />
              <p className="text-sm text-gray-600">Verifying your payment...</p>
            </div>
          ) : paid ? (
            <>
              <div className="w-12 h-12 rounded-full bg-[#EDF5F0] text-[#366D58] flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div className="space-y-1.5">
                <div className="text-[10px] tracking-widest uppercase font-bold text-[#366D58] font-mono">
                  PAYMENT CONFIRMED
                </div>
                <h1 className="font-serif text-2xl sm:text-3xl font-normal text-[#29213F]">
                  Your Will questionnaire is unlocked
                </h1>
                <p className="text-xs sm:text-sm text-gray-600 leading-relaxed">
                  We have confirmed your {packageType === "COUPLES" ? "Wills for Couples" : "Individual Will"} preparation fee (AED {amountAed.toLocaleString("en-US")}).
                </p>
              </div>
              <Link
                href={dashboardHref}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#6243AD] hover:bg-[#443074] text-white text-xs font-bold shadow-sm transition-all"
              >
                <span>Open your Will questionnaire</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </>
          ) : (
            <>
              <div className="w-12 h-12 rounded-full bg-[#FFF4E5] text-[#95652B] flex items-center justify-center mx-auto">
                <Clock className="w-6 h-6" />
              </div>
              <div className="space-y-1.5">
                <div className="text-[10px] tracking-widest uppercase font-bold text-[#95652B] font-mono">
                  PAYMENT PENDING
                </div>
                <h1 className="font-serif text-2xl font-normal text-[#29213F]">
                  Waiting for payment confirmation
                </h1>
                <p className="text-xs sm:text-sm text-gray-600 leading-relaxed">
                  {errorMsg ||
                    "If your bank shows a charge and your questionnaire is still locked, contact our team before trying another payment."}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                <Link
                  href="/start?step=4"
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#6243AD] hover:bg-[#443074] text-white text-xs font-semibold"
                >
                  <span>Return to payment</span>
                </Link>
                <a
                  href="https://wa.me/message/LSVU6M6BKVASD1"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#E4DFEE] bg-white text-xs font-semibold text-[#29213F] hover:border-[#6243AD]"
                >
                  <span>Get payment help on WhatsApp</span>
                </a>
              </div>
            </>
          )}
        </div>
      </main>

      <OwaFooter />
    </div>
  );
}

export default function CheckoutConfirmedPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#FAF9F6] flex items-center justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-[#6243AD]" />
        </div>
      }
    >
      <CheckoutConfirmedContent />
    </Suspense>
  );
}


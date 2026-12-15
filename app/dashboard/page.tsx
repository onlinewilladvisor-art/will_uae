"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  FileText,
  CheckCircle2,
  Shield,
  CreditCard,
  Building,
  ArrowRight,
  Eye,
  MessageSquare,
  Lock,
  Clock,
  Sparkles,
  AlertTriangle,
  ChevronRight,
  Check,
  User,
  ExternalLink,
  Users,
  Settings,
  LogOut,
  X,
} from "lucide-react";
import { useOwaStore } from "@/store/useOwaStore";
import { ApplicationStatus } from "@prisma/client";
import { OwaSectionId } from "@/types/owa";
import { OwaFooter } from "@/components/common/OwaFooter";
import { CustomerSubNav } from "@/components/navigation/CustomerSubNav";
import { useAuth } from "@/context/AuthContext";
import { AccountSettingsModal } from "@/components/account/AccountSettingsModal";
import { trackPurchaseCompleted } from "@/lib/analytics";

const CHECKLIST_SECTIONS: { id: OwaSectionId; title: string; subtitle: string }[] = [
  {
    id: "details",
    title: "Your details",
    subtitle: "Identity, documents and residential address",
  },
  {
    id: "children",
    title: "Children",
    subtitle: "Up to five children under 18",
  },
  {
    id: "executors",
    title: "Executors",
    subtitle: "The people who will carry out your wishes",
  },
  {
    id: "guardians",
    title: "Guardians",
    subtitle: "Permanent, substitute and optional temporary",
  },
  {
    id: "beneficiaries",
    title: "Beneficiaries",
    subtitle: "Primary shares and shared substitutes",
  },
  {
    id: "review",
    title: "Signature and verify",
    subtitle: "Upload signature and verify appointments",
  },
];

const STAGE_LABELS: Record<ApplicationStatus, { label: string; desc: string; pillColor: string }> = {
  IN_PROGRESS: {
    label: "Make your wishes clear.",
    desc: "Add the people who matter, choose their roles, and review your draft. You can save and return whenever you need.",
    pillColor: "bg-[#F0EBF9] text-[#6243AD] border-[#DFD2EF]",
  },
  DRAFT_READY: {
    label: "Your draft is ready for submission.",
    desc: "Your draft has been generated. Ready to proceed to the court registry fee submission.",
    pillColor: "bg-[#FFF4E5] text-[#95652B] border-[#F2D7B2]",
  },
  COURT_FEE_PENDING: {
    label: "Court registration fee due.",
    desc: "Please settle Milestone 2 (AED 950/1,900) to submit your application for court verification.",
    pillColor: "bg-[#FFF4E5] text-[#95652B] border-[#F2D7B2]",
  },
  AWAITING_ADMIN_VERIFICATION: {
    label: "Awaiting court verification.",
    desc: "Court fee received. Your bilingual will is locked and undergoing legal review.",
    pillColor: "bg-[#F0EBF9] text-[#6243AD] border-[#DFD2EF]",
  },
  UNDER_ADMIN_REVIEW: {
    label: "Under legal review.",
    desc: "Our ADJD court specialists are verifying Arabic transliterations and attached documents.",
    pillColor: "bg-[#EEF2F6] text-[#29213F] border-[#D4DCE5]",
  },
  ACTION_REQUIRED: {
    label: "Action required on your application.",
    desc: "The court administrator has requested additional clarification or updated document scans.",
    pillColor: "bg-[#FDEAEA] text-[#BE4743] border-[#F5C2C0] font-bold",
  },
  READY_FOR_SUBMISSION: {
    label: "Ready for court filing.",
    desc: "All quality checks passed. Application is queued for direct Abu Dhabi Judicial Department filing.",
    pillColor: "bg-[#E7F0EB] text-[#366D58] border-[#BCD4C7]",
  },
  SUBMITTED_TO_ADJD: {
    label: "Submitted to ADJD Civil Court.",
    desc: "Officially lodged with the Abu Dhabi Civil Family Court registry.",
    pillColor: "bg-[#0B1528] text-white border-[#0B1528]",
  },
  REGISTRATION_COMPLETED: {
    label: "Court registration completed.",
    desc: "Your Non-Muslim Will is officially registered and attested under Abu Dhabi Law No. 14 of 2021.",
    pillColor: "bg-[#E7F0EB] text-[#366D58] border-[#BCD4C7] font-bold",
  },
};

function DashboardContent() {
  const router = useRouter();
  const { user, loading: authLoading, signOut } = useAuth();
  const searchParams = useSearchParams();
  const paymentNotification = searchParams.get("payment");

  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<"profile" | "email">("profile");
  const [isReceiptOpen, setIsReceiptOpen] = useState(false);

  const {
    application,
    applicationId,
    activeWillIndex,
    setActiveWillIndex,
    setApplication,
    setApplicationId,
    isSectionComplete,
    loadApplicationFromDb,
  } = useOwaStore();

  const [loading, setLoading] = useState(true);
  const [appData, setAppData] = useState<any>(null);

  useEffect(() => {
    const rawAppId = searchParams.get("appId") || searchParams.get("applicationId") || applicationId;
    const appIdToLoad = rawAppId && !rawAppId.startsWith("draft-") ? rawAppId : null;

    if (!authLoading && !user && !appIdToLoad) {
      router.push("/auth/signin?redirect=/dashboard");
      return;
    }

    if (appIdToLoad) {
      const verifyIfNeeded =
        paymentNotification === "nomod_return"
          ? fetch(`/api/checkout/status?applicationId=${encodeURIComponent(appIdToLoad)}`).catch(() => null)
          : Promise.resolve(null);

      verifyIfNeeded
        .then(() => fetch(`/api/applications/${appIdToLoad}`))
        .then((res) => {
          if (res.status === 401) {
            router.push("/auth/signin?redirect=/dashboard");
            return null;
          }
          return res.json();
        })
        .then((data) => {
          if (data?.success && data.application) {
            setAppData(data.application);
            setApplication(data.application);
            setApplicationId(data.application.id);
          }
        })
        .catch((err) => console.error("Failed to load application:", err))
        .finally(() => setLoading(false));
    } else {
      fetch("/api/applications/current")
        .then((res) => {
          if (res.status === 401) {
            router.push("/auth/signin?redirect=/dashboard");
            return null;
          }
          return res.json();
        })
        .then((data) => {
          if (data?.success && data.application) {
            setAppData(data.application);
            setApplication(data.application);
            setApplicationId(data.application.id);
          }
        })
        .catch((err) => console.error("Failed to load current application:", err))
        .finally(() => setLoading(false));
    }
  }, [applicationId, searchParams, user, authLoading, router]);

  const activeApp = appData || application;
  const stage = (activeApp?.status as ApplicationStatus) || "IN_PROGRESS";
  const stageInfo = STAGE_LABELS[stage] || STAGE_LABELS.IN_PROGRESS;

  const isCouples = activeApp?.packageType === "COUPLES";
  const normalizedWillIndex = activeWillIndex === 2 ? 2 : 1;
  const primaryWill = activeApp?.wills?.find((w: any) => w.willIndex === 1) || activeApp?.wills?.[0];
  const partnerWill = activeApp?.wills?.find((w: any) => w.willIndex === 2) || activeApp?.wills?.[1];
  const currentWill = normalizedWillIndex === 2 ? (partnerWill || primaryWill) : primaryWill;

  const testatorName =
    currentWill?.testatorPerson?.fullName ||
    (normalizedWillIndex === 2 ? "Partner 2" : activeApp?.account?.fullName || "You");
  const partnerName = partnerWill?.testatorPerson?.fullName || "Partner";

  const payments = activeApp?.payments || [];
  const initialPayment = payments.find((p: any) => p.milestone === "INITIAL_SERVICE_FEE");
  const courtPayment = payments.find((p: any) => p.milestone === "COURT_FEE");
  const isOwaFeePaid = Boolean(
    initialPayment?.status === "COMPLETED" ||
    activeApp?.isPaid ||
    activeApp?.payments?.some((p: any) => p.status === "COMPLETED")
  );

  // Fire Purchase once when returning from Nomod hosted checkout with a confirmed payment
  useEffect(() => {
    if (paymentNotification !== "nomod_return" || !isOwaFeePaid) return;
    const completedPayment =
      (initialPayment?.status === "COMPLETED" ? initialPayment : null) ||
      payments.find((p: any) => p.status === "COMPLETED");
    const paymentId = completedPayment?.id || completedPayment?.transactionRef;
    if (!paymentId) return;
    trackPurchaseCompleted({
      paymentId: String(paymentId),
      packageType: activeApp?.packageType,
      valueAed: activeApp?.packageType === "COUPLES" ? 1799 : 999,
    });
  }, [paymentNotification, isOwaFeePaid, initialPayment, payments, activeApp?.packageType]);
  const isCourtFeePaid = Boolean(
    courtPayment?.status === "COMPLETED" ||
    primaryWill?.courtPaymentVerified ||
    [
      "AWAITING_ADMIN_VERIFICATION",
      "UNDER_ADMIN_REVIEW",
      "READY_FOR_SUBMISSION",
      "SUBMITTED_TO_ADJD",
      "REGISTRATION_COMPLETED",
    ].includes(stage)
  );

  const isLocked = [
    "AWAITING_ADMIN_VERIFICATION",
    "UNDER_ADMIN_REVIEW",
    "READY_FOR_SUBMISSION",
    "SUBMITTED_TO_ADJD",
    "REGISTRATION_COMPLETED",
  ].includes(stage);

  // Calculate completed sections count
  const completedCount = useMemo(() => {
    let count = 0;
    for (const sec of CHECKLIST_SECTIONS) {
      if (sec.id === "review") {
        if (currentWill?.confirmedAt || stage !== "IN_PROGRESS") count++;
      } else if (isSectionComplete(sec.id)) {
        count++;
      }
    }
    return count;
  }, [currentWill, isSectionComplete, stage]);

  // Determine next incomplete section
  const nextSection = useMemo(() => {
    for (const sec of CHECKLIST_SECTIONS) {
      if (sec.id !== "review" && !isSectionComplete(sec.id)) {
        return sec.id;
      }
    }
    return "review";
  }, [isSectionComplete]);

  const queryParamStr = activeApp?.id
    ? `?applicationId=${activeApp.id}&willIndex=${normalizedWillIndex}`
    : `?willIndex=${normalizedWillIndex}`;

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#29213F]">
      <CustomerSubNav />
      {/* Main Container */}
      <main className="max-w-6xl mx-auto px-4 sm:px-8 py-8 space-y-6">
        {/* Breadcrumb, Welcome Title & Couples Switcher */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="text-[11px] text-gray-400 font-medium mb-1">
              My application <span className="px-1.5 text-gray-300">/</span> Overview
            </div>
            <div className="text-[10px] tracking-widest uppercase font-bold text-[#6243AD] mb-1 font-mono">
              YOUR OWA WORKSPACE
            </div>
            <h1 className="font-serif text-3xl sm:text-4xl font-normal text-[#29213F]">
              Your Will, one step at a time.
            </h1>
            <p className="text-xs sm:text-sm text-gray-500 mt-1 max-w-xl">
              {testatorName && testatorName !== "You" ? `Welcome back, ${testatorName.split(" ")[0]}.` : "Welcome back to your workspace."} Everything you need to prepare your{" "}
              {isCouples ? "two Wills" : "Will"} is here.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            {isCouples && (
              <div className="flex items-center gap-1.5 bg-[#F7F4FC] border border-[#E4DFEE] p-1.5 rounded-xl text-xs font-medium">
                <button
                  type="button"
                  onClick={() => setActiveWillIndex(1)}
                  className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                    normalizedWillIndex === 1
                      ? "bg-[#6243AD] text-white font-bold shadow-2xs"
                      : "text-gray-600 hover:text-[#29213F]"
                  }`}
                >
                  Will 1: {primaryWill?.testatorPerson?.fullName?.split(" ")[0] || "Partner 1"}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveWillIndex(2)}
                  className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                    normalizedWillIndex === 2
                      ? "bg-[#6243AD] text-white font-bold shadow-2xs"
                      : "text-gray-600 hover:text-[#29213F]"
                  }`}
                >
                  Will 2: {partnerWill?.testatorPerson?.fullName?.split(" ")[0] || "Partner 2"}
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                setSettingsTab("profile");
                setIsSettingsOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E5E0D8] bg-white hover:bg-[#FAF9F6] text-xs font-semibold text-[#0B1528] shadow-2xs transition-colors"
            >
              <Settings className="w-3.5 h-3.5 text-[#A37E44]" />
              <span>Account Settings</span>
            </button>

            <button
              type="button"
              onClick={() => signOut()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-xs font-semibold text-red-700 transition-colors"
              title="Sign out of your session"
            >
              <LogOut className="w-3.5 h-3.5 text-red-600" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>

        {/* Payment Celebration Toast */}
        {paymentNotification === "court_fee_success" && (
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 flex items-center justify-between gap-3 shadow-2xs">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              <div>
                <span className="font-bold text-xs sm:text-sm">
                  Court Registration Fee Successfully Paid!
                </span>
                <p className="text-xs text-emerald-800/80">
                  Your application has transitioned to Stage 4: Awaiting Admin Verification.
                </p>
              </div>
            </div>
            <span className="text-xs font-bold font-mono bg-emerald-200 text-emerald-900 px-2.5 py-1 rounded-lg">
              AED {isCouples ? "1,900" : "950"} Settled
            </span>
          </div>
        )}

        {/* 2-Column Responsive Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          {/* Main Column (Hero + Checklist + Draft Card) */}
          <div className="lg:col-span-2 space-y-6">
            {/* Hero Card with Radial Ornament */}
            <div className="relative bg-[#F0EBF9] border border-[#DFD2EF] rounded-2xl p-6 sm:p-8 overflow-hidden shadow-card-soft">
              <div className="hero-ornament" />

              <div className="relative z-10 space-y-4">
                {/* Badges */}
                <div className="flex flex-wrap items-center gap-2.5">
                  {isOwaFeePaid ? (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-[#EDF5F0] text-[#366D58]">
                      <Check className="w-3.5 h-3.5 text-[#366D58]" />
                      OWA fee paid
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-[#FFF4E5] text-[#95652B] border border-[#F2D7B2]">
                      Payment pending
                    </span>
                  )}
                  <span className="text-xs text-gray-500 font-medium">
                    {isCouples ? "Couples package" : "Individual package"}
                  </span>
                </div>

                {/* Main Heading */}
                <div>
                  <h2 className="font-serif text-2xl sm:text-3xl font-normal text-[#29213F]">
                    {stageInfo.label}
                  </h2>
                  <p className="text-xs sm:text-sm text-gray-600 mt-1 max-w-lg leading-relaxed">
                    {stageInfo.desc}
                  </p>
                </div>

                {/* Primary CTA */}
                <div className="pt-2">
                  {stage === "IN_PROGRESS" && (
                    <Link
                      href={`/wizard/${nextSection}${queryParamStr}`}
                      className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-[#6243AD] hover:bg-[#443074] text-white text-xs font-bold rounded-lg shadow-sm transition-all"
                    >
                      <span>
                        {completedCount === 6 ? "Review questionnaire" : "Continue your questionnaire"}
                      </span>
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                  )}

                  {(stage === "COURT_FEE_PENDING" || stage === "DRAFT_READY") && (
                    <Link
                      href={`/checkout/court-fee${queryParamStr}`}
                      className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-[#BE4743] hover:bg-[#9E3431] text-white text-xs font-bold rounded-lg shadow-sm transition-all"
                    >
                      <span>Pay Court Fee (AED {isCouples ? "1,900" : "950"}) & Submit</span>
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                  )}

                  {stage === "ACTION_REQUIRED" && (
                    <Link
                      href="/dashboard/support"
                      className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-[#BE4743] hover:bg-[#9E3431] text-white text-xs font-bold rounded-lg shadow-sm transition-all"
                    >
                      <span>View OWA Request</span>
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                  )}

                  {isLocked && (
                    <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white/80 border border-[#DFD2EF] text-[#6243AD] text-xs font-semibold">
                      <Lock className="w-4 h-4 text-[#6243AD]" />
                      <span>Application under judicial review</span>
                    </div>
                  )}
                </div>

                {/* Progress Bar & Status */}
                <div className="pt-3 border-t border-[#DFD2EF]/60">
                  <div className="flex items-center justify-between text-xs text-gray-600 mb-2">
                    <span className="font-medium">
                      {completedCount} of 6 sections complete
                      {isCouples && ` · ${testatorName.split(" ")[0]}'s Will`}
                    </span>
                    {stage === "SUBMITTED_TO_ADJD" || stage === "REGISTRATION_COMPLETED" ? (
                      <span className="text-[11px] text-[#366D58] font-semibold flex items-center gap-1">
                        ✓ Saved to Abu Dhabi Civil Registry
                      </span>
                    ) : (
                      <span className="text-[11px] text-gray-500 font-medium flex items-center gap-1">
                        ✓ Draft progress saved
                      </span>
                    )}
                  </div>
                  <div className="h-1.5 w-full bg-[#E6DFED] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#6243AD] transition-all duration-500 rounded-full"
                      style={{ width: `${(completedCount / 6) * 100}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Preparation Checklist Card */}
            <div className="bg-[#FFFEFA] border border-[#E4DFEE] rounded-2xl shadow-card-soft overflow-hidden">
              <div className="px-6 py-4 border-b border-[#E4DFEE] flex items-center justify-between">
                <h3 className="font-semibold text-sm text-[#29213F]">
                  Your preparation checklist
                </h3>
                <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${stageInfo.pillColor}`}>
                  {stage.replace(/_/g, " ")}
                </span>
              </div>

              <div className="divide-y divide-[#EEE9F3]">
                {CHECKLIST_SECTIONS.map((sec, idx) => {
                  const isDone = sec.id === "review"
                    ? Boolean(currentWill?.confirmedAt || stage !== "IN_PROGRESS")
                    : isSectionComplete(sec.id);

                  return (
                    <div
                      key={sec.id}
                      className="px-6 py-3.5 flex items-center justify-between gap-4 hover:bg-[#FAF9FC] transition-colors"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <span
                          className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-semibold shrink-0 ${
                            isDone
                              ? "bg-[#E7F0EB] text-[#366D58]"
                              : "bg-[#F7F4FC] text-gray-500 border border-[#E4DFEE]"
                          }`}
                        >
                          {isDone ? "✓" : idx + 1}
                        </span>
                        <div className="min-w-0">
                          <strong className="text-xs font-semibold text-[#29213F] block truncate">
                            {sec.title}
                          </strong>
                          <span className="text-[11px] text-gray-500 block truncate">
                            {sec.subtitle}
                          </span>
                        </div>
                      </div>

                      <Link
                        href={`/wizard/${sec.id}${queryParamStr}`}
                        className="text-xs font-semibold text-[#6243AD] hover:underline shrink-0"
                      >
                        Open →
                      </Link>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Draft Access Card */}
            <div className="bg-[#FFFEFA] border border-[#E4DFEE] rounded-2xl p-6 shadow-card-soft flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="text-[10px] tracking-wider uppercase font-bold text-[#6243AD] font-mono">
                  LATEST DRAFT · VERSION {currentWill?.version || 1} · View-Only
                </div>
                <h3 className="font-serif text-lg font-bold text-[#29213F]">
                  {completedCount >= 5 || stage !== "IN_PROGRESS"
                    ? "Your bilingual court draft is ready"
                    : `Draft in preparation (${completedCount} of 6 sections complete)`}
                </h3>
                <p className="text-xs text-gray-500 leading-relaxed max-w-md">
                  {completedCount >= 5 || stage !== "IN_PROGRESS"
                    ? "View your choices formatted in the statutory Abu Dhabi Civil Family Court side-by-side template (English LTR / Arabic RTL)."
                    : "Complete your questionnaire to review your final bilingual Abu Dhabi Civil Family Court Will draft."}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {currentWill && (
                  <Link
                    href={`/will/${currentWill.id}`}
                    className="px-4 py-2.5 bg-white border border-[#E4DFEE] hover:border-[#6243AD] text-[#6243AD] text-xs font-bold rounded-lg shadow-2xs inline-flex items-center gap-1.5 transition-all"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>{completedCount >= 5 ? "View court draft →" : "Preview draft →"}</span>
                  </Link>
                )}
              </div>
            </div>
          </div>

          {/* Sidebar Column (What happens next + Payments + Support) */}
          <div className="space-y-6">
            {/* What Happens Next Card */}
            <div className="bg-[#FFFEFA] border border-[#E4DFEE] rounded-2xl p-6 shadow-card-soft space-y-4">
              <div className="text-[10px] tracking-wider uppercase font-bold text-gray-400 font-mono">
                WHAT HAPPENS NEXT
              </div>

              <div className="space-y-4 relative">
                {[
                  {
                    title: "Complete your questionnaire",
                    desc: "Your people, documents and wishes",
                  },
                  {
                    title: "OWA checks your application",
                    desc: "Manual review of all details and documents",
                  },
                  {
                    title: "Pay ADJD directly",
                    desc: "AED 950 per Will, when instructed",
                  },
                  {
                    title: "Court registration completed",
                    desc: "Court or admin delivers the registered Will",
                  },
                ].map((st, i) => (
                  <div key={st.title} className="flex items-start gap-3 relative">
                    <span className="w-5 h-5 rounded-full bg-[#F7F4FC] border border-[#E4DFEE] text-gray-600 text-[11px] font-bold flex items-center justify-center shrink-0 z-10">
                      {i + 1}
                    </span>
                    <div className="space-y-0.5">
                      <strong className="text-xs font-semibold text-[#29213F] block">
                        {st.title}
                      </strong>
                      <p className="text-[11px] text-gray-500 leading-tight">
                        {st.desc}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Your Payments Card */}
            <div className="bg-[#FFFEFA] border border-[#E4DFEE] rounded-2xl p-6 shadow-card-soft space-y-3">
              <div className="text-[10px] tracking-wider uppercase font-bold text-gray-400 font-mono">
                YOUR PAYMENTS
              </div>

              <div className="flex items-center justify-between text-xs pt-1">
                <span className="text-gray-600">OWA preparation fee</span>
                <strong className="font-bold text-[#29213F] font-mono">
                  AED {isCouples ? "1,799" : "999"}
                </strong>
              </div>

              {isOwaFeePaid ? (
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#EDF5F0] text-[#366D58]">
                    ✓ Paid · receipt verified
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsReceiptOpen(true)}
                    className="text-xs font-semibold text-[#6243AD] hover:underline cursor-pointer"
                  >
                    View receipt →
                  </button>
                </div>
              ) : (
                <Link
                  href="/start?step=4"
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#FFF4E5] text-[#95652B] border border-[#F2D7B2] hover:underline"
                >
                  Pending · Complete payment →
                </Link>
              )}

              <hr className="border-t border-[#E4DFEE] my-2" />

              <div className="space-y-1">
                <strong className="text-xs font-bold text-[#29213F] block">
                  Court fee paid separately
                </strong>
                <p className="text-[11px] text-gray-500 leading-relaxed">
                  AED {isCouples ? "1,900 for two Wills" : "950 for one Will"}, payable directly to ADJD. This amount is not collected by OWA.
                </p>
              </div>

              <Link
                href={`/checkout/court-fee${queryParamStr}`}
                className="text-xs font-semibold text-[#6243AD] hover:underline inline-flex items-center gap-1 pt-1"
              >
                <span>View court payment guidance →</span>
              </Link>
            </div>

            {/* In-App Support Callout Box */}
            <div className="bg-[#F7F4FC] border border-[#E4DFEE] rounded-2xl p-6 shadow-card-soft space-y-2">
              <div className="flex items-center gap-2 text-[#6243AD]">
                <MessageSquare className="w-4 h-4" />
                <strong className="text-xs font-bold text-[#29213F]">
                  A little help along the way
                </strong>
              </div>
              <p className="text-[11px] text-gray-500 leading-relaxed">
                Questions or missing documents? Our Abu Dhabi legal specialists are here to guide you.
              </p>
              <Link
                href="/dashboard/support"
                className="text-xs font-bold text-[#6243AD] hover:underline inline-flex items-center gap-1 pt-1"
              >
                <span>Raise a support ticket →</span>
              </Link>
            </div>
          </div>
        </div>
      </main>

      {/* Footer matching owa-platform-prototype.html */}
      <OwaFooter />

      {/* Account Settings & Security Modal */}
      <AccountSettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        initialTab={settingsTab}
      />

      {/* OWA Payment Receipt Modal (Page 10) */}
      {isReceiptOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="owa-receipt-title"
          onClick={() => setIsReceiptOpen(false)}
        >
          <div
            className="bg-white border border-[#E4DFEE] rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#EEE9F3] pb-3">
              <div>
                <div className="text-[10px] tracking-wider uppercase font-bold text-[#6243AD] font-mono">
                  PAYMENT RECEIPT
                </div>
                <h3 id="owa-receipt-title" className="font-serif text-lg font-bold text-[#29213F]">
                  Online Wills Advisor
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsReceiptOpen(false)}
                className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100"
                aria-label="Close receipt"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="flex justify-between py-1 border-b border-gray-100">
                <span className="text-gray-500">Package</span>
                <strong className="text-[#29213F]">
                  {isCouples ? "Wills for Couples (2 Wills)" : "Individual Will"}
                </strong>
              </div>
              <div className="flex justify-between py-1 border-b border-gray-100">
                <span className="text-gray-500">Amount Paid</span>
                <strong className="text-[#29213F] font-mono">
                  AED {initialPayment?.amountAed ? Number(initialPayment.amountAed).toLocaleString("en-US") : isCouples ? "1,799" : "999"}
                </strong>
              </div>
              <div className="flex justify-between py-1 border-b border-gray-100">
                <span className="text-gray-500">Status</span>
                <span className="font-bold text-[#366D58]">Verified · Paid</span>
              </div>
              <div className="flex justify-between py-1 border-b border-gray-100">
                <span className="text-gray-500">Reference</span>
                <span className="font-mono text-[#29213F]">
                  {initialPayment?.transactionRef || activeApp?.id}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-gray-100">
                <span className="text-gray-500">Date</span>
                <span className="text-[#29213F]">
                  {initialPayment?.createdAt
                    ? new Date(initialPayment.createdAt).toLocaleDateString("en-GB", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      })
                    : "Verified"}
                </span>
              </div>
              <p className="text-[11px] text-gray-500 pt-1 leading-relaxed">
                Collected via Nomod by Juris Zone Corporate Services Provider (CSP) CO. LLC on behalf of Online Wills Advisor (SP LEGAL FZ LLC).
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-3.5 py-2 rounded-lg border border-[#E4DFEE] text-xs font-semibold text-[#29213F] hover:bg-[#FAF9FC]"
              >
                Print receipt
              </button>
              <button
                type="button"
                onClick={() => setIsReceiptOpen(false)}
                className="px-4 py-2 rounded-lg bg-[#6243AD] text-white text-xs font-semibold hover:bg-[#443074]"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function DashboardPage() {
  return (
    <React.Suspense
      fallback={
        <div className="min-h-screen bg-[#FAF9F6] flex items-center justify-center p-8 text-gray-400">
          Loading Dashboard...
        </div>
      }
    >
      <DashboardContent />
    </React.Suspense>
  );
}

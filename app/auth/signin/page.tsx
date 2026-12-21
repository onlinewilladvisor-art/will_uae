"use client";

import React from "react";
import Link from "next/link";
import { OtpVerificationCard } from "@/components/auth/OtpVerificationCard";
import { ArrowRight } from "lucide-react";

export default function SignInPage() {
  return (
    <div className="min-h-[82vh] bg-[#FAF9F6] text-[#29213F] py-10 px-4 sm:px-6 flex flex-col justify-center">
      <div className="max-w-md w-full mx-auto space-y-5">
        {/* Header */}
        <div className="text-center space-y-1.5">
          <div className="text-[10px] tracking-widest uppercase font-bold text-[#6243AD] font-mono">
            YOUR OWA WORKSPACE
          </div>
          <h1 className="font-serif text-3xl font-normal text-[#29213F]">
            Welcome back
          </h1>
          <p className="text-xs text-gray-500">
            Sign in with your verified email to continue your Abu Dhabi Civil Family Court Will.
          </p>
        </div>

        <OtpVerificationCard />

        {/* Start Application CTA */}
        <div className="p-4 rounded-2xl bg-[#FFFEFA] border border-[#E4DFEE] shadow-2xs flex items-center justify-between gap-3">
          <div className="text-left">
            <div className="text-xs font-semibold text-[#29213F]">New to Online Wills Advisor?</div>
            <div className="text-[11px] text-gray-500">Start your ADJD Will application in minutes</div>
          </div>
          <Link
            href="/start"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#F7F4FC] hover:bg-[#F0EBF9] border border-[#E4DFEE] text-xs font-semibold text-[#6243AD] transition-colors shrink-0"
          >
            <span>Start Will</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {/* Recovery Help for Locked-Out or Payment Issues */}
        <div className="p-4 rounded-2xl bg-[#F7F4FC] border border-[#DFD2EF] space-y-2.5 text-left">
          <div className="text-xs font-semibold text-[#29213F]">
            Need help with a payment or sign-in issue?
          </div>
          <p className="text-[11px] text-gray-600 leading-relaxed">
            Use the email you verified at checkout. If you still can&apos;t access your account, ask our team for help.
          </p>
          <a
            href="https://wa.me/message/LSVU6M6BKVASD1"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#6243AD] hover:bg-[#443074] text-white text-xs font-semibold transition-colors"
          >
            <span>Ask our team on WhatsApp</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>
    </div>
  );
}

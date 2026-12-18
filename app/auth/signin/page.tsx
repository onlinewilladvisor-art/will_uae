"use client";

import React, { useState } from "react";
import Link from "next/link";
import { OtpVerificationCard } from "@/components/auth/OtpVerificationCard";
import { AuthCard } from "@/components/auth/AuthCard";
import { Lock, Mail, ArrowRight, ShieldCheck, AlertCircle, Loader2, UserPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";

export default function SignInPage() {
  const router = useRouter();
  const { refreshUser } = useAuth();
  const [mode, setMode] = useState<"OTP" | "PASSWORD">("OTP");

  // Legacy password state
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setLoading(true);

    try {
      const res = await fetch("/api/auth/signin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const data = await res.json();
      if (!res.ok) {
        setErrorMessage(data.error || "Failed to sign in. Please check your credentials.");
        setLoading(false);
        return;
      }

      await refreshUser();
      router.push("/dashboard");
    } catch {
      setErrorMessage("Network error occurred. Please try again.");
      setLoading(false);
    }
  };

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
            Sign in to continue your Abu Dhabi Civil Family Court Will.
          </p>
        </div>

        {/* Mode Switcher */}
        <div className="flex rounded-xl p-1 bg-[#F7F4FC] border border-[#E4DFEE] text-xs font-semibold">
          <button
            type="button"
            onClick={() => setMode("OTP")}
            className={`flex-1 py-2.5 rounded-lg transition-all cursor-pointer ${
              mode === "OTP"
                ? "bg-[#6243AD] text-white shadow-2xs"
                : "text-gray-600 hover:text-[#29213F]"
            }`}
          >
            Email Code (Passwordless)
          </button>
          <button
            type="button"
            onClick={() => setMode("PASSWORD")}
            className={`flex-1 py-2.5 rounded-lg transition-all cursor-pointer ${
              mode === "PASSWORD"
                ? "bg-[#6243AD] text-white shadow-2xs"
                : "text-gray-600 hover:text-[#29213F]"
            }`}
          >
            Password
          </button>
        </div>

        {mode === "OTP" ? (
          <OtpVerificationCard />
        ) : (
          <AuthCard
            title="Sign in with Password"
            subtitle="Direct access with your registered email and password."
          >
            <form onSubmit={handlePasswordSubmit} className="space-y-4">
              {errorMessage && (
                <div className="p-3 rounded-xl bg-[#FDEAEA] border border-[#F5C2C0] text-xs text-[#BE4743] flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMessage}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#29213F] uppercase tracking-wider mb-1">
                  Email
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E4DFEE] bg-white text-sm text-[#29213F] focus:outline-none focus:border-[#6243AD]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#29213F] uppercase tracking-wider mb-1">
                  Password
                </label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E4DFEE] bg-white text-sm text-[#29213F] focus:outline-none focus:border-[#6243AD]"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-xl bg-[#6243AD] hover:bg-[#443074] text-white text-xs font-bold uppercase tracking-wider transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 shadow-sm"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Signing in...</span>
                  </>
                ) : (
                  <>
                    <span>Sign In</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          </AuthCard>
        )}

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

        {/* Recovery Help for Locked-Out or Payment Issues (Page 8) */}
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

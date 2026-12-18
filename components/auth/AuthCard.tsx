import React from "react";
import { Scale } from "lucide-react";
import Link from "next/link";

interface AuthCardProps {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footerText?: string;
  footerLinkText?: string;
  footerLinkHref?: string;
}

export function AuthCard({
  title,
  subtitle = "Abu Dhabi Civil Family Court Non-Muslim Will Preparation",
  children,
  footerText,
  footerLinkText,
  footerLinkHref,
}: AuthCardProps) {
  return (
    <div className="flex flex-col justify-center">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-[#FFFEFA] py-7 px-6 sm:px-8 rounded-2xl border border-[#E4DFEE] shadow-2xs">
          <div className="text-center mb-5">
            <h2 className="text-xl font-serif font-bold text-[#29213F]">
              {title}
            </h2>
            <p className="mt-1 text-xs text-gray-500">
              {subtitle}
            </p>
          </div>
          {children}

          {footerText && footerLinkText && footerLinkHref && (
            <div className="mt-6 pt-5 border-t border-[#EEE9F3] text-center text-xs text-gray-600">
              <span>{footerText} </span>
              <Link
                href={footerLinkHref}
                className="font-semibold text-[#6243AD] hover:underline transition-colors"
              >
                {footerLinkText}
              </Link>
            </div>
          )}
        </div>

        {/* Security badge at bottom */}
        <div className="mt-4 text-center text-[11px] text-gray-400">
          Encrypted session · 1-Year privacy policy · Official Court Form ADJD-NM1221-06-01
        </div>
      </div>
    </div>
  );
}

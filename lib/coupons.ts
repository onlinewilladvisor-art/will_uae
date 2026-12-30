import crypto from "crypto";

export interface CouponResolution {
  valid: boolean;
  codeType?: "FREE_0_AED" | "FIXED_1_AED";
  fixedAmountAed?: number;
  label?: string;
}

interface AttemptRecord {
  count: number;
  resetAt: number;
}

const COUPON_ATTEMPTS = new Map<string, AttemptRecord>();
const MAX_COUPON_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000;

function sha256Buffer(value: string): Buffer {
  return crypto.createHash("sha256").update(value).digest();
}

function timingSafeEqualNormalized(input: string, secret: string | undefined): boolean {
  const cleanSecret = (secret || "").trim().toUpperCase();
  if (!cleanSecret) return false;
  const cleanInput = input.trim().toUpperCase();
  return crypto.timingSafeEqual(sha256Buffer(cleanInput), sha256Buffer(cleanSecret));
}

function normalizeAllowlistEmail(email: string): string {
  const clean = email.trim().toLowerCase();
  const [local, domain] = clean.split("@");
  if (!local || !domain) return clean;
  // Normalize +tag aliases (e.g. name+capi2@gmail.com -> name@gmail.com)
  return `${local.split("+")[0]}@${domain}`;
}

function isEmailAllowedForInternalCoupon(email: string): boolean {
  const allowlistRaw = (process.env.INTERNAL_TEST_EMAILS || "").trim();
  if (!allowlistRaw) return true;
  const cleanEmail = email.trim().toLowerCase();
  const baseEmail = normalizeAllowlistEmail(cleanEmail);
  const allowed = allowlistRaw
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return allowed.some((entry) => entry === cleanEmail || normalizeAllowlistEmail(entry) === baseEmail);
}

export function checkCouponRateLimit(key: string): boolean {
  const now = Date.now();
  const record = COUPON_ATTEMPTS.get(key);
  return Boolean(record && record.resetAt > now && record.count >= MAX_COUPON_ATTEMPTS);
}

export function recordCouponFailure(key: string): void {
  const now = Date.now();
  const current = COUPON_ATTEMPTS.get(key);
  if (!current || current.resetAt <= now) {
    COUPON_ATTEMPTS.set(key, { count: 1, resetAt: now + WINDOW_MS });
  } else {
    COUPON_ATTEMPTS.set(key, { count: current.count + 1, resetAt: current.resetAt });
  }
}

export function clearCouponFailures(key: string): void {
  COUPON_ATTEMPTS.delete(key);
}

/**
 * Server-only coupon resolver.
 * Never hardcodes codes in source; reads high-entropy codes from server env vars.
 */
export function resolveCoupon(rawCode: string | undefined | null, email: string): CouponResolution {
  const code = (rawCode || "").trim();
  if (!code) return { valid: false };

  if (!isEmailAllowedForInternalCoupon(email)) {
    return { valid: false };
  }

  if (timingSafeEqualNormalized(code, process.env.INTERNAL_COUPON_0_AED)) {
    return {
      valid: true,
      codeType: "FREE_0_AED",
      fixedAmountAed: 0,
      label: "100% Complimentary Test Access (AED 0)",
    };
  }

  if (timingSafeEqualNormalized(code, process.env.INTERNAL_COUPON_1_AED)) {
    return {
      valid: true,
      codeType: "FIXED_1_AED",
      fixedAmountAed: 1,
      label: "Live Gateway Test Rate (AED 1)",
    };
  }

  return { valid: false };
}


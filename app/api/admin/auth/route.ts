import { NextRequest, NextResponse } from "next/server";
import {
  DEFAULT_ADMIN_EMAIL,
  DEFAULT_ADMIN_PASSWORD,
  createAdminSessionToken,
  setAdminSessionCookie,
  clearAdminSessionCookie,
  getAdminSession,
} from "@/lib/auth";

const ADMIN_ATTEMPTS = new Map<string, { count: number; resetAt: number }>();
const MAX_ADMIN_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000;

export async function POST(req: NextRequest) {
  try {
    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("x-real-ip") ||
      "unknown";
    const now = Date.now();
    const record = ADMIN_ATTEMPTS.get(ip);
    if (record && record.resetAt > now && record.count >= MAX_ADMIN_ATTEMPTS) {
      return NextResponse.json(
        { success: false, error: "Too many failed login attempts. Please try again later." },
        { status: 429 }
      );
    }

    const { email, password } = await req.json();

    if (!email || !password) {
      return NextResponse.json(
        { success: false, error: "Admin email and password are required." },
        { status: 400 }
      );
    }

    const cleanEmail = email.trim().toLowerCase();
    const adminEmail = (process.env.ADMIN_EMAIL || DEFAULT_ADMIN_EMAIL).toLowerCase().trim();
    const adminPassword = process.env.ADMIN_PASSWORD || DEFAULT_ADMIN_PASSWORD;

    if (!adminEmail || !adminPassword) {
      return NextResponse.json(
        { success: false, error: "Admin credentials are not configured on server." },
        { status: 500 }
      );
    }

    // Check credentials against configured admin credentials
    const isEmailValid = cleanEmail === adminEmail;
    const isPasswordValid = password === adminPassword;

    if (!isEmailValid || !isPasswordValid) {
      const current = ADMIN_ATTEMPTS.get(ip);
      if (!current || current.resetAt <= now) {
        ADMIN_ATTEMPTS.set(ip, { count: 1, resetAt: now + WINDOW_MS });
      } else {
        ADMIN_ATTEMPTS.set(ip, { count: current.count + 1, resetAt: current.resetAt });
      }
      return NextResponse.json(
        { success: false, error: "Invalid admin email or password." },
        { status: 401 }
      );
    }

    ADMIN_ATTEMPTS.delete(ip);

    // Generate admin session token
    const token = await createAdminSessionToken(cleanEmail);
    await setAdminSessionCookie(token);

    return NextResponse.json({
      success: true,
      admin: {
        email: cleanEmail,
        name: "ADJD Court Administrator",
        role: "ADMIN",
      },
    });
  } catch (error: any) {
    console.error("[Admin Auth Error]:", error);
    return NextResponse.json(
      { success: false, error: "Authentication failed. Please try again." },
      { status: 500 }
    );
  }
}

export async function GET(req: NextRequest) {
  try {
    const session = await getAdminSession(req);
    if (!session) {
      return NextResponse.json({ authenticated: false });
    }

    return NextResponse.json({
      authenticated: true,
      admin: {
        email: session.email,
        name: session.name,
        role: session.role,
      },
    });
  } catch {
    return NextResponse.json({ authenticated: false });
  }
}

export async function DELETE() {
  await clearAdminSessionCookie();
  return NextResponse.json({ success: true });
}

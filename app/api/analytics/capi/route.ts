import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentSession } from "@/lib/auth-otp";
import { sendMetaCapiEvent } from "@/lib/meta-capi";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const session = await getCurrentSession();
    if (!session) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const { eventName, eventId, packageType, eventSourceUrl } = body;

    if (eventName !== "InitiateCheckout" || typeof eventId !== "string" || !eventId.trim()) {
      return NextResponse.json({ success: false, error: "Invalid CAPI event payload" }, { status: 400 });
    }

    const account = await prisma.account.findUnique({
      where: { id: session.accountId },
      select: { email: true, phoneNumber: true },
    });

    await sendMetaCapiEvent({
      eventName: "InitiateCheckout",
      eventId: eventId.trim(),
      eventSourceUrl:
        typeof eventSourceUrl === "string" && eventSourceUrl.startsWith("https://")
          ? eventSourceUrl
          : "https://app.onlinewillsadvisor.com/start?step=4",
      packageType,
      email: account?.email || session.email,
      phone: account?.phoneNumber,
      req,
    });

    return NextResponse.json({ success: true });
  } catch (err: any) {
    console.error("[POST /api/analytics/capi error]:", err?.message || "Unknown");
    return NextResponse.json({ success: false }, { status: 500 });
  }
}


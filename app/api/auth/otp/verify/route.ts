import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyOtpCode, createSessionToken, setSessionCookie } from "@/lib/auth-otp";
import { sendMetaCapiEvent } from "@/lib/meta-capi";

export async function POST(req: NextRequest) {
  try {
    const { email, code, isDemoBypass, utmData, packageType, applicationId } = await req.json();

    if (!email) {
      return NextResponse.json(
        { success: false, error: "Email is required." },
        { status: 400 }
      );
    }

    const cleanEmail = email.trim().toLowerCase();

    // Find account with applications/payments to detect existing paid Will
    const account = await prisma.account.findUnique({
      where: { email: cleanEmail },
      include: {
        applications: {
          include: { payments: true },
          orderBy: { updatedAt: "desc" },
        },
      },
    });

    if (!account) {
      return NextResponse.json(
        { success: false, error: "No account found with this email." },
        { status: 404 }
      );
    }

    // Check code (or demo bypass)
    let isCodeValid = false;
    if (isDemoBypass && (code === "000000" || code === "999999")) {
      isCodeValid = true;
    } else if (code) {
      isCodeValid = await verifyOtpCode(account.id, code.trim());
    }

    if (!isCodeValid) {
      return NextResponse.json(
        { success: false, error: "Invalid or expired verification code. Please try again." },
        { status: 400 }
      );
    }

    // Persist first-touch UTM lead source on Account if not already saved
    if (
      utmData &&
      typeof utmData === "object" &&
      !account.utmSource &&
      !account.landingPage
    ) {
      await prisma.account.update({
        where: { id: account.id },
        data: {
          utmSource: typeof utmData.utmSource === "string" ? utmData.utmSource.slice(0, 120) : null,
          utmMedium: typeof utmData.utmMedium === "string" ? utmData.utmMedium.slice(0, 120) : null,
          utmCampaign: typeof utmData.utmCampaign === "string" ? utmData.utmCampaign.slice(0, 120) : null,
          utmContent: typeof utmData.utmContent === "string" ? utmData.utmContent.slice(0, 120) : null,
          utmTerm: typeof utmData.utmTerm === "string" ? utmData.utmTerm.slice(0, 120) : null,
          landingPage: typeof utmData.landingPage === "string" ? utmData.landingPage.slice(0, 200) : null,
          referrerDomain: typeof utmData.referrerDomain === "string" ? utmData.referrerDomain.slice(0, 120) : null,
        },
      });
    }

    // Create session token and set cookie
    const token = await createSessionToken({
      accountId: account.id,
      email: account.email,
      name: account.fullName,
    });

    await setSessionCookie(token);

    const paidApp = account.applications?.find((app) =>
      app.payments.some((p) => p.status === "COMPLETED")
    );

    if (!paidApp) {
      const leadEntityId = applicationId || account.id;
      await sendMetaCapiEvent({
        eventName: "Lead",
        eventId: `${leadEntityId}-lead`,
        eventSourceUrl:
          req.headers.get("referer") || "https://app.onlinewillsadvisor.com/start?step=3",
        packageType,
        email: account.email,
        phone: account.phoneNumber,
        req,
      });
    }

    return NextResponse.json({
      success: true,
      hasPaidApplication: Boolean(paidApp),
      existingApplicationId: paidApp?.id || null,
      user: {
        id: account.id,
        email: account.email,
        name: account.fullName,
      },
    });
  } catch (error: any) {
    console.error("[OTP Verify Error]:", error);
    return NextResponse.json(
      { success: false, error: "Verification failed. Please try again." },
      { status: 500 }
    );
  }
}

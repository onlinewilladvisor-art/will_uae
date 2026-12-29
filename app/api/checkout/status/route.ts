import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getNomodCheckoutSession } from "@/lib/nomod";
import { getCurrentSession } from "@/lib/auth-otp";
import { sendMetaCapiEvent } from "@/lib/meta-capi";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const session = await getCurrentSession();
    if (!session) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(req.url);
    const applicationId = searchParams.get("applicationId");

    let application = null;

    if (applicationId) {
      application = await prisma.application.findUnique({
        where: { id: applicationId },
        include: {
          account: true,
          payments: {
            orderBy: { createdAt: "desc" },
          },
        },
      });

      if (application && application.accountId !== session.accountId) {
        return NextResponse.json(
          { success: false, error: "Forbidden" },
          { status: 403 }
        );
      }
    } else {
      application = await prisma.application.findFirst({
        where: { accountId: session.accountId },
        orderBy: { updatedAt: "desc" },
        include: {
          account: true,
          payments: {
            orderBy: { createdAt: "desc" },
          },
        },
      });
    }

    if (!application) {
      return NextResponse.json(
        { success: false, error: "Application not found" },
        { status: 404 }
      );
    }

    let initialPayment = application.payments.find(
      (p) => p.milestone === "INITIAL_SERVICE_FEE"
    );

    let isPaid = initialPayment?.status === "COMPLETED";

    // Live Nomod API verification fallback if webhook hasn't arrived yet
    if (
      !isPaid &&
      initialPayment &&
      initialPayment.transactionRef &&
      !initialPayment.transactionRef.startsWith("NOMOD-INTENT-") &&
      !initialPayment.transactionRef.startsWith("SIM-NOMOD-") &&
      process.env.NOMOD_API_KEY
    ) {
      try {
        const nomodSession = await getNomodCheckoutSession(initialPayment.transactionRef);
        if (nomodSession?.paid) {
          initialPayment = await prisma.payment.update({
            where: { id: initialPayment.id },
            data: {
              status: "COMPLETED",
              amountAed: nomodSession.amount > 0 ? nomodSession.amount : initialPayment.amountAed,
            },
          });
          await prisma.auditEvent.create({
            data: {
              applicationId: application.id,
              actor: "Nomod Checkout Status API",
              action: "INITIAL_SERVICE_FEE_PAID",
              details: {
                checkoutId: initialPayment.transactionRef,
                amountAed: Number(initialPayment.amountAed),
              },
            },
          });
          isPaid = true;

          if (Number(initialPayment.amountAed) > 1) {
            await sendMetaCapiEvent({
              eventName: "Purchase",
              eventId: initialPayment.transactionRef,
              eventSourceUrl: "https://app.onlinewillsadvisor.com/checkout/confirmed",
              packageType: application.packageType,
              valueAed: application.packageType === "COUPLES" ? 1799 : 999,
              email: application.account?.email || session.email,
              phone: application.account?.phoneNumber || null,
              req,
            });
          }
        }
      } catch (verifyErr) {
        console.warn("[Nomod Status Verify Warning]:", verifyErr);
      }
    }

    return NextResponse.json({
      success: true,
      paid: isPaid,
      paymentStatus: initialPayment?.status || "PENDING",
      applicationId: application.id,
      packageType: application.packageType,
      transactionRef: initialPayment?.transactionRef || null,
      amountAed: initialPayment?.amountAed ? Number(initialPayment.amountAed) : null,
    });
  } catch (error: any) {
    console.error("[Checkout Status Error]:", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyNomodSignature, verifySvixWebhookSignature } from "@/lib/nomod";
import { sendPaymentReceiptEmail, sendOnboardingWelcomeEmail } from "@/lib/email";
import { sendMetaCapiEvent } from "@/lib/meta-capi";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    let body: any;
    try {
      body = JSON.parse(rawBody);
    } catch {
      return NextResponse.json({ success: false, error: "Invalid JSON payload" }, { status: 400 });
    }

    const svixId = req.headers.get("svix-id");
    const svixTimestamp = req.headers.get("svix-timestamp");
    const svixSignature = req.headers.get("svix-signature");
    const legacySignature = req.headers.get("x-nomod-signature");
    const secret = process.env.NOMOD_WEBHOOK_SECRET;

    // Extract transaction properties from either nested (event.data) or flat webhook payload
    const data = body.data || body;
    const eventType = String(body.type || body.event || "").toLowerCase();
    const txId = String(data.id || data.transactionId || data.checkout_id || body.id || "");
    const isSimulation =
      process.env.NODE_ENV !== "production" &&
      (String(txId).startsWith("SIM-NOMOD-") || body.isSimulation === true || data.isSimulation === true);

    // Enforce Svix (or legacy HMAC) signature check for live non-simulated webhooks when secret is configured
    if (!isSimulation && secret) {
      const svixValid = svixSignature
        ? verifySvixWebhookSignature(rawBody, { svixId, svixTimestamp, svixSignature }, secret)
        : false;
      const legacyValid = legacySignature
        ? verifyNomodSignature(rawBody, legacySignature, secret)
        : false;

      if (!svixValid && !legacyValid) {
        return NextResponse.json(
          { success: false, error: "Invalid webhook signature" },
          { status: 401 }
        );
      }
    }
    const email = (data.customer?.email || data.email || body.email || "").trim().toLowerCase();
    const amount = Number(data.total || data.originalTotal || data.amount || body.amount || 0);
    const status = (data.status || body.status || "").toLowerCase();
    const checkoutLinkId = String(data.link?.id || data.checkout_id || "").trim();

    let appIdFromSuccessUrl: string | null = null;
    if (typeof data.successUrl === "string" && data.successUrl.trim()) {
      try {
        appIdFromSuccessUrl = new URL(data.successUrl).searchParams.get("appId");
      } catch (_) {}
    }

    const rawRefId = data.reference_id ?? body.reference_id;
    const applicationId =
      data.metadata?.applicationId ||
      body.metadata?.applicationId ||
      appIdFromSuccessUrl ||
      (typeof rawRefId === "string" && rawRefId.length > 6 ? rawRefId : null);

    if (!txId) {
      return NextResponse.json(
        { success: false, error: "Missing transaction identifier" },
        { status: 400 }
      );
    }

    // 1. Idempotency Check: Match by charge txId or checkout link.id
    const refCandidates = [txId, checkoutLinkId].filter(Boolean);
    const existingPayment = await prisma.payment.findFirst({
      where: { transactionRef: { in: refCandidates } },
      include: { application: true },
    });

    if (existingPayment && existingPayment.status === "COMPLETED") {
      return NextResponse.json({
        success: true,
        received: true,
        duplicate: true,
        alreadyProcessed: true,
        applicationId: existingPayment.applicationId,
      });
    }

    // Only process successful payments
    const isSuccess =
      status === "paid" ||
      status === "succeeded" ||
      status === "completed" ||
      eventType === "charge.completed" ||
      eventType === "checkout.completed" ||
      eventType === "payment.succeeded";
    if (!isSuccess) {
      return NextResponse.json({
        success: true,
        reconciled: false,
        message: `Ignored status: ${status}`,
      });
    }

    // 2. Locate Application
    let targetApplication = null;

    if (applicationId) {
      targetApplication = await prisma.application.findUnique({
        where: { id: applicationId },
        include: { payments: true, account: true },
      });
    }

    if (!targetApplication && existingPayment?.applicationId) {
      targetApplication = await prisma.application.findUnique({
        where: { id: existingPayment.applicationId },
        include: { payments: true, account: true },
      });
    }

    if (!targetApplication && email) {
      const account = await prisma.account.findUnique({
        where: { email },
        include: {
          applications: {
            orderBy: { createdAt: "desc" },
            include: { payments: true, account: true },
          },
        },
      });

      if (account && account.applications.length > 0) {
        // Look for the latest application with a pending payment
        targetApplication =
          account.applications.find((app) =>
            app.payments.some((p) => p.status === "PENDING")
          ) || account.applications[0];
      }
    }

    if (!targetApplication) {
      console.warn(`[Nomod Webhook]: No matching application found for email: ${email}, tx: ${txId}`);
      return NextResponse.json(
        { success: false, error: "Application not found for transaction" },
        { status: 404 }
      );
    }

    // 3. Reconcile Payment in DB (guard against duplicate if Status API already completed it)
    const alreadyCompleted = targetApplication.payments.some(
      (p) => p.milestone === "INITIAL_SERVICE_FEE" && p.status === "COMPLETED"
    );

    if (alreadyCompleted) {
      return NextResponse.json({
        success: true,
        received: true,
        duplicate: true,
        alreadyProcessed: true,
        applicationId: targetApplication.id,
      });
    }

    const pendingPayment = targetApplication.payments.find(
      (p) => p.milestone === "INITIAL_SERVICE_FEE" && p.status === "PENDING"
    );

    await prisma.$transaction(async (tx) => {
      if (pendingPayment) {
        await tx.payment.update({
          where: { id: pendingPayment.id },
          data: {
            status: "COMPLETED",
            transactionRef: txId,
            amountAed: amount > 0 ? amount : pendingPayment.amountAed,
          },
        });
      } else {
        await tx.payment.create({
          data: {
            applicationId: targetApplication.id,
            milestone: "INITIAL_SERVICE_FEE",
            amountAed: amount > 0 ? amount : 999.0,
            status: "COMPLETED",
            transactionRef: txId,
          },
        });
      }

      await tx.application.update({
        where: { id: targetApplication.id },
        data: {
          status: "IN_PROGRESS",
        },
      });

      await tx.auditEvent.create({
        data: {
          applicationId: targetApplication.id,
          actor: "Nomod Webhook",
          action: "INITIAL_SERVICE_FEE_PAID",
          details: {
            transactionId: txId,
            amountAed: amount,
            email,
          },
        },
      });
    }, {
      timeout: 20000,
      maxWait: 15000,
    });

    // 4. Send Payment Confirmation & Onboarding Email (non-blocking)
    const clientEmail = (targetApplication.account?.email || email || "").trim();
    if (clientEmail) {
      const clientName = targetApplication.account?.fullName || "Valued Client";
      const paidAmount = amount > 0 ? amount : (targetApplication.packageType === "COUPLES" ? 1799 : 999);

      sendPaymentReceiptEmail({
        email: clientEmail,
        name: clientName,
        amountAed: paidAmount,
        transactionRef: txId,
        packageType: targetApplication.packageType,
      }).catch((err) => console.error("[Nomod Webhook]: Error dispatching receipt email:", err));

      sendOnboardingWelcomeEmail(clientEmail, clientName)
        .catch((err) => console.error("[Nomod Webhook]: Error dispatching welcome email:", err));
    }

    // 5. Server-side Meta CAPI Purchase (service fee only, deduplicated by txId; skip 0/1 AED test coupons)
    const paidAmountAed = Number(existingPayment?.amountAed ?? amount);
    if (paidAmountAed > 1) {
      await sendMetaCapiEvent({
        eventName: "Purchase",
        eventId: String(txId),
        eventSourceUrl: "https://app.onlinewillsadvisor.com/checkout/confirmed",
        packageType: targetApplication.packageType,
        valueAed: targetApplication.packageType === "COUPLES" ? 1799 : 999,
        email: clientEmail || null,
        phone: targetApplication.account?.phoneNumber || null,
      });
    }

    return NextResponse.json({
      success: true,
      received: true,
      reconciled: true,
      applicationId: targetApplication.id,
    });
  } catch (error: any) {
    console.error("[Nomod Webhook Error]:", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}

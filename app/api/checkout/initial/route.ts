import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createSessionToken, getCurrentSession, setSessionCookie } from "@/lib/auth-otp";
import { createNomodCheckoutSession, NomodValidationError } from "@/lib/nomod";
import {
  resolveCoupon,
  checkCouponRateLimit,
  recordCouponFailure,
  clearCouponFailures,
} from "@/lib/coupons";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      fullName,
      email,
      phoneNumber,
      packageType = "INDIVIDUAL",
      qualifications = {},
      createCheckoutSession = false,
      couponCode,
      validateCouponOnly = false,
    } = body;

    if (!fullName || !email) {
      return NextResponse.json(
        { success: false, error: "Full legal name and email address are required." },
        { status: 400 }
      );
    }

    const cleanEmail = email.trim().toLowerCase();

    // Require an authenticated OTP session matching the checkout email
    const session = await getCurrentSession();
    if (!session || session.email.trim().toLowerCase() !== cleanEmail) {
      return NextResponse.json(
        { success: false, error: "Please verify your email address with the 6-digit code before checkout." },
        { status: 401 }
      );
    }
    const isCouples = packageType === "COUPLES";
    const serviceFeeAed = isCouples ? 1799.0 : 999.0;

    // Server-side coupon validation & rate limiting (zero-trust pricing)
    const cleanCoupon = typeof couponCode === "string" ? couponCode.trim() : "";
    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("x-real-ip") ||
      "unknown";
    const rateKey = `${session.accountId}:${ip}`;

    let appliedCoupon: ReturnType<typeof resolveCoupon> = { valid: false };
    let finalAmountAed = serviceFeeAed;

    if (cleanCoupon || validateCouponOnly) {
      if (checkCouponRateLimit(rateKey)) {
        return NextResponse.json(
          { success: false, error: "Too many invalid promo attempts. Please try again later." },
          { status: 429 }
        );
      }

      appliedCoupon = resolveCoupon(cleanCoupon, cleanEmail);
      if (!appliedCoupon.valid || appliedCoupon.fixedAmountAed === undefined) {
        recordCouponFailure(rateKey);
        return NextResponse.json(
          { success: false, error: "Invalid or expired promo code." },
          { status: 400 }
        );
      }

      clearCouponFailures(rateKey);
      finalAmountAed = appliedCoupon.fixedAmountAed;

      if (validateCouponOnly) {
        return NextResponse.json({
          success: true,
          valid: true,
          amountAed: finalAmountAed,
          label: appliedCoupon.label,
          isFree: finalAmountAed === 0,
        });
      }
    }

    // 1. Create or update Account
    let account = await prisma.account.findUnique({
      where: { email: cleanEmail },
      include: {
        applications: {
          include: {
            payments: true,
            wills: true,
            persons: true,
          },
          orderBy: { updatedAt: "desc" },
        },
      },
    });

    if (!account) {
      account = await prisma.account.create({
        data: {
          email: cleanEmail,
          fullName: fullName.trim(),
          phoneNumber: phoneNumber || null,
        },
        include: {
          applications: {
            include: {
              payments: true,
              wills: true,
              persons: true,
            },
          },
        },
      });
    } else {
      const updatedPhone = phoneNumber?.trim() || account.phoneNumber;
      await prisma.account.update({
        where: { id: account.id },
        data: {
          fullName: fullName.trim(),
          phoneNumber: updatedPhone,
        },
      });
      account.fullName = fullName.trim();
      account.phoneNumber = updatedPhone;
    }

    // One account = one Will: if an active/paid application already exists, return it instead of creating a duplicate
    const paidApp = account.applications?.find((app) =>
      app.payments.some((p) => p.status === "COMPLETED")
    );

    if (paidApp) {
      const sessionToken = await createSessionToken({
        accountId: account.id,
        email: account.email,
        name: account.fullName,
      });
      await setSessionCookie(sessionToken);

      const completedPayment = paidApp.payments.find((p) => p.status === "COMPLETED");
      return NextResponse.json({
        success: true,
        alreadyPaid: true,
        applicationId: paidApp.id,
        willId: paidApp.wills?.[0]?.id || null,
        will2Id: paidApp.wills?.[1]?.id || null,
        paymentId: completedPayment?.id || null,
        paymentStatus: "COMPLETED",
        amountAed: completedPayment?.amountAed ? Number(completedPayment.amountAed) : serviceFeeAed,
        checkoutUrl: null,
        checkoutId: null,
        user: {
          id: account.id,
          email: account.email,
          name: account.fullName,
        },
      });
    }

    // Check if user already has an in-progress application with an unpaid pending initial service fee
    const reusableApp = account.applications?.find(
      (app) =>
        app.status === "IN_PROGRESS" &&
        !app.payments.some((p) => p.status === "COMPLETED")
    );

    let application: any = reusableApp;
    let will1: any = null;
    let will2: any = null;
    let payment: any = null;

    if (reusableApp) {
      // Update existing in-progress application to reflect current selections
      application = await prisma.application.update({
        where: { id: reusableApp.id },
        data: {
          packageType: isCouples ? "COUPLES" : "INDIVIDUAL",
          qualTestatorAge21: qualifications.testatorAge21 ?? true,
          qualNonUaeNational: qualifications.nonUaeNational ?? true,
          qualUaeAssets: qualifications.uaeAssets ?? true,
          qualMarried: qualifications.married ?? false,
          qualChildrenUnder18: qualifications.childrenUnder18 ?? false,
          qualPartnerAge21: isCouples ? (qualifications.partnerAge21 ?? true) : null,
          qualPartnerNonUae: isCouples ? (qualifications.partnerNonUae ?? true) : null,
          qualPartnerAssets: isCouples ? (qualifications.partnerAssets ?? true) : null,
          qualPartnerMarried: isCouples ? (qualifications.partnerMarried ?? true) : null,
          qualPartnerChildrenUnder18: isCouples ? (qualifications.partnerChildrenUnder18 ?? false) : null,
        },
        include: {
          wills: true,
          payments: true,
          persons: true,
        },
      });

      will1 = application.wills?.find((w: any) => w.willIndex === 1);
      will2 = application.wills?.find((w: any) => w.willIndex === 2);

      // If switching to couples and will2 doesn't exist, create it
      if (isCouples && !will2) {
        will2 = await prisma.will.create({
          data: {
            applicationId: application.id,
            willIndex: 2,
            versionTag: "ADJD-NM0723-07-03",
            hasChildrenUnder18: qualifications.partnerChildrenUnder18 ?? qualifications.childrenUnder18 ?? false,
          },
        });
      }

      // Update or reuse pending payment
      const existingPendingPayment = application.payments?.find(
        (p: any) => p.milestone === "INITIAL_SERVICE_FEE" && p.status === "PENDING"
      );

      if (existingPendingPayment) {
        payment = await prisma.payment.update({
          where: { id: existingPendingPayment.id },
          data: { amountAed: serviceFeeAed },
        });
      } else {
        payment = await prisma.payment.create({
          data: {
            applicationId: application.id,
            milestone: "INITIAL_SERVICE_FEE",
            amountAed: serviceFeeAed,
            status: "PENDING",
            transactionRef: `NOMOD-INTENT-${Date.now().toString(36).toUpperCase()}`,
          },
        });
      }
    } else {
      // 2. Create Application with Qualification answers
      application = await prisma.application.create({
        data: {
          accountId: account.id,
          packageType: isCouples ? "COUPLES" : "INDIVIDUAL",
          status: "IN_PROGRESS",
          qualTestatorAge21: qualifications.testatorAge21 ?? true,
          qualNonUaeNational: qualifications.nonUaeNational ?? true,
          qualUaeAssets: qualifications.uaeAssets ?? true,
          qualMarried: qualifications.married ?? false,
          qualChildrenUnder18: qualifications.childrenUnder18 ?? false,
          qualPartnerAge21: isCouples ? (qualifications.partnerAge21 ?? true) : null,
          qualPartnerNonUae: isCouples ? (qualifications.partnerNonUae ?? true) : null,
          qualPartnerAssets: isCouples ? (qualifications.partnerAssets ?? true) : null,
          qualPartnerMarried: isCouples ? (qualifications.partnerMarried ?? true) : null,
          qualPartnerChildrenUnder18: isCouples ? (qualifications.partnerChildrenUnder18 ?? false) : null,
        },
      });

      // 3. Create Primary Person profile for Testator
      const testatorPerson = await prisma.person.create({
        data: {
          applicationId: application.id,
          fullName: fullName.trim(),
          email: cleanEmail,
          phone: phoneNumber || null,
          isUaeResident: true,
        },
      });

      // 4. Create Will 1
      will1 = await prisma.will.create({
        data: {
          applicationId: application.id,
          willIndex: 1,
          versionTag: "ADJD-NM0723-07-03",
          testatorPersonId: testatorPerson.id,
          hasChildrenUnder18: qualifications.childrenUnder18 ?? false,
        },
      });

      // 5. If Couples, create Will 2
      if (isCouples) {
        will2 = await prisma.will.create({
          data: {
            applicationId: application.id,
            willIndex: 2,
            versionTag: "ADJD-NM0723-07-03",
            hasChildrenUnder18: qualifications.partnerChildrenUnder18 ?? qualifications.childrenUnder18 ?? false,
          },
        });
      }

      payment = await prisma.payment.create({
        data: {
          applicationId: application.id,
          milestone: "INITIAL_SERVICE_FEE",
          amountAed: serviceFeeAed,
          status: "PENDING",
          transactionRef: `NOMOD-INTENT-${Date.now().toString(36).toUpperCase()}`,
        },
      });
    }

    // 7. Audit Event
    await prisma.auditEvent.create({
      data: {
        applicationId: application.id,
        actor: account.fullName,
        action: "APPLICATION_CREATED",
        details: {
          packageType,
          serviceFeeAed,
        },
      },
    });

    // 8. Handle 0 AED coupon completion OR create live Nomod Hosted Checkout session
    let checkoutUrl: string | null = null;
    let checkoutId: string | null = null;
    let completedViaCoupon = false;

    if (createCheckoutSession && appliedCoupon.valid && finalAmountAed === 0 && payment?.id) {
      const couponTxRef = `COUPON-0AED-${application.id}-${Date.now().toString(36).toUpperCase()}`;
      payment = await prisma.payment.update({
        where: { id: payment.id },
        data: {
          status: "COMPLETED",
          amountAed: 0,
          transactionRef: couponTxRef,
        },
      });

      await prisma.auditEvent.create({
        data: {
          applicationId: application.id,
          actor: account.fullName,
          action: "COUPON_APPLIED",
          details: {
            codeType: appliedCoupon.codeType,
            finalAmountAed: 0,
            transactionRef: couponTxRef,
          },
        },
      });

      completedViaCoupon = true;
    } else if (createCheckoutSession && process.env.NOMOD_API_KEY) {
      const chargeAmount = finalAmountAed;
      const reqOrigin = req.nextUrl?.origin;
      const nomodSession = await createNomodCheckoutSession({
        applicationId: application.id,
        packageType: isCouples ? "COUPLES" : "INDIVIDUAL",
        amountAed: chargeAmount,
        fullName: account.fullName,
        email: account.email,
        phoneNumber: account.phoneNumber,
        appBaseUrl: reqOrigin,
      });

      checkoutUrl = nomodSession.checkoutUrl;
      checkoutId = nomodSession.checkoutId || null;

      if (checkoutId && payment?.id) {
        payment = await prisma.payment.update({
          where: { id: payment.id },
          data: {
            transactionRef: checkoutId,
            amountAed: chargeAmount,
          },
        });
      }
    }

    // 9. Establish Session
    const sessionToken = await createSessionToken({
      accountId: account.id,
      email: account.email,
      name: account.fullName,
    });
    await setSessionCookie(sessionToken);

    return NextResponse.json({
      success: true,
      paid: completedViaCoupon,
      alreadyPaid: completedViaCoupon,
      applicationId: application.id,
      willId: will1.id,
      will2Id: will2?.id || null,
      paymentId: payment.id,
      paymentStatus: payment.status,
      amountAed: finalAmountAed,
      checkoutUrl,
      checkoutId,
      user: {
        id: account.id,
        email: account.email,
        name: account.fullName,
      },
    });
  } catch (error: any) {
    console.error("[Initial Checkout Error]:", error);
    if (error instanceof NomodValidationError) {
      return NextResponse.json(
        { success: false, error: error.message },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { success: false, error: "Failed to process checkout. Please try again." },
      { status: 500 }
    );
  }
}

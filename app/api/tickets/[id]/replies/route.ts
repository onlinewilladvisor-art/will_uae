import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentSession } from "@/lib/auth-otp";
import { getAdminSession } from "@/lib/auth";
import { TicketStatus } from "@prisma/client";
import { sendTicketReplyToUser, sendTicketAlertToSupport } from "@/lib/email";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const adminSession = await getAdminSession(req);
    const session = await getCurrentSession();
    if (!adminSession && !session) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const body = await req.json();
    const {
      message,
      senderName,
      updateStatus,
      fileUrl,
    } = body;
    const senderRole = adminSession ? "ADMIN" : "CUSTOMER";

    if (!message || !message.trim()) {
      return NextResponse.json(
        { success: false, error: "Message cannot be empty" },
        { status: 400 }
      );
    }

    const ticket = await prisma.ticket.findUnique({
      where: { id: params.id },
      include: {
        application: {
          include: {
            account: true,
          },
        },
      },
    });

    if (!ticket) {
      return NextResponse.json(
        { success: false, error: "Ticket not found" },
        { status: 404 }
      );
    }

    if (!adminSession && session && ticket.application.accountId !== session.accountId) {
      return NextResponse.json(
        { success: false, error: "Forbidden" },
        { status: 403 }
      );
    }

    const name = senderName || session?.name || (senderRole === "ADMIN" ? "Legal Admin" : "Client");

    // Create reply
    const reply = await prisma.ticketReply.create({
      data: {
        ticketId: ticket.id,
        senderRole,
        senderName: name,
        message: message.trim(),
        fileUrl: fileUrl || null,
      },
    });

    // Update ticket status if provided, or default to OPEN / AWAITING_CUSTOMER
    let nextStatus: TicketStatus = ticket.status;
    if (updateStatus) {
      nextStatus = updateStatus;
    } else if (senderRole === "ADMIN") {
      nextStatus = "AWAITING_CUSTOMER";
    } else if (senderRole === "CUSTOMER" && ticket.status === "AWAITING_CUSTOMER") {
      nextStatus = "OPEN";
    }

    const updatedTicket = await prisma.ticket.update({
      where: { id: ticket.id },
      data: {
        status: nextStatus,
        updatedAt: new Date(),
      },
      include: {
        replies: { orderBy: { createdAt: "asc" } },
      },
    });

    // Dispatch email notifications based on sender role (non-blocking)
    if (senderRole === "ADMIN" && ticket.application?.account?.email) {
      sendTicketReplyToUser({
        userEmail: ticket.application.account.email,
        userName: ticket.application.account.fullName || "Valued Client",
        ticketNumber: ticket.ticketNumber,
        subject: ticket.subject,
        replyMessage: message.trim(),
        senderRole,
      }).catch((err) => console.error("[Ticket Reply Email Error]:", err));
    } else if (senderRole === "CUSTOMER") {
      sendTicketAlertToSupport({
        ticketNumber: ticket.ticketNumber,
        subject: `Re: ${ticket.subject}`,
        message: message.trim(),
        senderName: name,
        senderEmail: session?.email || ticket.application?.account?.email || undefined,
        applicationId: ticket.applicationId,
      }).catch((err) => console.error("[Ticket Follow-Up Alert Error]:", err));
    }

    const formattedTicket = {
      ...updatedTicket,
      messages: updatedTicket.replies,
    };

    return NextResponse.json({
      success: true,
      reply,
      ticket: formattedTicket,
    });
  } catch (err: any) {
    console.error("[POST /api/tickets/[id]/replies error]:", err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

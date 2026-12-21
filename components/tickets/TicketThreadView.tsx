"use client";

import React, { useState, useRef, useEffect } from "react";
import { Send, CheckCircle2, AlertCircle, Clock, Paperclip, Check, RotateCw, Loader2 } from "lucide-react";
import { TicketStatus } from "@prisma/client";

interface TicketThreadViewProps {
  ticket: any;
  userRole: "CUSTOMER" | "ADMIN";
  onReplyAdded: () => void;
  onSendingChange?: (sending: boolean, label?: string) => void;
}

export function TicketThreadView({
  ticket,
  userRole,
  onReplyAdded,
  onSendingChange,
}: TicketThreadViewProps) {
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [statusUpdating, setStatusUpdating] = useState(false);
  const [statusUpdate, setStatusUpdate] = useState<TicketStatus | null>(null);
  const [attachedFileName, setAttachedFileName] = useState<string | null>(null);
  const [attachedFileUrl, setAttachedFileUrl] = useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const messagesList = ticket?.replies || ticket?.messages || [];

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messagesList.length, ticket?.id]);

  const handleImageUpload = async (file: File) => {
    setUploadError(null);
    setUploadingImage(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/tickets/upload", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok || !data.success || !data.url) {
        throw new Error(data.error || "Failed to upload screenshot.");
      }
      setAttachedFileName(file.name);
      setAttachedFileUrl(data.url);
    } catch (err: any) {
      setUploadError(err.message || "Failed to upload screenshot.");
      setAttachedFileName(null);
      setAttachedFileUrl(null);
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!message.trim() && !attachedFileUrl) || !ticket?.id || uploadingImage) return;

    setLoading(true);
    onSendingChange?.(true, userRole === "CUSTOMER" ? "Delivering reply to legal team..." : "Delivering client message...");
    try {
      const finalMessage = message.trim() || "Attached a screenshot.";

      const res = await fetch(`/api/tickets/${ticket.id}/replies`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: finalMessage,
          fileUrl: attachedFileUrl || undefined,
          senderRole: userRole,
          updateStatus: statusUpdate || undefined,
        }),
      });

      const data = await res.json();
      if (data.success) {
        setMessage("");
        setAttachedFileName(null);
        setAttachedFileUrl(null);
        setUploadError(null);
        setStatusUpdate(null);
        onReplyAdded();
      } else {
        alert(data.error || "Failed to send reply. Please try again.");
      }
    } catch (err) {
      console.error("Failed to send reply:", err);
    } finally {
      setLoading(false);
      onSendingChange?.(false);
    }
  };

  const handleAdminStatusToggle = async (newStatus: TicketStatus) => {
    if (!ticket?.id || statusUpdating) return;
    setStatusUpdating(true);
    onSendingChange?.(true, `Updating conversation status to ${newStatus.replace("_", " ")}...`);
    try {
      const res = await fetch(`/api/tickets/${ticket.id}/replies`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: `[Court Status Update: Conversation marked as ${newStatus.replace("_", " ")}]`,
          senderRole: "ADMIN",
          updateStatus: newStatus,
        }),
      });
      const data = await res.json();
      if (data.success) {
        onReplyAdded();
      }
    } catch (err) {
      console.error("Failed to update status:", err);
    } finally {
      setStatusUpdating(false);
      onSendingChange?.(false);
    }
  };

  const getChip = (status: TicketStatus) => {
    switch (status) {
      case "RESOLVED":
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#E7F0EB] text-[#366D58] border border-[#BCD4C7]">
            Resolved
          </span>
        );
      case "AWAITING_CUSTOMER":
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#FFF4E5] text-[#95652B] border border-[#F2D7B2]">
            Waiting for you
          </span>
        );
      case "OPEN":
      default:
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#F0EBF9] text-[#6243AD] border border-[#DFD2EF]">
            With our team
          </span>
        );
    }
  };

  return (
    <section className="bg-[#FFFEFA] rounded-2xl border border-[#E4DFEE] shadow-card-soft overflow-hidden flex flex-col h-[640px]">
      {/* Header */}
      <header className="px-6 py-4 border-b border-[#E4DFEE] bg-[#FAF9F6] flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base font-serif font-bold text-[#29213F]">
              {ticket.subject}
            </h2>
            {getChip(ticket.status)}
          </div>
          <span className="text-[11px] text-gray-500 font-mono">
            Conversation #{ticket.ticketNumber || ticket.id.slice(-4)} · Opened{" "}
            {new Date(ticket.createdAt).toLocaleDateString("en-GB", {
              day: "numeric",
              month: "short",
              year: "numeric",
            })}
          </span>
        </div>

        {/* Admin Quick Action Controls */}
        {userRole === "ADMIN" && (
          <div className="flex items-center gap-2">
            {ticket.status !== "RESOLVED" ? (
              <button
                type="button"
                disabled={statusUpdating}
                onClick={() => handleAdminStatusToggle("RESOLVED")}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-100 hover:bg-emerald-200 text-emerald-800 transition-colors flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Mark Resolved</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={statusUpdating}
                onClick={() => handleAdminStatusToggle("OPEN")}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-gray-100 hover:bg-gray-200 text-gray-800 transition-colors flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span>Reopen</span>
              </button>
            )}
          </div>
        )}
      </header>

      {/* Message History Thread */}
      <div className="flex-1 p-6 overflow-y-auto space-y-4 bg-white">
        {messagesList.length > 0 ? (
          messagesList.map((msg: any) => {
            const isMe =
              (userRole === "CUSTOMER" && msg.senderRole === "CUSTOMER") ||
              (userRole === "ADMIN" && msg.senderRole === "ADMIN");

            return (
              <div
                key={msg.id}
                className={`flex flex-col max-w-[82%] ${
                  isMe ? "ml-auto items-end" : "mr-auto items-start"
                }`}
              >
                <span className="text-[11px] text-gray-400 mb-1 px-1">
                  {isMe
                    ? "You"
                    : userRole === "CUSTOMER"
                    ? `${msg.senderName || "OWA Legal Specialist"} (Court Desk)`
                    : `${msg.senderName || "Client"} (Testator)`} ·{" "}
                  {new Date(msg.createdAt).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>

                <div
                  className={`p-3.5 rounded-2xl text-xs sm:text-sm leading-relaxed whitespace-pre-wrap space-y-2 ${
                    isMe
                      ? "bg-[#F0EBF9] text-[#29213F] rounded-br-xs border border-[#DFD2EF]"
                      : "bg-[#0B1528] text-white rounded-bl-xs shadow-2xs"
                  }`}
                >
                  <div>{msg.message}</div>
                  {msg.fileUrl && (
                    <a
                      href={msg.fileUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block rounded-lg overflow-hidden border border-black/10 max-w-xs"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={msg.fileUrl}
                        alt="Ticket attachment"
                        className="max-h-56 w-auto object-contain bg-white"
                      />
                    </a>
                  )}
                </div>
              </div>
            );
          })
        ) : (
          <div className="text-center py-12 text-gray-400 text-xs">
            No messages in this conversation yet. Send a reply below.
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Reply Form */}
      <form
        onSubmit={handleSendReply}
        className="p-4 border-t border-[#E4DFEE] bg-[#FAF9F6] space-y-3"
      >
        {uploadError && (
          <div className="text-xs text-[#BE4743] bg-[#FDEAEA] border border-[#F5C2C0] px-3 py-1.5 rounded-lg">
            {uploadError}
          </div>
        )}

        {attachedFileName && attachedFileUrl && (
          <div className="text-xs text-[#6243AD] bg-[#F0EBF9] px-3 py-1.5 rounded-lg flex items-center justify-between">
            <span className="flex items-center gap-1.5 truncate">
              <Paperclip className="w-3.5 h-3.5" />
              Screenshot attached: {attachedFileName}
            </span>
            <button
              type="button"
              onClick={() => {
                setAttachedFileName(null);
                setAttachedFileUrl(null);
              }}
              className="text-gray-400 hover:text-red-600 font-bold ml-2"
            >
              ×
            </button>
          </div>
        )}

        <textarea
          rows={3}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Write your reply or question to our legal team (avoid sharing ID numbers in screenshots)..."
          className="w-full text-xs sm:text-sm p-3 rounded-xl border border-[#DCD4E7] bg-white focus:outline-none focus:ring-2 focus:ring-[#6243AD] focus:border-transparent text-[#29213F] placeholder-gray-400 resize-none"
        />

        <div className="flex items-center justify-between">
          <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DCD4E7] bg-white hover:bg-[#F7F4FC] text-gray-700 text-xs font-semibold transition-all">
            {uploadingImage ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#6243AD]" />
            ) : (
              <Paperclip className="w-3.5 h-3.5 text-gray-500" />
            )}
            <span>{uploadingImage ? "Uploading..." : "Attach screenshot"}</span>
            <input
              type="file"
              className="hidden"
              accept="image/png,image/jpeg,image/webp"
              disabled={uploadingImage}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleImageUpload(file);
                e.target.value = "";
              }}
            />
          </label>

          <button
            type="submit"
            disabled={loading || uploadingImage || (!message.trim() && !attachedFileUrl)}
            className="px-5 py-2 bg-[#6243AD] hover:bg-[#443074] disabled:opacity-50 text-white text-xs font-bold rounded-lg shadow-sm transition-all flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
          >
            {loading ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Sending...</span>
              </>
            ) : (
              <>
                <span>Send reply</span>
                <Send className="w-3.5 h-3.5" />
              </>
            )}
          </button>
        </div>
      </form>
    </section>
  );
}

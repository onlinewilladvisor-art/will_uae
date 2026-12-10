import { DocumentType, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

const VALID_DOCUMENT_TYPES = new Set<string>(Object.values(DocumentType));

export interface IncomingDocumentInput {
  documentType?: string;
  fileName?: string;
  fileUrl?: string;
  fileSizeBytes?: number | null;
  mimeType?: string | null;
  extractedData?: Record<string, unknown> | null;
  ocrConfidence?: number | null;
  isExpired?: boolean;
}

/**
 * Upserts UploadedDocument records for a Person keyed by (personId, documentType).
 * Never deletes existing documents when an empty or omitted array is passed.
 */
export async function syncPersonDocuments(
  personId: string,
  documents?: IncomingDocumentInput[] | null
): Promise<void> {
  if (!personId || !Array.isArray(documents) || documents.length === 0) {
    return;
  }

  for (const doc of documents) {
    if (!doc || typeof doc !== "object") continue;
    if (!doc.documentType || !VALID_DOCUMENT_TYPES.has(doc.documentType)) continue;
    if (!doc.fileName || !doc.fileName.trim()) continue;

    const documentType = doc.documentType as DocumentType;
    const fileName = doc.fileName.trim();
    const extractedData =
      doc.extractedData && typeof doc.extractedData === "object"
        ? (doc.extractedData as Prisma.InputJsonValue)
        : Prisma.DbNull;

    const existing = await prisma.uploadedDocument.findFirst({
      where: { personId, documentType },
      orderBy: { createdAt: "desc" },
    });

    if (existing) {
      await prisma.uploadedDocument.update({
        where: { id: existing.id },
        data: {
          fileName,
          fileUrl: doc.fileUrl ?? existing.fileUrl ?? "",
          fileSizeBytes: doc.fileSizeBytes ?? existing.fileSizeBytes ?? null,
          mimeType: doc.mimeType ?? existing.mimeType ?? null,
          extractedData:
            doc.extractedData !== undefined ? extractedData : undefined,
          ocrConfidence: doc.ocrConfidence ?? existing.ocrConfidence ?? null,
          isExpired: Boolean(doc.isExpired),
        },
      });
    } else {
      await prisma.uploadedDocument.create({
        data: {
          personId,
          documentType,
          fileName,
          fileUrl: doc.fileUrl ?? "",
          fileSizeBytes: doc.fileSizeBytes ?? null,
          mimeType: doc.mimeType ?? null,
          extractedData,
          ocrConfidence: doc.ocrConfidence ?? null,
          isExpired: Boolean(doc.isExpired),
        },
      });
    }
  }
}


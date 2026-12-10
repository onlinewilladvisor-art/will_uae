export type ExpectedDocSlot = "PASSPORT" | "EMIRATES_ID" | "PROOF_OF_ADDRESS";

export interface OcrMatchInput {
  documentType?: string;
  passportNumber?: string;
  emiratesId?: string;
}

/**
 * Checks if the selected file matches a file already uploaded in another slot of the same section.
 */
export function checkDuplicateUploadFile(
  file: File,
  otherFileNames: Array<string | null | undefined>
): string | null {
  const normalized = file.name.trim().toLowerCase();
  const isDuplicate = otherFileNames.some(
    (name) => name && name.trim().toLowerCase() === normalized
  );
  if (isDuplicate) {
    return "Duplicate document: This file has already been uploaded in this section. Please upload the correct document for this field.";
  }
  return null;
}

/**
 * Validates that OCR-detected document type matches the upload slot.
 */
export function validateOcrDocumentMatch(
  expectedSlot: ExpectedDocSlot,
  ocr: OcrMatchInput
): string | null {
  const detected = (ocr.documentType || "").toUpperCase();
  const hasPassport = Boolean(ocr.passportNumber?.trim());
  const hasEid = Boolean(ocr.emiratesId?.trim());

  if (expectedSlot === "PASSPORT") {
    if (detected === "EMIRATES_ID" || (hasEid && !hasPassport)) {
      return "Wrong document type: An Emirates ID was uploaded in the Passport field. Please upload your Passport photo page here.";
    }
    if (detected === "UTILITY_BILL") {
      return "Wrong document type: A utility bill / proof of address was uploaded in the Passport field. Please upload your Passport photo page here.";
    }
  }

  if (expectedSlot === "EMIRATES_ID") {
    if (detected === "PASSPORT" || (hasPassport && !hasEid)) {
      return "Wrong document type: A Passport was uploaded in the Emirates ID field. Please upload your Emirates ID card here.";
    }
    if (detected === "UTILITY_BILL") {
      return "Wrong document type: A utility bill / proof of address was uploaded in the Emirates ID field. Please upload your Emirates ID card here.";
    }
  }

  if (expectedSlot === "PROOF_OF_ADDRESS") {
    if (detected === "PASSPORT" || detected === "EMIRATES_ID") {
      return "Wrong document type: A Passport or Emirates ID was uploaded in the Proof of Address field. Please upload a utility bill, bank statement, or tenancy contract here.";
    }
  }

  return null;
}


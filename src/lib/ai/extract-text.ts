const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;

export function validateUploadFile(file: File) {
  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new Error("File size exceeds 10MB limit.");
  }

  const allowed = [
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/msword",
  ];
  if (!allowed.includes(file.type)) {
    throw new Error("Unsupported file type. Only PDF and DOCX are allowed.");
  }
}

export async function extractTextFromFile(file: File): Promise<string> {
  validateUploadFile(file);
  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  if (file.type === "application/pdf") {
    try {
      const { PDFParse } = await import("pdf-parse");
      const parser = new PDFParse({ data: buffer });
      const parsed = await parser.getText();
      await parser.destroy();
      return parsed.text?.trim() ?? "";
    } catch {
      const pdfParseModule = await import("pdf-parse");
      const legacyParser = (pdfParseModule as unknown as { default?: (input: Buffer) => Promise<{ text?: string }> }).default;
      if (!legacyParser) {
        throw new Error("Failed to parse PDF: unsupported pdf-parse runtime shape.");
      }
      const parsed = await legacyParser(buffer);
      return parsed.text?.trim() ?? "";
    }
  }

  const mammoth = await import("mammoth");
  const result = await mammoth.extractRawText({ buffer });
  return result.value.trim();
}

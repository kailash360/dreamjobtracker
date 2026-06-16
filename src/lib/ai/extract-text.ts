const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;

async function runtimeImport(moduleName: string) {
  // Avoid static/bundled import shape issues in server runtimes.
  const importer = new Function("name", "return import(name);") as (name: string) => Promise<unknown>;
  return importer(moduleName) as Promise<Record<string, unknown>>;
}

export function validateUploadFile(file: File) {
  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new Error("File size exceeds 10MB limit.");
  }

  const mime = String(file.type ?? "").toLowerCase();
  const name = String(file.name ?? "").toLowerCase();
  const isPdf = mime === "application/pdf" || name.endsWith(".pdf");
  const isDocx =
    mime === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
    mime === "application/msword" ||
    name.endsWith(".docx") ||
    name.endsWith(".doc");
  if (!isPdf && !isDocx) {
    throw new Error("Unsupported file type. Only PDF and DOCX are allowed.");
  }
}

export async function extractTextFromFile(file: File): Promise<string> {
  validateUploadFile(file);
  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  const isPdf = String(file.type ?? "").toLowerCase() === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
  if (isPdf) {
    const pdfParseModule = await runtimeImport("pdf-parse");

    const PDFParseCtor =
      (pdfParseModule.PDFParse as (new (options: { data: Buffer }) => { getText: () => Promise<{ text?: string }>; destroy?: () => Promise<void> | void }) | undefined) ??
      (pdfParseModule.default as { PDFParse?: new (options: { data: Buffer }) => { getText: () => Promise<{ text?: string }>; destroy?: () => Promise<void> | void } } | undefined)
        ?.PDFParse;
    if (PDFParseCtor) {
      const parser = new PDFParseCtor({ data: buffer });
      const parsed = await parser.getText();
      await parser.destroy?.();
      return parsed.text?.trim() ?? "";
    }

    const legacyParser =
      (pdfParseModule.default as ((input: Buffer) => Promise<{ text?: string }>) | undefined) ??
      (pdfParseModule as unknown as ((input: Buffer) => Promise<{ text?: string }>) | undefined);
    if (legacyParser) {
      const parsed = await legacyParser(buffer);
      return parsed.text?.trim() ?? "";
    }

    throw new Error("Failed to parse PDF: unsupported pdf-parse runtime shape.");
  }

  const mammoth = (await runtimeImport("mammoth")) as {
    extractRawText?: (input: { buffer: Buffer }) => Promise<{ value?: string }>;
    default?: { extractRawText?: (input: { buffer: Buffer }) => Promise<{ value?: string }> };
  };
  const extractRawText = mammoth.extractRawText ?? mammoth.default?.extractRawText;
  if (!extractRawText) {
    throw new Error("Failed to parse DOCX: unsupported mammoth runtime shape.");
  }
  const result = await extractRawText({ buffer });
  return result.value?.trim() ?? "";
}

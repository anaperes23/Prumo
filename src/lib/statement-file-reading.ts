import { STATEMENT_TEXT_LENGTH } from "@/lib/statement-file-policy";

const TEXT_PREFIX_BYTES = STATEMENT_TEXT_LENGTH * 4;
const MAXIMUM_PDF_PAGES = 20;
const BINARY_CHUNK = 8192;

export interface FileReadingInput {
  readonly text: string;
  readonly file: string;
  readonly partial: boolean;
}

export async function readStatementTextPrefix(
  file: Readonly<{
    size: number;
    slice: (start: number, end: number) => Readonly<{ text: () => Promise<string> }>;
  }>,
): Promise<FileReadingInput> {
  const prefix = await file.slice(0, TEXT_PREFIX_BYTES).text();
  return {
    text: prefix.slice(0, STATEMENT_TEXT_LENGTH),
    file: "",
    partial: file.size > TEXT_PREFIX_BYTES || prefix.length > STATEMENT_TEXT_LENGTH,
  };
}

function pdfHeaderStart(bytes: Uint8Array): number {
  for (let start = 0; start <= bytes.length - 5; start += 1) {
    if (
      bytes[start] === 0x25 &&
      bytes[start + 1] === 0x50 &&
      bytes[start + 2] === 0x44 &&
      bytes[start + 3] === 0x46 &&
      bytes[start + 4] === 0x2d
    ) {
      return start;
    }
  }
  return -1;
}

export async function statementDataUrl(
  file: Readonly<{ name: string; type: string; arrayBuffer: () => Promise<ArrayBuffer> }>,
): Promise<string> {
  const pdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
  let bytes = new Uint8Array(await file.arrayBuffer());
  if (pdf) {
    // Some bank sharing flows add empty bytes before a valid PDF; its reader requires %PDF first.
    const header = pdfHeaderStart(bytes);
    if (header > 0) {
      bytes = bytes.subarray(header);
    }
  }
  let binary = "";
  for (let start = 0; start < bytes.length; start += BINARY_CHUNK) {
    binary += String.fromCodePoint(...bytes.subarray(start, start + BINARY_CHUNK));
  }
  const mime = file.type === "" && pdf ? "application/pdf" : file.type;
  return `data:${mime};base64,${btoa(binary)}`;
}

// PDF bytes come from local File slices, regardless of a storage server's range support.
export async function readLargeStatementPdf(file: File): Promise<FileReadingInput> {
  const { getDocument, GlobalWorkerOptions, PDFDataRangeTransport } = await import("pdfjs-dist");
  const { default: workerUrl } = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
  GlobalWorkerOptions.workerSrc = workerUrl;
  const rangeSize = 256 * 1024;
  const first = new Uint8Array(await file.slice(0, rangeSize).arrayBuffer());
  const range = new PDFDataRangeTransport(file.size, first);
  range.requestDataRange = (begin: number, end: number): void => {
    void file
      .slice(begin, end)
      .arrayBuffer()
      .then((buffer) => {
        range.onDataRange(begin, new Uint8Array(buffer));
        return null;
      })
      .catch(() => {
        void task.destroy();
      });
  };
  const task = getDocument({
    range,
    disableAutoFetch: true,
    disableStream: true,
    rangeChunkSize: rangeSize,
  });
  try {
    const document = await task.promise;
    const count = Math.min(document.numPages, MAXIMUM_PDF_PAGES);
    const readPages = async (
      number: number,
      previous: string,
    ): Promise<{ text: string; pagesRead: number }> => {
      if (number > count || previous.length >= STATEMENT_TEXT_LENGTH) {
        return { text: previous, pagesRead: number - 1 };
      }
      const page = await document.getPage(number);
      const content = await page.getTextContent();
      const next =
        previous + content.items.map((item) => ("str" in item ? item.str : "")).join(" ") + "\n";
      page.cleanup();
      return readPages(number + 1, next);
    };
    const { text, pagesRead } = await readPages(1, "");
    if (text.trim() !== "") {
      return {
        text: text.slice(0, STATEMENT_TEXT_LENGTH),
        file: "",
        partial: pagesRead < document.numPages || text.length > STATEMENT_TEXT_LENGTH,
      };
    }
    // A scanned PDF needs a bounded image for the existing document reader.
    const page = await document.getPage(1);
    const original = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: Math.min(2, 2000 / original.width) });
    const canvas = window.document.createElement("canvas");
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    await page.render({ canvas, viewport }).promise;
    const image = canvas.toDataURL("image/jpeg", 0.85);
    canvas.width = 0;
    canvas.height = 0;
    return { text: "", file: image, partial: document.numPages > 1 };
  } finally {
    await task.destroy();
  }
}

export async function readLargeStatementImage(file: File): Promise<FileReadingInput> {
  const bitmap = await createImageBitmap(file, { resizeWidth: 1600, resizeQuality: "high" });
  try {
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext("2d");
    if (context === null) {
      throw new Error("Não foi possível ler a foto.");
    }
    context.drawImage(bitmap, 0, 0);
    const image = canvas.toDataURL("image/jpeg", 0.85);
    canvas.width = 0;
    canvas.height = 0;
    return { text: "", file: image, partial: false };
  } finally {
    bitmap.close();
  }
}

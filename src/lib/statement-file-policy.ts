export const MAXIMUM_STATEMENT_BYTES = 2 * 1024 * 1024 * 1024;
export const INLINE_STATEMENT_BYTES = 5_000_000;
export const STATEMENT_TEXT_LENGTH = 60_000;
export const STATEMENT_UPLOAD_CHUNK = 6 * 1024 * 1024;
export const STATEMENT_BUCKET = "statements";

export function canUploadStatement(size: number): boolean {
  return Number.isSafeInteger(size) && size > 0 && size <= MAXIMUM_STATEMENT_BYTES;
}

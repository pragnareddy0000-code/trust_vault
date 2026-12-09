import { UnsupportedMediaTypeError } from "@/lib/authz/errors";

export const INLINE_SAFE_MIME_TYPES = new Set<string>([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "text/plain",
]);

export const ALLOWED_UPLOAD_MIME_TYPES = new Set<string>([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "text/plain",
  "text/csv",
  "application/json",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/zip",
]);

export function isInlineSafeMimeType(mimeType: string): boolean {
  return INLINE_SAFE_MIME_TYPES.has(mimeType);
}

function hasMagicBytes(buf: Buffer, signature: number[]): boolean {
  if (buf.length < signature.length) return false;
  return signature.every((byte, idx) => buf[idx] === byte);
}

function isLikelyPlainText(buf: Buffer): boolean {
  if (buf.length === 0) return false;
  const sample = buf.subarray(0, Math.min(buf.length, 4096));
  for (let i = 0; i < sample.length; i++) {
    if (sample[i] === 0x00) return false;
  }
  return true;
}

/**
 * Validates that the declared MIME type is allow-listed and matches magic bytes
 * (where applicable) so attackers cannot upload HTML/JS/SVG disguised as safe types.
 */
export function validateMimeAndMagicBytes(
  declaredMime: string,
  buffer: Buffer
): string {
  const normalized = declaredMime.split(";")[0].trim().toLowerCase();

  if (!ALLOWED_UPLOAD_MIME_TYPES.has(normalized)) {
    throw new UnsupportedMediaTypeError(
      `File type '${normalized || "unknown"}' is not allowed`
    );
  }

  if (normalized === "application/pdf") {
    // %PDF-
    if (!hasMagicBytes(buffer, [0x25, 0x50, 0x44, 0x46, 0x2d])) {
      throw new UnsupportedMediaTypeError("Invalid PDF file signature");
    }
  } else if (normalized === "image/png") {
    if (
      !hasMagicBytes(buffer, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    ) {
      throw new UnsupportedMediaTypeError("Invalid PNG file signature");
    }
  } else if (normalized === "image/jpeg") {
    if (!hasMagicBytes(buffer, [0xff, 0xd8, 0xff])) {
      throw new UnsupportedMediaTypeError("Invalid JPEG file signature");
    }
  } else if (
    normalized ===
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
    normalized ===
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" ||
    normalized === "application/zip"
  ) {
    // PK\x03\x04
    if (!hasMagicBytes(buffer, [0x50, 0x4b, 0x03, 0x04])) {
      throw new UnsupportedMediaTypeError("Invalid archive/Office file signature");
    }
  } else if (
    normalized === "text/plain" ||
    normalized === "text/csv" ||
    normalized === "application/json"
  ) {
    if (!isLikelyPlainText(buffer)) {
      throw new UnsupportedMediaTypeError("Binary content is not valid text");
    }
  }

  return normalized;
}


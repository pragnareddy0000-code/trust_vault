import { describe, expect, it } from "vitest";
import {
  BadRequestError,
  PayloadTooLargeError,
  UnsupportedMediaTypeError,
} from "@/lib/authz/errors";
import { readStreamWithLimit } from "@/lib/upload/limits";
import {
  isInlineSafeMimeType,
  validateMimeAndMagicBytes,
} from "@/lib/upload/types";

describe("Upload size and MIME limits", () => {
  it("accepts payloads within the byte limit and computes SHA-256", async () => {
    const content = Buffer.from("%PDF-1.7\nHello TrustVault\n");
    const blob = new Blob([content], { type: "application/pdf" });
    const res = await readStreamWithLimit(blob, 1024);

    expect(res.sizeBytes).toBe(content.length);
    expect(res.buffer.equals(content)).toBe(true);
    expect(res.sha256).toHaveLength(64);
  });

  it("aborts and throws 413 PayloadTooLargeError when stream exceeds limit", async () => {
    const oversized = new Uint8Array(1025);
    const blob = new Blob([oversized]);

    await expect(readStreamWithLimit(blob, 1024)).rejects.toBeInstanceOf(
      PayloadTooLargeError
    );
  });

  it("rejects empty uploads with 400 BadRequestError", async () => {
    const blob = new Blob([]);
    await expect(readStreamWithLimit(blob, 1024)).rejects.toBeInstanceOf(
      BadRequestError
    );
  });

  it("validates PDF, PNG, JPEG, and plain text magic bytes", () => {
    expect(
      validateMimeAndMagicBytes(
        "application/pdf",
        Buffer.from("%PDF-1.5\n...")
      )
    ).toBe("application/pdf");

    expect(
      validateMimeAndMagicBytes(
        "image/png",
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00])
      )
    ).toBe("image/png");

    expect(
      validateMimeAndMagicBytes(
        "image/jpeg",
        Buffer.from([0xff, 0xd8, 0xff, 0xe0])
      )
    ).toBe("image/jpeg");

    expect(
      validateMimeAndMagicBytes("text/plain; charset=utf-8", Buffer.from("hi"))
    ).toBe("text/plain");
  });

  it("rejects disguised executables/HTML/SVG with 415 UnsupportedMediaTypeError", () => {
    expect(() =>
      validateMimeAndMagicBytes("text/html", Buffer.from("<script>alert(1)</script>"))
    ).toThrow(UnsupportedMediaTypeError);

    expect(() =>
      validateMimeAndMagicBytes("image/svg+xml", Buffer.from("<svg/>"))
    ).toThrow(UnsupportedMediaTypeError);

    expect(() =>
      validateMimeAndMagicBytes(
        "application/pdf",
        Buffer.from("MZ\x90\x00not-a-pdf")
      )
    ).toThrow(UnsupportedMediaTypeError);
  });

  it("only marks safe types for inline viewing", () => {
    expect(isInlineSafeMimeType("application/pdf")).toBe(true);
    expect(isInlineSafeMimeType("image/png")).toBe(true);
    expect(isInlineSafeMimeType("image/jpeg")).toBe(true);
    expect(isInlineSafeMimeType("text/plain")).toBe(true);
    expect(isInlineSafeMimeType("application/zip")).toBe(false);
    expect(isInlineSafeMimeType("text/html")).toBe(false);
  });
});


import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { HttpError } from "@/lib/authz/errors";

export function jsonOk<T>(data: T, status = 200): NextResponse {
  return NextResponse.json(data, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
    },
  });
}

export function jsonError(
  status: number,
  code: string,
  message: string
): NextResponse {
  return NextResponse.json(
    {
      error: {
        code,
        message,
      },
    },
    {
      status,
      headers: {
        "Cache-Control": "private, no-store",
      },
    }
  );
}

export function handleRouteError(err: unknown): NextResponse {
  if (err instanceof HttpError) {
    return jsonError(err.status, err.code, err.message);
  }

  if (err instanceof ZodError) {
    const first = err.issues[0];
    return jsonError(
      400,
      "BAD_REQUEST",
      first ? `${first.path.join(".") || "input"}: ${first.message}` : "Invalid request"
    );
  }

  console.error("[TrustVault] Unhandled route error:", err);
  return jsonError(500, "INTERNAL_ERROR", "Internal server error");
}


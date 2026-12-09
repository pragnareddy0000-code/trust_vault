"use client";

import { useState } from "react";
import { AuditTable } from "@/components/AuditTable";

interface VerifyResult {
  ok: boolean;
  totalEntries: number;
  headHash: string | null;
  brokenSeq: number | null;
  reason: string | null;
}

export default function AdminAuditPage() {
  const [verifying, setVerifying] = useState(false);
  const [verifyResult, setVerifyResult] = useState<VerifyResult | null>(null);

  async function handleVerify() {
    setVerifying(true);
    try {
      const res = await fetch("/api/audit/verify", { cache: "no-store" });
      const data = await res.json();
      setVerifyResult(data);
    } finally {
      setVerifying(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">
            Admin Global Audit Trail
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Append-only, SHA-256 hash-chained log across all users and
            documents.
          </p>
        </div>

        <button
          type="button"
          onClick={handleVerify}
          disabled={verifying}
          className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
        >
          {verifying ? "Verifying..." : "Verify Hash Chain"}
        </button>
      </div>

      {verifyResult && (
        <div
          className={`rounded-xl border p-4 text-sm ${
            verifyResult.ok
              ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200"
              : "border-red-500/40 bg-red-500/10 text-red-200"
          }`}
        >
          {verifyResult.ok ? (
            <div>
              <strong>Chain valid:</strong> {verifyResult.totalEntries} entries
              verified. Head hash:{" "}
              <span className="font-mono text-xs">
                {verifyResult.headHash ?? "empty"}
              </span>
            </div>
          ) : (
            <div>
              <strong>Tamper detected!</strong> Broken at seq #
              {verifyResult.brokenSeq}: {verifyResult.reason}
            </div>
          )}
        </div>
      )}

      <AuditTable endpoint="/api/audit" enableRealtime />
    </div>
  );
}


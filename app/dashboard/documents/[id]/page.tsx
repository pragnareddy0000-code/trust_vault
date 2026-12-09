"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { AuditTable } from "@/components/AuditTable";
import { SharePanel, type ShareItem } from "@/components/SharePanel";

interface DocumentDetail {
  id: string;
  title: string;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  ownerId: string;
  ownerEmail: string;
  createdAt: string;
}

const INLINE_SAFE = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "text/plain",
]);

export default function DocumentDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const documentId = params.id;

  const [doc, setDoc] = useState<DocumentDetail | null>(null);
  const [permission, setPermission] = useState<string>("none");
  const [shares, setShares] = useState<ShareItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);

  const isOwnerOrAdmin = permission === "owner" || permission === "admin";
  const canDownload =
    isOwnerOrAdmin || permission === "download";

  const loadDocument = useCallback(async () => {
    try {
      const res = await fetch(`/api/documents/${documentId}`, {
        cache: "no-store",
      });
      const body = await res.json();
      if (!res.ok) {
        setError(body?.error?.message || "Document not found");
        setLoading(false);
        return;
      }

      setDoc(body.document);
      setPermission(body.permission);

      if (body.permission === "owner" || body.permission === "admin") {
        const sharesRes = await fetch(`/api/documents/${documentId}/shares`, {
          cache: "no-store",
        });
        if (sharesRes.ok) {
          const sharesData = await sharesRes.json();
          setShares(sharesData.shares ?? []);
        }
      }
    } catch {
      setError("Failed to load document");
    } finally {
      setLoading(false);
    }
  }, [documentId]);

  useEffect(() => {
    loadDocument();
  }, [loadDocument]);

  async function handleDelete() {
    if (!confirm("Soft-delete this document and revoke all access?")) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/documents/${documentId}`, {
        method: "DELETE",
      });
      if (res.ok) {
        router.push("/dashboard/my-documents");
      } else {
        const body = await res.json();
        setError(body?.error?.message || "Delete failed");
      }
    } finally {
      setDeleting(false);
    }
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-8 text-sm text-slate-400">
        Loading document...
      </div>
    );
  }

  if (error || !doc) {
    return (
      <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-8 text-sm text-red-300">
        {error || "Document not found"}
      </div>
    );
  }

  const canViewInline = INLINE_SAFE.has(doc.mimeType);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-slate-800 bg-slate-900/70 p-6">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold text-white">{doc.title}</h1>
            <span className="rounded-full border border-sky-500/30 bg-sky-500/10 px-2.5 py-0.5 text-xs font-medium text-sky-300">
              {permission}
            </span>
          </div>
          <div className="mt-2 space-y-1 text-xs text-slate-400">
            <div>File: {doc.originalFilename}</div>
            <div>
              Type: {doc.mimeType} • Size: {doc.sizeBytes} bytes
            </div>
            <div>Owner: {doc.ownerEmail}</div>
            <div className="font-mono">SHA-256: {doc.sha256}</div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {canViewInline && (
            <a
              href={`/api/documents/${doc.id}/view`}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-700"
            >
              View inline
            </a>
          )}

          {canDownload && (
            <a
              href={`/api/documents/${doc.id}/download`}
              className="rounded-lg bg-sky-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400"
            >
              Download
            </a>
          )}

          {isOwnerOrAdmin && (
            <button
              type="button"
              disabled={deleting}
              onClick={handleDelete}
              className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-2 text-xs font-semibold text-red-300 hover:bg-red-500/20 disabled:opacity-50"
            >
              {deleting ? "Deleting..." : "Delete"}
            </button>
          )}
        </div>
      </div>

      {canViewInline ? (
        <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
          <div className="border-b border-slate-800 px-4 py-2 text-xs text-slate-400">
            Inline Preview (streamed through TrustVault server)
          </div>
          <iframe
            title={doc.title}
            src={`/api/documents/${doc.id}/view`}
            className="h-[460px] w-full bg-white"
          />
        </div>
      ) : (
        <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-5 text-xs text-slate-400">
          Inline preview is disabled for {doc.mimeType}.{" "}
          {canDownload
            ? "Use the Download button above."
            : "Your access is view-only, and this file type requires download permission."}
        </div>
      )}

      {isOwnerOrAdmin && (
        <>
          <SharePanel
            documentId={doc.id}
            initialShares={shares}
            onChanged={loadDocument}
          />
          <AuditTable
            endpoint={`/api/documents/${doc.id}/audit`}
            documentId={doc.id}
            enableRealtime={false}
          />
        </>
      )}
    </div>
  );
}


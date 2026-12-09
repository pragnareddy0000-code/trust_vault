"use client";

import { useState, type FormEvent } from "react";

export interface ShareItem {
  id: string;
  granteeId: string;
  granteeEmail: string;
  granteeName: string | null;
  permission: "view" | "download";
  createdAt: string;
  revokedAt: string | null;
}

export function SharePanel({
  documentId,
  initialShares,
  onChanged,
}: {
  documentId: string;
  initialShares: ShareItem[];
  onChanged?: () => void;
}) {
  const [shares, setShares] = useState<ShareItem[]>(initialShares);
  const [email, setEmail] = useState("");
  const [permission, setPermission] = useState<"view" | "download">("view");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function refreshShares() {
    const res = await fetch(`/api/documents/${documentId}/shares`);
    if (res.ok) {
      const data = await res.json();
      setShares(data.shares ?? []);
    }
    onChanged?.();
  }

  async function handleGrant(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await fetch(`/api/documents/${documentId}/shares`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, permission }),
      });
      const body = await res.json();
      if (!res.ok) {
        setError(body?.error?.message || "Failed to grant access");
        return;
      }
      setEmail("");
      await refreshShares();
    } catch {
      setError("Network error while granting share");
    } finally {
      setBusy(false);
    }
  }

  async function handleChangePermission(
    shareId: string,
    nextPermission: "view" | "download"
  ) {
    setError(null);
    setBusy(true);
    try {
      const res = await fetch(
        `/api/documents/${documentId}/shares/${shareId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ permission: nextPermission }),
        }
      );
      if (!res.ok) {
        const body = await res.json();
        setError(body?.error?.message || "Failed to update permission");
        return;
      }
      await refreshShares();
    } finally {
      setBusy(false);
    }
  }

  async function handleRevoke(shareId: string) {
    setError(null);
    setBusy(true);
    try {
      const res = await fetch(
        `/api/documents/${documentId}/shares/${shareId}`,
        { method: "DELETE" }
      );
      if (!res.ok) {
        const body = await res.json();
        setError(body?.error?.message || "Failed to revoke share");
        return;
      }
      await refreshShares();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
      <h3 className="text-base font-semibold text-white">Access & Sharing</h3>
      <p className="mt-1 text-xs text-slate-400">
        Grant access to registered TrustVault users. Revoking stops access
        immediately.
      </p>

      <form onSubmit={handleGrant} className="mt-4 flex flex-wrap gap-3">
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="colleague@example.com"
          className="min-w-[220px] flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
        />
        <select
          value={permission}
          onChange={(e) =>
            setPermission(e.target.value as "view" | "download")
          }
          className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
        >
          <option value="view">View only</option>
          <option value="download">View + Download</option>
        </select>
        <button
          type="submit"
          disabled={busy}
          className="rounded-lg bg-sky-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-sky-400 disabled:opacity-50"
        >
          Share
        </button>
      </form>

      {error && (
        <p className="mt-3 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
          {error}
        </p>
      )}

      <div className="mt-5 space-y-2">
        {shares.length === 0 ? (
          <p className="text-xs text-slate-500">
            Not shared with anyone yet (private to owner).
          </p>
        ) : (
          shares.map((s) => (
            <div
              key={s.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2.5"
            >
              <div>
                <div className="text-sm font-medium text-white">
                  {s.granteeEmail}
                </div>
                <div className="text-xs text-slate-500">
                  Granted {new Date(s.createdAt).toLocaleString()}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <select
                  aria-label={`Permission for ${s.granteeEmail}`}
                  value={s.permission}
                  disabled={busy}
                  onChange={(e) =>
                    handleChangePermission(
                      s.id,
                      e.target.value as "view" | "download"
                    )
                  }
                  className="rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-white"
                >
                  <option value="view">View only</option>
                  <option value="download">Download</option>
                </select>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleRevoke(s.id)}
                  className="rounded-md border border-red-500/40 bg-red-500/10 px-2.5 py-1 text-xs font-medium text-red-300 hover:bg-red-500/20 disabled:opacity-50"
                >
                  Revoke
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}


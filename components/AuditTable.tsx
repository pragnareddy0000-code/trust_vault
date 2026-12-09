"use client";

import { useCallback, useEffect, useState } from "react";
import { useLiveQuery } from "@neon/realtime-react";
import type { SealedLiveQuery } from "@neon/realtime/client";
import { useRealtimeEnabled } from "./RealtimeProvider";

export interface AuditEntryItem {
  seq: number;
  id: string;
  actorId: string | null;
  actorEmail: string | null;
  action: string;
  documentId: string | null;
  shareId: string | null;
  metadata: Record<string, unknown>;
  entryHash: string;
  createdAt: string;
}

function AuditRows({ entries }: { entries: AuditEntryItem[] }) {
  if (entries.length === 0) {
    return (
      <div className="p-6 text-center text-sm text-slate-400">
        No audit entries recorded yet.
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-xs">
        <thead className="border-b border-slate-800 bg-slate-950/60 uppercase text-slate-400">
          <tr>
            <th className="px-3 py-2.5">Seq</th>
            <th className="px-3 py-2.5">Time</th>
            <th className="px-3 py-2.5">Action</th>
            <th className="px-3 py-2.5">Actor</th>
            <th className="px-3 py-2.5">Document</th>
            <th className="px-3 py-2.5">Entry Hash</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-800">
          {entries.map((row) => (
            <tr key={row.seq} className="hover:bg-slate-800/30">
              <td className="px-3 py-2 font-mono text-slate-400">#{row.seq}</td>
              <td className="px-3 py-2 text-slate-300">
                {new Date(row.createdAt).toLocaleString()}
              </td>
              <td className="px-3 py-2">
                <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-sky-300">
                  {row.action}
                </span>
              </td>
              <td className="px-3 py-2 text-slate-300">
                {row.actorEmail || row.actorId || "anonymous"}
              </td>
              <td className="px-3 py-2 font-mono text-slate-400">
                {row.documentId ? `${row.documentId.slice(0, 8)}…` : "—"}
              </td>
              <td className="px-3 py-2 font-mono text-emerald-300/80">
                {row.entryHash.slice(0, 14)}…
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function LiveAuditSubscriber({
  sealedQuery,
  refreshQuery,
  documentId,
  fallbackEntries,
  onFallback,
}: {
  sealedQuery: SealedLiveQuery<AuditEntryItem>;
  refreshQuery: () => Promise<SealedLiveQuery<AuditEntryItem>>;
  documentId?: string;
  fallbackEntries: AuditEntryItem[];
  onFallback: () => void;
}) {
  const { data, status } = useLiveQuery(sealedQuery, { refreshQuery });

  useEffect(() => {
    if (status === "error") {
      onFallback();
    }
  }, [status, onFallback]);

  const rows = ((data as readonly AuditEntryItem[] | undefined) ?? fallbackEntries).filter(
    (entry) => (!documentId ? true : entry.documentId === documentId)
  );

  return <AuditRows entries={[...rows]} />;
}

function LiveAuditView({
  documentId,
  fallbackEntries,
  onFallback,
}: {
  documentId?: string;
  fallbackEntries: AuditEntryItem[];
  onFallback: () => void;
}) {
  const [sealedQuery, setSealedQuery] =
    useState<SealedLiveQuery<AuditEntryItem> | null>(null);

  const requestSealedQuery = useCallback(async () => {
    const res = await fetch("/api/realtime/audit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ limit: 50 }),
    });
    if (!res.ok) {
      throw new Error("Failed to seal audit query");
    }
    const data = await res.json();
    if (!data?.sealedQuery) {
      throw new Error("Missing sealedQuery in response");
    }
    return data.sealedQuery as SealedLiveQuery<AuditEntryItem>;
  }, []);

  useEffect(() => {
    let active = true;
    requestSealedQuery()
      .then((q) => {
        if (active) setSealedQuery(q);
      })
      .catch(() => {
        if (active) onFallback();
      });
    return () => {
      active = false;
    };
  }, [requestSealedQuery, onFallback]);

  if (!sealedQuery) {
    return <AuditRows entries={fallbackEntries} />;
  }

  return (
    <LiveAuditSubscriber
      sealedQuery={sealedQuery}
      refreshQuery={requestSealedQuery}
      documentId={documentId}
      fallbackEntries={fallbackEntries}
      onFallback={onFallback}
    />
  );
}

export function AuditTable({
  endpoint,
  documentId,
  enableRealtime = true,
}: {
  endpoint: string;
  documentId?: string;
  enableRealtime?: boolean;
}) {
  const realtimeConfigured = useRealtimeEnabled();
  const [usePolling, setUsePolling] = useState(
    !enableRealtime || !realtimeConfigured
  );
  const [entries, setEntries] = useState<AuditEntryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const enablePolling = useCallback(() => setUsePolling(true), []);

  const fetchPolling = useCallback(async () => {
    try {
      const res = await fetch(endpoint, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setEntries(data.entries ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [endpoint]);

  useEffect(() => {
    fetchPolling();
    if (!usePolling) return;
    const interval = setInterval(fetchPolling, 5000);
    return () => clearInterval(interval);
  }, [fetchPolling, usePolling]);

  return (
    <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900/70">
      <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
        <h3 className="text-sm font-semibold text-white">Audit Trail</h3>
        <span className="text-xs text-slate-400">
          {usePolling ? "Polling every 5s" : "Live (Neon Realtime)"}
        </span>
      </div>

      {!usePolling ? (
        <LiveAuditView
          documentId={documentId}
          fallbackEntries={entries}
          onFallback={enablePolling}
        />
      ) : loading && entries.length === 0 ? (
        <div className="p-6 text-center text-sm text-slate-400">
          Loading audit trail...
        </div>
      ) : (
        <AuditRows entries={entries} />
      )}
    </div>
  );
}


"use client";

import { useCallback, useEffect, useState } from "react";
import { useLiveQuery } from "@neon/realtime-react";
import type { SealedLiveQuery } from "@neon/realtime/client";
import {
  DocumentTable,
  type DocumentListItem,
} from "@/components/DocumentTable";
import { useRealtimeEnabled } from "@/components/RealtimeProvider";

interface LiveSharedRow {
  shareId: string;
  documentId: string;
  title: string;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  permission: string;
  documentCreatedAt: string;
}

function LiveSharedSubscriber({
  sealedQuery,
  refreshQuery,
  fallbackDocs,
  onFallback,
}: {
  sealedQuery: SealedLiveQuery<LiveSharedRow>;
  refreshQuery: () => Promise<SealedLiveQuery<LiveSharedRow>>;
  fallbackDocs: DocumentListItem[];
  onFallback: () => void;
}) {
  const { data, status } = useLiveQuery(sealedQuery, { refreshQuery });

  useEffect(() => {
    if (status === "error") {
      onFallback();
    }
  }, [status, onFallback]);

  const rows: DocumentListItem[] = data
    ? data.map((r) => ({
        id: r.documentId,
        title: r.title,
        originalFilename: r.originalFilename,
        mimeType: r.mimeType,
        sizeBytes: r.sizeBytes,
        permission: r.permission,
        createdAt: r.documentCreatedAt,
      }))
    : fallbackDocs;

  return <DocumentTable documents={rows} mode="shared" />;
}

function LiveSharedView({
  fallbackDocs,
  onFallback,
}: {
  fallbackDocs: DocumentListItem[];
  onFallback: () => void;
}) {
  const [sealedQuery, setSealedQuery] =
    useState<SealedLiveQuery<LiveSharedRow> | null>(null);

  const requestSealedQuery = useCallback(async () => {
    const res = await fetch("/api/realtime/shared", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ limit: 50 }),
    });
    if (!res.ok) {
      throw new Error("Failed to seal shared-with-me query");
    }
    const data = await res.json();
    if (!data?.sealedQuery) {
      throw new Error("Missing sealedQuery in response");
    }
    return data.sealedQuery as SealedLiveQuery<LiveSharedRow>;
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
    return <DocumentTable documents={fallbackDocs} mode="shared" />;
  }

  return (
    <LiveSharedSubscriber
      sealedQuery={sealedQuery}
      refreshQuery={requestSealedQuery}
      fallbackDocs={fallbackDocs}
      onFallback={onFallback}
    />
  );
}

export default function SharedWithMePage() {
  const realtimeConfigured = useRealtimeEnabled();
  const [usePolling, setUsePolling] = useState(!realtimeConfigured);
  const [docs, setDocs] = useState<DocumentListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const enablePolling = useCallback(() => setUsePolling(true), []);

  const fetchPolling = useCallback(async () => {
    try {
      const res = await fetch("/api/documents?scope=shared", {
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        setDocs(data.documents ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPolling();
    if (!usePolling) return;
    const timer = setInterval(fetchPolling, 5000);
    return () => clearInterval(timer);
  }, [fetchPolling, usePolling]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-white">Shared with me</h1>
          <p className="mt-1 text-sm text-slate-400">
            Active grants only. Revoked documents disappear immediately.
          </p>
        </div>
        <span className="rounded-full border border-slate-700 bg-slate-900 px-3 py-1 text-xs text-slate-300">
          {usePolling ? "Polling (5s)" : "Live (Neon Realtime)"}
        </span>
      </div>

      {!usePolling ? (
        <LiveSharedView
          fallbackDocs={docs}
          onFallback={enablePolling}
        />
      ) : loading ? (
        <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-6 text-sm text-slate-400">
          Loading shared documents...
        </div>
      ) : (
        <DocumentTable documents={docs} mode="shared" />
      )}
    </div>
  );
}


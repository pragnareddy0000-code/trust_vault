"use client";

import { createContext, useContext, useMemo } from "react";
import { createRealtimeClient } from "@neon/realtime/client";
import { RealtimeProvider } from "@neon/realtime-react";

const RealtimeEnabledContext = createContext<boolean>(false);

export function useRealtimeEnabled(): boolean {
  return useContext(RealtimeEnabledContext);
}

export function TrustVaultRealtimeProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const url = process.env.NEXT_PUBLIC_NEON_REALTIME_URL;

  const client = useMemo(() => {
    if (!url) return null;
    return createRealtimeClient({ url });
  }, [url]);

  if (!client) {
    return (
      <RealtimeEnabledContext.Provider value={false}>
        {children}
      </RealtimeEnabledContext.Provider>
    );
  }

  return (
    <RealtimeEnabledContext.Provider value={true}>
      <RealtimeProvider client={client}>{children}</RealtimeProvider>
    </RealtimeEnabledContext.Provider>
  );
}


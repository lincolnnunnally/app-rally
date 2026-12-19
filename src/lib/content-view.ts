import { useEffect } from "react";
import { initTelemetry, trackPageView } from "@/lib/telemetry";

/**
 * Count a visit to a content page (the coaching articles) in the ecosystem's shared visit counter
 * (ecosystem-telemetry -> public.lpl_events, app 'rally'), with the visit's utm tags, so the owner can see
 * which pieces bring people (owner, 2026-12-19). `telemetry.ts` is the shared client, copied unchanged
 * from AppEngine `shared-client/lpl-telemetry/telemetry.ts`. One page_view per article shown, including
 * one reached by a link inside the app. Nothing personal is sent and Do Not Track is honoured.
 */
export function useContentView(key: string) {
  useEffect(() => {
    initTelemetry({ app: "rally" });
    trackPageView();
  }, [key]);
}

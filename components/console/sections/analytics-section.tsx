"use client";

import { InsightsScreen } from "@/components/insights/insights-screen";
import { AskPanel } from "@/components/panels/work/ask-panel";
import { REVIEW_ROLES } from "@/lib/auth/roles";
import { useStaff } from "../console-shell";

/** Staff analytics: "Ask the data", then the same aggregates as the public insights page, with the downloads. */
export function AnalyticsSection() {
  const { token, me } = useStaff();
  return <InsightsScreen lead={<AskPanel token={token} canOpenHotspots={REVIEW_ROLES.includes(me.role)} />} />;
}

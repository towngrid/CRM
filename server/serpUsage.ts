// The SerpAPI budget check used by Business Search and the contact owner-name finder: this month's
// credits (table serp_usage) and the hourly limit (the single "global" row of lead_discovery_config,
// a leftover table name from ESyCRM that still holds the limit). Moved here from the old
// lead-discovery.ts in Step 6c.
import { storage } from "./storage";
import type { LeadDiscoveryConfig, SerpUsage } from "@shared/schema";

function currentMonthYear(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

export async function getSerpUsageStatus(): Promise<{
  usage: SerpUsage;
  config: LeadDiscoveryConfig;
  isQuotaReached: boolean;
  warningLevel: "none" | "yellow" | "red" | "hardstop";
}> {
  const usage = await storage.getOrCreateSerpUsage(currentMonthYear());
  const config = await storage.getOrCreateLeadDiscoveryConfig("global");
  const used = usage.usedCredits || 0;
  const hardStop = usage.hardStopAt || 200;
  const quota = usage.monthlyQuota || 250;
  let warningLevel: "none" | "yellow" | "red" | "hardstop" = "none";
  if (used >= hardStop) warningLevel = "hardstop";
  else if (used >= quota * 0.7) warningLevel = "red";
  else if (used >= quota * 0.4) warningLevel = "yellow";
  return { usage, config, isQuotaReached: used >= hardStop, warningLevel };
}

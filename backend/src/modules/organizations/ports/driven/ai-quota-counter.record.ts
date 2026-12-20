import type { AiUsageKey } from "@planwise/shared";

export type AiQuotaCounterRecord = {
  id: string;
  organizationId: string;
  usage: AiUsageKey;
  period: string;
  count: number;
  createdAt?: Date;
  updatedAt?: Date;
};

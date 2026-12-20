export type CronRunRecord = {
  id: string;
  jobKey: string;
  service: string;
  status: "running" | "ok" | "error" | "skipped";
  startedAt: Date;
  finishedAt?: Date;
  durationMs?: number;
  stats?: Record<string, unknown>;
  errorMessage?: string;
};

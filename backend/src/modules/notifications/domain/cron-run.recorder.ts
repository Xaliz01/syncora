import { Injectable } from "@nestjs/common";
import type { CronRunResponse, CronRunStats, CronRunsListResponse } from "@planwise/shared";
import { AbstractCronRunRepository } from "../ports/driven/cron-run.repository.port";
import type { CronRunRecord } from "../ports/driven/cron-run.record";

@Injectable()
export class CronRunRecorder {
  private readonly serviceName = "notifications";

  constructor(private readonly cronRuns: AbstractCronRunRepository) {}

  async start(jobKey: string): Promise<string> {
    const doc = await this.cronRuns.create({
      jobKey,
      service: this.serviceName,
      status: "running",
      startedAt: new Date(),
    });
    return doc.id;
  }

  async finish(
    runId: string,
    outcome: {
      status: "ok" | "error" | "skipped";
      stats?: CronRunStats;
      errorMessage?: string;
    },
  ): Promise<void> {
    const finishedAt = new Date();
    const doc = await this.cronRuns.findById(runId);
    if (!doc) return;
    doc.status = outcome.status;
    doc.finishedAt = finishedAt;
    doc.durationMs = Math.max(0, finishedAt.getTime() - doc.startedAt.getTime());
    if (outcome.stats) doc.stats = outcome.stats;
    if (outcome.errorMessage) doc.errorMessage = outcome.errorMessage.slice(0, 2000);
    await this.cronRuns.save(doc);
  }

  async list(filters?: {
    jobKey?: string;
    limit?: number;
    offset?: number;
  }): Promise<CronRunsListResponse> {
    const limit = Math.min(Math.max(filters?.limit ?? 50, 1), 200);
    const offset = Math.max(filters?.offset ?? 0, 0);
    const query: Record<string, unknown> = {};
    if (filters?.jobKey?.trim()) query.jobKey = filters.jobKey.trim();

    const [total, docs] = await Promise.all([
      this.cronRuns.count(query),
      this.cronRuns.find(query, { sort: { startedAt: -1 }, skip: offset, limit: limit }),
    ]);

    return {
      total,
      runs: docs.map((doc) => this.toResponse(doc)),
    };
  }

  async getLatest(jobKey: string): Promise<CronRunResponse | null> {
    const doc = await this.cronRuns.findOne({ jobKey });
    return doc ? this.toResponse(doc) : null;
  }

  private toResponse(doc: CronRunRecord): CronRunResponse {
    return {
      id: doc.id,
      jobKey: doc.jobKey,
      service: doc.service,
      status: doc.status,
      startedAt: doc.startedAt.toISOString(),
      finishedAt: doc.finishedAt?.toISOString(),
      durationMs: doc.durationMs,
      stats: doc.stats as CronRunStats | undefined,
      errorMessage: doc.errorMessage,
    };
  }
}

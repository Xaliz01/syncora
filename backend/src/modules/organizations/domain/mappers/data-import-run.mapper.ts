import type { DataImportRunRecord } from "../../ports/driven/data-import-run.record";
import type { DataImportRunSummary } from "@planwise/shared";

export function toDataImportRunSummary(doc: DataImportRunRecord): DataImportRunSummary {
  return {
    id: doc.id,
    organizationId: doc.organizationId,
    entity: doc.entity,
    fileName: doc.fileName,
    createdByUserId: doc.createdByUserId,
    createdAt: doc.createdAt.toISOString(),
    status: doc.status,
    rolledBackAt: doc.rolledBackAt?.toISOString(),
    stats: {
      created: doc.stats.created,
      updated: doc.stats.updated,
      skipped: doc.stats.skipped,
      errorCount: doc.stats.errorCount,
    },
    createdCount:
      doc.status === "rolled_back" ? 0 : (doc.createdResourceIds?.length ?? doc.stats.created),
  };
}

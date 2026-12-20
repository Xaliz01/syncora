import type { CaseTemplateRecord } from "../../ports/driven/case-template.record";
import type { CaseTemplateResponse } from "@planwise/shared";

export function toTemplateResponse(doc: CaseTemplateRecord): CaseTemplateResponse {
  return {
    id: doc.id,
    organizationId: doc.organizationId,
    name: doc.name,
    description: doc.description,
    steps: (doc.steps ?? []).map((s) => ({
      name: s.name,
      description: s.description,
      order: s.order,
      todos: (s.todos ?? []).map((t) => ({
        label: t.label,
        description: t.description,
        dashboardRule: t.dashboardRule
          ? {
              showOnDashboard: t.dashboardRule.showOnDashboard,
              visibility: t.dashboardRule.visibility,
              profileIds: t.dashboardRule.profileIds,
              userIds: t.dashboardRule.userIds,
            }
          : undefined,
      })),
    })),
    createdAt: doc.createdAt?.toISOString(),
    updatedAt: doc.updatedAt?.toISOString(),
    isTestData: doc.isTestData === true,
  };
}

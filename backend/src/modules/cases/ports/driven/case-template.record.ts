import type { TodoDashboardVisibility } from "@planwise/shared";

export type TodoDashboardRuleRecord = {
  showOnDashboard: boolean;
  visibility?: TodoDashboardVisibility;
  profileIds: string[];
  userIds: string[];
};

export type TemplateStepTodoRecord = {
  label: string;
  description?: string;
  dashboardRule?: TodoDashboardRuleRecord;
};

export type TemplateStepRecord = {
  name: string;
  description?: string;
  order: number;
  todos: TemplateStepTodoRecord[];
};

export type CaseTemplateRecord = {
  id: string;
  organizationId: string;
  name: string;
  description?: string;
  steps: TemplateStepRecord[];
  deletedAt?: Date | null;
  isTestData: boolean;
  createdAt?: Date;
  updatedAt?: Date;
};

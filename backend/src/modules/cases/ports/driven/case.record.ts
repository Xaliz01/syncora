import type { BillingStatus, CasePriority, CaseStatus, TodoItemStatus } from "@planwise/shared";

export type CaseTodoItemRecord = {
  id: string;
  label: string;
  description?: string;
  status: TodoItemStatus;
  completedAt?: Date;
  completedBy?: string;
};

export type CaseStepRecord = {
  id: string;
  name: string;
  description?: string;
  order: number;
  todos: CaseTodoItemRecord[];
};

export type CaseAssigneeRecord = {
  userId: string;
  name: string;
};

export type CaseRecord = {
  id: string;
  organizationId: string;
  templateId?: string;
  customerId?: string;
  orderGiverId?: string;
  interventionSiteId?: string;
  caseNumber: string;
  reference?: string;
  title: string;
  description?: string;
  status: CaseStatus;
  billingStatus: BillingStatus;
  priority: CasePriority;
  assigneeId?: string;
  assigneeName?: string;
  assignees: CaseAssigneeRecord[];
  dueDate?: Date;
  tags: string[];
  steps: CaseStepRecord[];
  interventionCount: number;
  deletedAt?: Date | null;
  isTestData: boolean;
  importExternalId?: string;
  createdAt?: Date;
  updatedAt?: Date;
};

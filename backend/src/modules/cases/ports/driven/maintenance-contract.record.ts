import type {
  MaintenanceContractStatus,
  MaintenanceRemindBeforeDays,
  MaintenanceSchedulingMode,
} from "@planwise/shared";

export type MaintenanceContractRecord = {
  id: string;
  organizationId: string;
  customerId: string;
  siteId?: string;
  templateId?: string;
  title: string;
  description?: string;
  status: MaintenanceContractStatus;
  startDate: string;
  endDate?: string;
  recurrenceMonths: number;
  nextDueDate: string;
  schedulingMode?: MaintenanceSchedulingMode;
  remindBeforeDays?: MaintenanceRemindBeforeDays;
  schedulingPending?: boolean;
  reminderSentForDueDate?: string;
  defaultAssigneeId?: string;
  defaultTeamId?: string;
  lastGeneratedAt?: string;
  lastGeneratedCaseId?: string;
  lastGeneratedInterventionId?: string;
  visitHistory: Array<{
    caseId: string;
    interventionId: string;
    dueDate: string;
    generatedAt: string;
  }>;
  notes?: string;
  deletedAt?: Date | null;
  createdAt?: Date;
  updatedAt?: Date;
};

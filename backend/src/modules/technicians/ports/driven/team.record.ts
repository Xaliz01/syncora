export type TeamRecord = {
  id: string;
  organizationId: string;
  name: string;
  agenceId?: string;
  technicianIds: string[];
  status: string;
  calendarColor?: string;
  deletedAt?: Date | null;
  isTestData: boolean;
  createdAt?: Date;
  updatedAt?: Date;
};

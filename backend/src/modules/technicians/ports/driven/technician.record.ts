export type TechnicianRecord = {
  id: string;
  organizationId: string;
  firstName: string;
  lastName: string;
  email?: string;
  phone?: string;
  speciality?: string;
  status: string;
  userId?: string;
  calendarColor?: string;
  deletedAt?: Date | null;
  isTestData: boolean;
  createdAt?: Date;
  updatedAt?: Date;
};

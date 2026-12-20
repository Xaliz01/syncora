export type SentReminderRecord = {
  id: string;
  interventionId: string;
  userId: string;
  leadTime: number;
  createdAt?: Date;
  updatedAt?: Date;
};

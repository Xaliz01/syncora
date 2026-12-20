export type PushSubscriptionRecord = {
  id: string;
  userId: string;
  organizationId: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  createdAt?: Date;
  updatedAt?: Date;
};

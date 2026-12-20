export type OrganizationSubscriptionRecord = {
  id: string;
  organizationId: string;
  stripeCustomerId?: string;
  stripeSubscriptionId?: string;
  stripeStatus: string;
  trialEndsAt?: Date;
  trialExtensionCount: number;
  currentPeriodEnd?: Date;
  cancelAtPeriodEnd: boolean;
  activeAddons: string[];
  addonQuantities: Record<string, number>;
  addonStripeSubscriptionIds: Record<string, string>;
  createdAt?: Date;
  updatedAt?: Date;
};

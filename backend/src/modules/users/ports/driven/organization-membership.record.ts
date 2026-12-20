export type OrganizationMembershipRecord = {
  id: string;
  userId: string;
  organizationId: string;
  role: string;
  membershipStatus: "active" | "invited" | "disabled";
  deletedAt?: Date | null;
  createdAt?: Date;
  updatedAt?: Date;
};

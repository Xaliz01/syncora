import type { InvoiceMentions, TrialTestDataStatus } from "@planwise/shared";

export type OrganizationTrialTestDataRecord = {
  status: TrialTestDataStatus;
  injectedAt?: Date;
  errorMessage?: string | null;
};

export type OrganizationRecord = {
  id: string;
  name: string;
  siret: string;
  email?: string;
  phone?: string;
  addressLine1?: string;
  addressLine2?: string;
  postalCode?: string;
  city?: string;
  country?: string;
  logoDocumentId?: string;
  legalForm?: string;
  shareCapital?: string;
  rcsLabel?: string;
  vatNumber?: string;
  invoiceMentions?: InvoiceMentions;
  deletedAt?: Date | null;
  trialTestData?: OrganizationTrialTestDataRecord;
  createdAt?: Date;
  updatedAt?: Date;
};

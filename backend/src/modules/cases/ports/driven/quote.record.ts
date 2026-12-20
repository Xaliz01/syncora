import type { QuoteEmailSendEntry, QuoteStatus, TvaRate } from "@planwise/shared";

export type QuoteLineRecord = {
  id: string;
  articleId?: string;
  prestationId?: string;
  description: string;
  quantity: number;
  unitPrice: number;
  tvaRate: TvaRate;
  unit?: string;
};

export type QuoteRecord = {
  id: string;
  organizationId: string;
  caseId: string;
  quoteNumber: string;
  subject?: string;
  notes?: string;
  status: QuoteStatus;
  validUntil?: Date;
  lines: QuoteLineRecord[];
  emailSends?: QuoteEmailSendEntry[];
  deletedAt?: Date | null;
  isTestData: boolean;
  createdAt?: Date;
  updatedAt?: Date;
};

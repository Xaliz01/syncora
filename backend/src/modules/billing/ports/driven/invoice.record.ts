import type {
  InvoiceEmailSendEntry,
  InvoicePartySnapshot,
  InvoiceSellerSnapshot,
  LocalInvoiceKind,
  LocalInvoiceLine,
  LocalInvoiceStatus,
} from "@planwise/shared";

export type InvoiceRecord = {
  id: string;
  organizationId: string;
  caseId: string;
  quoteId?: string;
  kind: LocalInvoiceKind;
  status: LocalInvoiceStatus;
  number?: string;
  draftNumber?: string;
  invoiceDate: Date;
  situationNumber?: number;
  situationPercent?: number;
  amountHt: string;
  amountTtc: string;
  lines: LocalInvoiceLine[];
  customer: InvoicePartySnapshot;
  seller?: InvoiceSellerSnapshot;
  creditedInvoiceId?: string;
  caseTitle?: string;
  emailSends?: InvoiceEmailSendEntry[];
  interventionIds?: string[];
  finalizedAt?: Date;
  deletedAt?: Date;
  createdAt?: Date;
  updatedAt?: Date;
};

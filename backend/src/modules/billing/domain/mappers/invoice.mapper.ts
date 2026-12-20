import type { InvoiceRecord } from "../../ports/driven/invoice.record";
import type { LocalInvoiceResponse } from "@planwise/shared";

export function toInvoiceResponse(doc: InvoiceRecord): LocalInvoiceResponse {
  return {
    id: doc.id,
    organizationId: doc.organizationId,
    caseId: doc.caseId,
    quoteId: doc.quoteId,
    kind: doc.kind,
    status: doc.status,
    number: doc.number,
    draftNumber: doc.draftNumber,
    invoiceDate: doc.invoiceDate.toISOString(),
    situationNumber: doc.situationNumber,
    situationPercent: doc.situationPercent,
    amountHt: doc.amountHt,
    amountTtc: doc.amountTtc,
    lines: doc.lines,
    customer: doc.customer,
    seller: doc.seller,
    creditedInvoiceId: doc.creditedInvoiceId,
    caseTitle: doc.caseTitle,
    emailSends: doc.emailSends ?? [],
    interventionIds: doc.interventionIds ?? [],
    createdAt: doc.createdAt?.toISOString(),
    updatedAt: doc.updatedAt?.toISOString(),
    finalizedAt: doc.finalizedAt?.toISOString(),
  };
}

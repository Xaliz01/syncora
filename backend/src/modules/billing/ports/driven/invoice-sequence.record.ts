export type InvoiceSequenceRecord = {
  id: string;
  organizationId: string;
  series: "F" | "A";
  year: number;
  lastNumber: number;
  createdAt?: Date;
  updatedAt?: Date;
};

import type { ProspectOutreachEmailSend } from "@planwise/shared";

export type ProspectOutreachRecord = {
  id: string;
  siren: string;
  companyName: string;
  email: string;
  sentByUserId: string;
  sentByEmail: string;
  subject: string;
  status: "sent" | "failed" | "email_not_found" | "noted";
  sentAt: Date;
  comment?: string;
  emailSends?: ProspectOutreachEmailSend[];
  createdAt?: Date;
  updatedAt?: Date;
};

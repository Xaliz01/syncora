import type { PlatformEmailTemplatePurpose } from "@planwise/shared";

export type EmailTemplateRecord = {
  id: string;
  name: string;
  purpose: PlatformEmailTemplatePurpose;
  subject: string;
  body: string;
  footer: string;
  ctaLabel: string;
  ctaUrl: string;
  isDefault: boolean;
  createdAt?: Date;
  updatedAt?: Date;
};

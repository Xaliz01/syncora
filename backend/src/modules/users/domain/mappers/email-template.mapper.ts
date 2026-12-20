import type { EmailTemplateRecord } from "../../ports/driven/email-template.record";
import type { PlatformEmailTemplate } from "@planwise/shared";

export function toPlatformEmailTemplate(doc: EmailTemplateRecord): PlatformEmailTemplate {
  const createdAt = doc.createdAt?.toISOString() ?? new Date(0).toISOString();
  const updatedAt = doc.updatedAt?.toISOString() ?? createdAt;
  return {
    id: doc.id,
    name: doc.name,
    purpose: doc.purpose,
    subject: doc.subject,
    body: doc.body,
    footer: doc.footer,
    ctaLabel: doc.ctaLabel,
    ctaUrl: doc.ctaUrl,
    isDefault: Boolean(doc.isDefault),
    createdAt,
    updatedAt,
  };
}

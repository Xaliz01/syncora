import {
  BadRequestException,
  HttpException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import type {
  CreatePlatformEmailTemplateBody,
  PlatformEmailTemplate,
  PlatformEmailTemplatePreviewBody,
  PlatformEmailTemplatePreviewResponse,
  PlatformEmailTemplatePurpose,
  UpdatePlatformEmailTemplateBody,
} from "@planwise/shared";
import { interpolateEmailTemplatePlaceholders } from "@planwise/shared";
import { AbstractPlatformEmailTemplatesService } from "../ports/driving/platform-email-templates.service.port";
import { APP_PUBLIC_URL } from "./platform.constants";
import { AbstractEmailTemplatesService } from "../../users/ports/driving/email-templates.service.port";
import { AbstractEmailService } from "../../notifications/ports/driving/email.service.port";

@Injectable()
export class PlatformEmailTemplatesService extends AbstractPlatformEmailTemplatesService {
  private readonly logger = new Logger(PlatformEmailTemplatesService.name);

  constructor(
    private readonly templates: AbstractEmailTemplatesService,
    private readonly email: AbstractEmailService,
  ) {
    super();
  }

  async listEmailTemplates(purpose?: PlatformEmailTemplatePurpose) {
    try {
      return await this.templates.list(purpose ? { purpose } : undefined);
    } catch (err: unknown) {
      this.logger.warn(`Failed to list email templates: ${(err as Error).message}`);
      throw new ServiceUnavailableException("Impossible de charger les contenus e-mail");
    }
  }

  async getEmailTemplate(id: string): Promise<PlatformEmailTemplate> {
    try {
      return await this.templates.getById(id);
    } catch (err: unknown) {
      if (err instanceof NotFoundException) throw err;
      if (err instanceof HttpException && err.getStatus() === 404) {
        throw new NotFoundException("Contenu e-mail introuvable");
      }
      this.logger.warn(`Failed to get email template: ${(err as Error).message}`);
      throw new ServiceUnavailableException("Impossible de charger le contenu e-mail");
    }
  }

  async createEmailTemplate(body: CreatePlatformEmailTemplateBody): Promise<PlatformEmailTemplate> {
    try {
      return await this.templates.create(body);
    } catch (err: unknown) {
      this.rethrowUsersClientError(err, "Impossible de créer le contenu e-mail");
    }
  }

  async updateEmailTemplate(
    id: string,
    body: UpdatePlatformEmailTemplateBody,
  ): Promise<PlatformEmailTemplate> {
    try {
      return await this.templates.update(id, body);
    } catch (err: unknown) {
      this.rethrowUsersClientError(err, "Impossible de mettre à jour le contenu e-mail");
    }
  }

  async deleteEmailTemplate(id: string): Promise<{ ok: true }> {
    try {
      return await this.templates.remove(id);
    } catch (err: unknown) {
      this.rethrowUsersClientError(err, "Impossible de supprimer le contenu e-mail");
    }
  }

  async setDefaultEmailTemplate(id: string): Promise<PlatformEmailTemplate> {
    try {
      return await this.templates.setDefault(id);
    } catch (err: unknown) {
      this.rethrowUsersClientError(err, "Impossible de définir le contenu par défaut");
    }
  }

  async previewEmailTemplate(
    body: PlatformEmailTemplatePreviewBody,
  ): Promise<PlatformEmailTemplatePreviewResponse> {
    let subject = body.subject?.trim() ?? "";
    let emailBody = body.body ?? "";
    let footer = body.footer ?? "";
    let ctaLabel = body.ctaLabel?.trim() || "Découvrir Planwise";
    let ctaUrl = body.ctaUrl?.trim() || "/";

    if (body.templateId?.trim()) {
      const template = await this.getEmailTemplate(body.templateId.trim());
      subject = template.subject;
      emailBody = template.body;
      footer = template.footer;
      ctaLabel = template.ctaLabel;
      ctaUrl = template.ctaUrl;
    }
    if (!subject) {
      throw new BadRequestException("Sujet requis pour l’aperçu");
    }

    const landingUrl = APP_PUBLIC_URL.replace(/\/$/, "") || "https://planwise.fr";
    const placeholders = {
      contactName: body.contactName?.trim() || "Jean Dupont",
      companyName: body.companyName?.trim() || "Entreprise exemple",
      landingUrl,
    };
    const interpolatedSubject = interpolateEmailTemplatePlaceholders(subject, placeholders);
    const interpolatedBody = interpolateEmailTemplatePlaceholders(emailBody, placeholders);
    const interpolatedFooter = interpolateEmailTemplatePlaceholders(footer, placeholders);

    try {
      return this.email.previewTransactionalEmail(
        interpolatedSubject,
        interpolatedBody,
        ctaUrl,
        ctaLabel,
        interpolatedFooter,
      );
    } catch (err: unknown) {
      this.logger.warn(`Email preview failed: ${(err as Error).message}`);
      throw new ServiceUnavailableException("Impossible de générer l’aperçu");
    }
  }

  rethrowUsersClientError(err: unknown, fallback: string): never {
    if (err instanceof HttpException && err.getStatus() < 500) throw err;
    const message = err instanceof Error ? err.message : fallback;
    this.logger.warn(`${fallback}: ${message}`);
    throw new ServiceUnavailableException(fallback);
  }
}

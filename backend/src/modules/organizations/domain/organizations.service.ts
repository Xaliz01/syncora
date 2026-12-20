import { BadRequestException, Injectable } from "@nestjs/common";
import {
  activeDocumentFilter,
  clipLegalIdentityField,
  sanitizeInvoiceMentions,
  type CreateOrganizationBody,
  type OrganizationResponse,
  type TrialTestDataStatus,
  type TrialTestDataStatusResponse,
  type UpdateOrganizationBody,
  type UpdateOrganizationTrialTestDataBody,
  platformMetricsExcludedEmailDomainRegex,
} from "@planwise/shared";
import { AbstractOrganizationsService } from "../ports/driving/organizations.service.port";
import { toOrganizationResponse } from "./mappers/organization.mapper";
import { AbstractOrganizationRepository } from "../ports/driven/organization.repository.port";
import type { OrganizationRecord } from "../ports/driven/organization.record";

function requireBillingEmail(raw: string | null | undefined): string {
  const email = raw?.trim() ?? "";
  if (!email || !email.includes("@")) {
    throw new BadRequestException("L’e-mail de facturation de l’organisation est requis");
  }
  return email;
}

@Injectable()
export class OrganizationsService extends AbstractOrganizationsService {
  constructor(private readonly organizations: AbstractOrganizationRepository) {
    super();
  }

  async create(body: CreateOrganizationBody): Promise<OrganizationResponse> {
    const email = requireBillingEmail(body.email);
    const doc = await this.organizations.create({
      name: body.name.trim(),
      siret: body.siret.trim(),
      email,
      addressLine1: body.addressLine1?.trim() || undefined,
      addressLine2: body.addressLine2?.trim() || undefined,
      postalCode: body.postalCode?.trim() || undefined,
      city: body.city?.trim() || undefined,
      country: body.country?.trim() || undefined,
    });
    return toOrganizationResponse(doc);
  }

  async findById(id: string): Promise<OrganizationResponse | null> {
    const doc = await this.organizations.findOne({ _id: id, ...activeDocumentFilter });
    if (!doc) return null;
    return toOrganizationResponse(doc);
  }

  async update(id: string, body: UpdateOrganizationBody): Promise<OrganizationResponse | null> {
    const update: Record<string, unknown> = {};
    if (body.name !== undefined) update.name = body.name;
    if (body.email !== undefined) update.email = requireBillingEmail(body.email);
    if (body.phone !== undefined) update.phone = body.phone || null;
    if (body.addressLine1 !== undefined) update.addressLine1 = body.addressLine1 || null;
    if (body.addressLine2 !== undefined) update.addressLine2 = body.addressLine2 || null;
    if (body.postalCode !== undefined) update.postalCode = body.postalCode || null;
    if (body.city !== undefined) update.city = body.city || null;
    if (body.country !== undefined) update.country = body.country || null;
    if (body.logoDocumentId !== undefined) {
      update.logoDocumentId = body.logoDocumentId?.trim() || null;
    }
    if (body.legalForm !== undefined) {
      update.legalForm = clipLegalIdentityField(body.legalForm) ?? null;
    }
    if (body.shareCapital !== undefined) {
      update.shareCapital = clipLegalIdentityField(body.shareCapital) ?? null;
    }
    if (body.rcsLabel !== undefined) {
      update.rcsLabel = clipLegalIdentityField(body.rcsLabel) ?? null;
    }
    if (body.vatNumber !== undefined) {
      update.vatNumber = clipLegalIdentityField(body.vatNumber) ?? null;
    }
    if (body.invoiceMentions !== undefined) {
      update.invoiceMentions = sanitizeInvoiceMentions(body.invoiceMentions) ?? null;
    }

    const doc = await this.organizations.findOneAndUpdate(
      { _id: id, ...activeDocumentFilter },
      { $set: update },
    );
    if (!doc) return null;
    return toOrganizationResponse(doc);
  }

  async getTrialTestDataStatus(organizationId: string): Promise<TrialTestDataStatusResponse> {
    const doc = await this.organizations.findOne({
      _id: organizationId,
      ...activeDocumentFilter,
    });
    if (!doc) {
      return { status: "none", hasTestData: false, injectedAt: null };
    }
    return this.buildTrialTestDataStatus(doc);
  }

  async updateTrialTestData(
    organizationId: string,
    body: UpdateOrganizationTrialTestDataBody,
  ): Promise<TrialTestDataStatusResponse> {
    const update: Record<string, unknown> = {
      "trialTestData.status": body.status,
    };
    if (body.injectedAt !== undefined) {
      update["trialTestData.injectedAt"] =
        body.injectedAt === null ? null : new Date(body.injectedAt);
    }
    if (body.errorMessage !== undefined) {
      update["trialTestData.errorMessage"] = body.errorMessage;
    }
    const doc = await this.organizations.findOneAndUpdate(
      { _id: organizationId, ...activeDocumentFilter },
      { $set: update },
    );
    if (!doc) {
      return { status: "none", hasTestData: false, injectedAt: null };
    }
    return this.buildTrialTestDataStatus(doc);
  }

  async listOrganizationsWithReadyTrialTestData(): Promise<string[]> {
    const docs = await this.organizations.find({
      ...activeDocumentFilter,
      "trialTestData.status": "ready",
    });
    return docs.map((d) => d.id);
  }

  async listOrganizations(filters?: {
    search?: string;
    includeTestAccounts?: boolean;
    excludeOrganizationIds?: string[];
    limit?: number;
    offset?: number;
  }): Promise<{ organizations: OrganizationResponse[]; total: number }> {
    const limit = Math.min(Math.max(filters?.limit ?? 50, 1), 200);
    const offset = Math.max(filters?.offset ?? 0, 0);
    const query: Record<string, unknown> = { ...activeDocumentFilter };
    if (!filters?.includeTestAccounts) {
      query.email = { $not: platformMetricsExcludedEmailDomainRegex() };
    }
    const excludeIds = [
      ...new Set((filters?.excludeOrganizationIds ?? []).map((id) => id.trim()).filter(Boolean)),
    ];
    if (excludeIds.length > 0) {
      query._id = { $nin: excludeIds };
    }
    const search = filters?.search?.trim();
    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      query.$or = [
        { name: { $regex: escaped, $options: "i" } },
        { siret: { $regex: escaped, $options: "i" } },
        { email: { $regex: escaped, $options: "i" } },
        { city: { $regex: escaped, $options: "i" } },
      ];
    }

    const [total, docs] = await Promise.all([
      this.organizations.count(query),
      this.organizations.find(query, { sort: { createdAt: -1 }, skip: offset, limit: limit }),
    ]);

    return {
      organizations: docs.map((doc) => toOrganizationResponse(doc)),
      total,
    };
  }

  async getPlatformDashboardStats(options?: { extraExcludeOrganizationIds?: string[] }): Promise<{
    organizationCount: number;
    excludedOrganizationIds: string[];
  }> {
    const excludedEmailRe = platformMetricsExcludedEmailDomainRegex();
    const base = { ...activeDocumentFilter };
    const emailExcludedDocs = await this.organizations.find({
      ...base,
      email: excludedEmailRe,
    });
    const excludedOrganizationIds = [
      ...new Set([
        ...emailExcludedDocs.map((d) => d.id),
        ...(options?.extraExcludeOrganizationIds ?? []).map((id) => id.trim()).filter(Boolean),
      ]),
    ];
    const organizationCount = await this.organizations.count({
      ...base,
      email: { $not: excludedEmailRe },
      ...(excludedOrganizationIds.length > 0 ? { _id: { $nin: excludedOrganizationIds } } : {}),
    });
    return {
      organizationCount,
      excludedOrganizationIds,
    };
  }

  private buildTrialTestDataStatus(doc: OrganizationRecord): TrialTestDataStatusResponse {
    const status: TrialTestDataStatus = doc.trialTestData?.status ?? "none";
    const hasTestData = status === "ready" || status === "injecting";
    return {
      status,
      hasTestData,
      injectedAt: doc.trialTestData?.injectedAt?.toISOString() ?? null,
      errorMessage: doc.trialTestData?.errorMessage ?? null,
    };
  }
}

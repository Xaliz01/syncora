import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  activeDocumentFilter,
  clampPagination,
  type CreatePrestationBody,
  type PrestationResponse,
  type PrestationsListResponse,
  type UpdatePrestationBody,
} from "@planwise/shared";
import { AbstractPrestationService } from "../ports/driving/prestation.service.port";
import { toPrestationResponse } from "./mappers/prestation.mapper";
import { AbstractPrestationRepository } from "../ports/driven/prestation.repository.port";
import {
  normalizeArticleReference,
  normalizeTvaRate,
  ensureNonNegativeNumber,
  isDuplicateKeyError,
} from "./utils/validation.utils";

@Injectable()
export class PrestationService extends AbstractPrestationService {
  constructor(private readonly prestations: AbstractPrestationRepository) {
    super();
  }

  async createPrestation(body: CreatePrestationBody): Promise<PrestationResponse> {
    const name = body.name?.trim();
    if (!name) throw new BadRequestException("Prestation name is required");
    const reference = normalizeArticleReference(body.reference);
    if (!reference) throw new BadRequestException("Prestation reference is required");
    const defaultPrice = ensureNonNegativeNumber(body.defaultPrice ?? 0, "defaultPrice");
    const defaultTvaRate = normalizeTvaRate(body.defaultTvaRate);

    try {
      const doc = await this.prestations.create({
        organizationId: body.organizationId,
        name,
        reference,
        description: body.description?.trim() || undefined,
        unit: body.unit?.trim() || "unité",
        defaultPrice,
        defaultTvaRate,
        isActive: body.isActive ?? true,
        isTestData: body.isTestData === true,
      });
      return toPrestationResponse(doc);
    } catch (err: unknown) {
      if (isDuplicateKeyError(err)) {
        throw new ConflictException("A prestation with this reference already exists");
      }
      throw err;
    }
  }

  async listPrestations(
    organizationId: string,
    filters?: {
      search?: string;
      activeOnly?: boolean;
      limit?: number;
      offset?: number;
    },
  ): Promise<PrestationsListResponse> {
    const query: Record<string, unknown> = { organizationId, ...activeDocumentFilter };
    const activeOnly = filters?.activeOnly ?? true;
    if (activeOnly) query.isActive = true;
    if (filters?.search) {
      const raw = filters.search.trim();
      const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const tokens = raw.split(/\s+/).filter(Boolean).map(escapeRegex);
      const fields = ["name", "reference", "description"] as const;
      if (tokens.length <= 1) {
        const escaped = escapeRegex(raw);
        query.$or = fields.map((field) => ({ [field]: { $regex: escaped, $options: "i" } }));
      } else {
        query.$and = tokens.map((token) => ({
          $or: fields.map((field) => ({ [field]: { $regex: token, $options: "i" } })),
        }));
      }
    }
    const { limit, offset } = clampPagination({
      limit: filters?.limit,
      offset: filters?.offset,
    });
    const [total, docs] = await Promise.all([
      this.prestations.count(query),
      this.prestations.find(query, { sort: { name: 1 }, skip: offset, limit: limit }),
    ]);
    return { prestations: docs.map((doc) => toPrestationResponse(doc)), total };
  }

  async getPrestation(id: string, organizationId: string): Promise<PrestationResponse> {
    const doc = await this.prestations.findOne({
      _id: id,
      organizationId,
      ...activeDocumentFilter,
    });
    if (!doc) throw new NotFoundException("Prestation not found");
    return toPrestationResponse(doc);
  }

  async updatePrestation(id: string, body: UpdatePrestationBody): Promise<PrestationResponse> {
    const doc = await this.prestations.findOne({
      _id: id,
      organizationId: body.organizationId,
      ...activeDocumentFilter,
    });
    if (!doc) throw new NotFoundException("Prestation not found");

    if (body.name !== undefined) {
      const name = body.name.trim();
      if (!name) throw new BadRequestException("Prestation name cannot be empty");
      doc.name = name;
    }
    if (body.reference !== undefined) {
      const reference = normalizeArticleReference(body.reference);
      if (!reference) throw new BadRequestException("Prestation reference cannot be empty");
      doc.reference = reference;
    }
    if (body.description !== undefined) {
      doc.description = body.description?.trim() || undefined;
    }
    if (body.unit !== undefined) {
      const unit = body.unit.trim();
      if (!unit) throw new BadRequestException("Unit cannot be empty");
      doc.unit = unit;
    }
    if (body.defaultPrice !== undefined) {
      doc.defaultPrice = ensureNonNegativeNumber(body.defaultPrice, "defaultPrice");
    }
    if (body.defaultTvaRate !== undefined) {
      doc.defaultTvaRate = normalizeTvaRate(body.defaultTvaRate) as number;
    }
    if (body.isActive !== undefined) {
      doc.isActive = body.isActive;
    }

    try {
      await this.prestations.save(doc);
      return toPrestationResponse(doc);
    } catch (err: unknown) {
      if (isDuplicateKeyError(err)) {
        throw new ConflictException("A prestation with this reference already exists");
      }
      throw err;
    }
  }

  async deletePrestation(id: string, organizationId: string): Promise<{ deleted: true }> {
    const doc = await this.prestations.findOneAndUpdate(
      { _id: id, organizationId, ...activeDocumentFilter },
      { $set: { isActive: false, deletedAt: new Date() } },
    );
    if (!doc) throw new NotFoundException("Prestation not found");
    return { deleted: true };
  }

  async purgeTestData(organizationId: string): Promise<void> {
    await this.prestations.deleteMany({ organizationId, isTestData: true });
  }
}

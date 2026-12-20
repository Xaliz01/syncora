import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import {
  activeDocumentFilter,
  type CaseTemplateResponse,
  type CreateCaseTemplateBody,
  type UpdateCaseTemplateBody,
} from "@planwise/shared";
import { AbstractCaseTemplatesService } from "../ports/driving/case-templates.service.port";
import { toTemplateResponse } from "./mappers/case-template.mapper";
import { isDuplicateKeyError } from "./utils";
import { AbstractCaseTemplateRepository } from "../ports/driven/case-template.repository.port";

@Injectable()
export class CaseTemplatesService extends AbstractCaseTemplatesService {
  constructor(private readonly templates: AbstractCaseTemplateRepository) {
    super();
  }

  async createTemplate(body: CreateCaseTemplateBody): Promise<CaseTemplateResponse> {
    try {
      const doc = await this.templates.create({
        organizationId: body.organizationId,
        name: body.name,
        description: body.description,
        steps: (body.steps ?? []).map((s, i) => ({
          name: s.name,
          description: s.description,
          order: s.order ?? i,
          todos: (s.todos ?? []).map((t) => ({
            label: t.label,
            description: t.description,
            dashboardRule: t.dashboardRule,
          })),
        })),
        isTestData: body.isTestData === true,
      });
      return toTemplateResponse(doc);
    } catch (err: unknown) {
      if (isDuplicateKeyError(err)) {
        throw new ConflictException("A template with this name already exists");
      }
      throw err;
    }
  }

  async listTemplates(organizationId: string): Promise<CaseTemplateResponse[]> {
    const docs = await this.templates.find(
      { organizationId, ...activeDocumentFilter },
      { sort: { createdAt: 1 } },
    );
    return docs.map((d) => toTemplateResponse(d));
  }

  async getTemplate(id: string, organizationId: string): Promise<CaseTemplateResponse> {
    const doc = await this.templates.findOne({ _id: id, organizationId, ...activeDocumentFilter });
    if (!doc) throw new NotFoundException("Template not found");
    return toTemplateResponse(doc);
  }

  async updateTemplate(id: string, body: UpdateCaseTemplateBody): Promise<CaseTemplateResponse> {
    const update: Record<string, unknown> = {};
    if (body.name !== undefined) update.name = body.name;
    if (body.description !== undefined) update.description = body.description;
    if (body.steps !== undefined) {
      update.steps = body.steps.map((s, i) => ({
        name: s.name,
        description: s.description,
        order: s.order ?? i,
        todos: (s.todos ?? []).map((t) => ({
          label: t.label,
          description: t.description,
          dashboardRule: t.dashboardRule,
        })),
      }));
    }
    try {
      const doc = await this.templates.findOneAndUpdate(
        { _id: id, organizationId: body.organizationId, ...activeDocumentFilter },
        { $set: update },
      );
      if (!doc) throw new NotFoundException("Template not found");
      return toTemplateResponse(doc);
    } catch (err: unknown) {
      if (isDuplicateKeyError(err)) {
        throw new ConflictException("A template with this name already exists");
      }
      throw err;
    }
  }

  async deleteTemplate(id: string, organizationId: string): Promise<{ deleted: true }> {
    const result = await this.templates.updateOne(
      { _id: id, organizationId, ...activeDocumentFilter },
      { $set: { deletedAt: new Date() } },
    );
    if (!result.matchedCount) throw new NotFoundException("Template not found");
    return { deleted: true };
  }
}

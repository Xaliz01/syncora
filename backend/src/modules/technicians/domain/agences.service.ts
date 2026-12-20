import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import {
  activeDocumentFilter,
  type CreateAgenceBody,
  type UpdateAgenceBody,
  type AgenceResponse,
} from "@planwise/shared";
import { AbstractAgencesService } from "../ports/driving/agences.service.port";
import { toAgenceResponse } from "./mappers/agence.mapper";
import { AbstractAgenceRepository } from "../ports/driven/agence.repository.port";

@Injectable()
export class AgencesService extends AbstractAgencesService {
  constructor(private readonly agences: AbstractAgenceRepository) {
    super();
  }

  async createAgence(body: CreateAgenceBody): Promise<AgenceResponse> {
    try {
      const doc = await this.agences.create({
        organizationId: body.organizationId,
        name: body.name,
        address: body.address,
        city: body.city,
        postalCode: body.postalCode,
        phone: body.phone,
        isTestData: body.isTestData === true,
      });
      return toAgenceResponse(doc);
    } catch (err: unknown) {
      if ((err as { code?: number })?.code === 11000) {
        throw new ConflictException("Une agence avec ce nom existe déjà");
      }
      throw err;
    }
  }

  async updateAgence(
    organizationId: string,
    agenceId: string,
    body: UpdateAgenceBody,
  ): Promise<AgenceResponse> {
    const doc = await this.agences.findOne({
      _id: agenceId,
      organizationId,
      ...activeDocumentFilter,
    });
    if (!doc) {
      throw new NotFoundException("Agence introuvable");
    }
    if (body.name !== undefined) doc.name = body.name;
    if (body.address !== undefined) doc.address = body.address;
    if (body.city !== undefined) doc.city = body.city;
    if (body.postalCode !== undefined) doc.postalCode = body.postalCode;
    if (body.phone !== undefined) doc.phone = body.phone;
    try {
      await this.agences.save(doc);
    } catch (err: unknown) {
      if ((err as { code?: number })?.code === 11000) {
        throw new ConflictException("Une agence avec ce nom existe déjà");
      }
      throw err;
    }
    return toAgenceResponse(doc);
  }

  async getAgence(organizationId: string, agenceId: string): Promise<AgenceResponse> {
    const doc = await this.agences.findOne({
      _id: agenceId,
      organizationId,
      ...activeDocumentFilter,
    });
    if (!doc) {
      throw new NotFoundException("Agence introuvable");
    }
    return toAgenceResponse(doc);
  }

  async listAgences(organizationId: string): Promise<AgenceResponse[]> {
    const docs = await this.agences.find(
      { organizationId, ...activeDocumentFilter },
      { sort: { name: 1 } },
    );
    return docs.map((doc) => toAgenceResponse(doc));
  }

  async deleteAgence(organizationId: string, agenceId: string): Promise<{ deleted: true }> {
    const result = await this.agences.updateOne(
      { _id: agenceId, organizationId, ...activeDocumentFilter },
      { $set: { deletedAt: new Date() } },
    );
    if (!result.matchedCount) {
      throw new NotFoundException("Agence introuvable");
    }
    return { deleted: true };
  }
}

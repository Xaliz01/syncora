import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  activeDocumentFilter,
  type CreateTeamBody,
  type UpdateTeamBody,
  type TeamResponse,
} from "@planwise/shared";
import { AbstractTeamsService } from "../ports/driving/teams.service.port";
import { toTeamResponse } from "./mappers/team.mapper";
import { AbstractTeamRepository } from "../ports/driven/team.repository.port";
import { AbstractAgenceRepository } from "../ports/driven/agence.repository.port";

@Injectable()
export class TeamsService extends AbstractTeamsService {
  constructor(
    private readonly teams: AbstractTeamRepository,
    private readonly agences: AbstractAgenceRepository,
  ) {
    super();
  }

  async createTeam(body: CreateTeamBody): Promise<TeamResponse> {
    try {
      const doc = await this.teams.create({
        organizationId: body.organizationId,
        name: body.name,
        agenceId: body.agenceId,
        technicianIds: body.technicianIds ?? [],
        status: body.status ?? "active",
        calendarColor: body.calendarColor?.trim()
          ? this.validateCalendarColor(body.calendarColor)
          : undefined,
        isTestData: body.isTestData === true,
      });
      return toTeamResponse(doc);
    } catch (err: unknown) {
      if ((err as { code?: number })?.code === 11000) {
        throw new ConflictException("Une équipe avec ce nom existe déjà");
      }
      throw err;
    }
  }

  async updateTeam(
    organizationId: string,
    teamId: string,
    body: UpdateTeamBody,
  ): Promise<TeamResponse> {
    const doc = await this.teams.findOne({ _id: teamId, organizationId, ...activeDocumentFilter });
    if (!doc) {
      throw new NotFoundException("Équipe introuvable");
    }
    if (body.name !== undefined) doc.name = body.name;
    if (body.agenceId !== undefined) doc.agenceId = body.agenceId ?? undefined;
    if (body.technicianIds !== undefined) doc.technicianIds = body.technicianIds;
    if (body.status !== undefined) doc.status = body.status;
    if (body.calendarColor !== undefined) {
      if (body.calendarColor === null || body.calendarColor.trim() === "") {
        doc.calendarColor = undefined;
      } else {
        doc.calendarColor = this.validateCalendarColor(body.calendarColor);
      }
    }
    try {
      await this.teams.save(doc);
    } catch (err: unknown) {
      if ((err as { code?: number })?.code === 11000) {
        throw new ConflictException("Une équipe avec ce nom existe déjà");
      }
      throw err;
    }
    return toTeamResponse(doc);
  }

  async getTeam(organizationId: string, teamId: string): Promise<TeamResponse> {
    const doc = await this.teams.findOne({ _id: teamId, organizationId, ...activeDocumentFilter });
    if (!doc) {
      throw new NotFoundException("Équipe introuvable");
    }
    return toTeamResponse(doc);
  }

  async listTeams(organizationId: string): Promise<TeamResponse[]> {
    const docs = await this.teams.find(
      { organizationId, ...activeDocumentFilter },
      { sort: { name: 1 } },
    );

    const agenceIds = [...new Set(docs.map((d) => d.agenceId).filter(Boolean))] as string[];
    const agences = agenceIds.length
      ? await this.agences.find({ _id: { $in: agenceIds }, ...activeDocumentFilter })
      : [];
    const agenceMap = new Map(agences.map((a) => [a.id, a.name]));

    return docs.map((doc) => toTeamResponse(doc, agenceMap.get(doc.agenceId ?? "")));
  }

  async deleteTeam(organizationId: string, teamId: string): Promise<{ deleted: true }> {
    const result = await this.teams.updateOne(
      { _id: teamId, organizationId, ...activeDocumentFilter },
      { $set: { deletedAt: new Date() } },
    );
    if (!result.matchedCount) {
      throw new NotFoundException("Équipe introuvable");
    }
    return { deleted: true };
  }

  async addMember(
    organizationId: string,
    teamId: string,
    technicianId: string,
  ): Promise<TeamResponse> {
    const doc = await this.teams.findOne({ _id: teamId, organizationId, ...activeDocumentFilter });
    if (!doc) {
      throw new NotFoundException("Équipe introuvable");
    }
    if (!doc.technicianIds.includes(technicianId)) {
      doc.technicianIds.push(technicianId);
      await this.teams.save(doc);
    }
    return toTeamResponse(doc);
  }

  async removeMember(
    organizationId: string,
    teamId: string,
    technicianId: string,
  ): Promise<TeamResponse> {
    const doc = await this.teams.findOneAndUpdate(
      { _id: teamId, organizationId, ...activeDocumentFilter },
      { $pull: { technicianIds: technicianId } },
    );
    if (!doc) throw new NotFoundException("Équipe introuvable");
    return toTeamResponse(doc);
  }

  private validateCalendarColor(raw: string): string {
    const t = raw.trim();
    const short = /^#?([0-9a-fA-F]{3})$/.exec(t);
    if (short) {
      const [r, g, b] = short[1].split("").map((c) => c + c);
      return `#${r}${g}${b}`.toUpperCase();
    }
    const full = /^#?([0-9a-fA-F]{6})$/.exec(t);
    if (full) {
      return `#${full[1]}`.toUpperCase();
    }
    throw new BadRequestException(
      "calendarColor doit être une couleur hexadécimale (#RGB ou #RRGGBB)",
    );
  }
}

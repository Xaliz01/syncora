import { Injectable } from "@nestjs/common";
import { AbstractTechnicianRepository } from "../ports/driven/technician.repository.port";
import { AbstractTeamRepository } from "../ports/driven/team.repository.port";
import { AbstractAgenceRepository } from "../ports/driven/agence.repository.port";

@Injectable()
export class TestDataPurgeService {
  constructor(
    private readonly technicians: AbstractTechnicianRepository,
    private readonly teams: AbstractTeamRepository,
    private readonly agences: AbstractAgenceRepository,
  ) {}

  async purge(organizationId: string): Promise<{ purged: true }> {
    await this.teams.deleteMany({ organizationId, isTestData: true });
    await this.technicians.deleteMany({ organizationId, isTestData: true });
    await this.agences.deleteMany({ organizationId, isTestData: true });
    return { purged: true };
  }
}

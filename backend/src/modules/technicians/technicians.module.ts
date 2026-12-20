import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { TechnicianSchema } from "./driven/persistence/technician.schema";
import { TeamSchema } from "./driven/persistence/team.schema";
import { AgenceSchema } from "./driven/persistence/agence.schema";
import { AbstractTechniciansService } from "./ports/driving/technicians.service.port";
import { TechniciansService } from "./domain/technicians.service";
import { AbstractTeamsService } from "./ports/driving/teams.service.port";
import { TeamsService } from "./domain/teams.service";
import { AbstractAgencesService } from "./ports/driving/agences.service.port";
import { AgencesService } from "./domain/agences.service";
import { TestDataPurgeService } from "./domain/test-data-purge.service";

@Module({
  imports: [
    MongooseModule.forFeature(
      [
        { name: "Technician", schema: TechnicianSchema },
        { name: "Team", schema: TeamSchema },
        { name: "Agence", schema: AgenceSchema },
      ],
      "technicians",
    ),
  ],
  providers: [
    { provide: AbstractTechniciansService, useClass: TechniciansService },
    { provide: AbstractTeamsService, useClass: TeamsService },
    { provide: AbstractAgencesService, useClass: AgencesService },
    TestDataPurgeService,
  ],
  exports: [
    AbstractTechniciansService,
    AbstractTeamsService,
    AbstractAgencesService,
    TestDataPurgeService,
  ],
})
export class TechniciansDomainModule {}

import { Module } from "@nestjs/common";
import { HttpModule } from "@nestjs/axios";
import { MongooseModule } from "@nestjs/mongoose";
import { UsersModule } from "../users/users.module";
import { AbstractOrganizationsGatewayService } from "./ports/driving/organizations.gateway.service.port";
import { OrganizationsGatewayService } from "./domain/organizations.gateway.service";
import { OrganizationSchema } from "./driven/persistence/organization.schema";
import { CronRunSchema } from "./driven/persistence/cron-run.schema";
import { PageViewSchema } from "./driven/persistence/page-view.schema";
import { DataImportRunSchema } from "./driven/persistence/data-import-run.schema";
import { AiQuotaCounterSchema } from "./driven/persistence/ai-quota-counter.schema";
import { CopilotSessionSchema } from "./driven/persistence/copilot-session.schema";
import { AbstractOrganizationsService } from "./ports/driving/organizations.service.port";
import { OrganizationsService } from "./domain/organizations.service";
import { AbstractAnalyticsService } from "./ports/driving/analytics.service.port";
import { AnalyticsService } from "./domain/analytics.service";
import { AbstractDataImportRunsService } from "./ports/driving/data-import-runs.service.port";
import { DataImportRunsService } from "./domain/data-import-runs.service";
import { CronRunRecorder } from "./domain/cron-run.recorder";
import { AbstractAiQuotaCounterRepository } from "./ports/driven/ai-quota-counter.repository.port";
import { MongoAiQuotaCounterRepository } from "./driven/persistence/ai-quota-counter.mongo.repository";
import { AbstractCopilotSessionRepository } from "./ports/driven/copilot-session.repository.port";
import { MongoCopilotSessionRepository } from "./driven/persistence/copilot-session.mongo.repository";
import { AbstractCronRunRepository } from "./ports/driven/cron-run.repository.port";
import { MongoCronRunRepository } from "./driven/persistence/cron-run.mongo.repository";
import { AbstractDataImportRunRepository } from "./ports/driven/data-import-run.repository.port";
import { MongoDataImportRunRepository } from "./driven/persistence/data-import-run.mongo.repository";
import { AbstractOrganizationRepository } from "./ports/driven/organization.repository.port";
import { MongoOrganizationRepository } from "./driven/persistence/organization.mongo.repository";
import { AbstractPageViewRepository } from "./ports/driven/page-view.repository.port";
import { MongoPageViewRepository } from "./driven/persistence/page-view.mongo.repository";

@Module({
  imports: [
    HttpModule.register({ timeout: 5000, maxRedirects: 0 }),
    UsersModule,
    MongooseModule.forFeature(
      [
        { name: "Organization", schema: OrganizationSchema },
        { name: "CronRun", schema: CronRunSchema },
        { name: "PageView", schema: PageViewSchema },
        { name: "DataImportRun", schema: DataImportRunSchema },
        { name: "AiQuotaCounter", schema: AiQuotaCounterSchema },
        { name: "CopilotSession", schema: CopilotSessionSchema },
      ],
      "organizations",
    ),
  ],
  providers: [
    { provide: AbstractAiQuotaCounterRepository, useClass: MongoAiQuotaCounterRepository },
    { provide: AbstractCopilotSessionRepository, useClass: MongoCopilotSessionRepository },
    { provide: AbstractCronRunRepository, useClass: MongoCronRunRepository },
    { provide: AbstractDataImportRunRepository, useClass: MongoDataImportRunRepository },
    { provide: AbstractOrganizationRepository, useClass: MongoOrganizationRepository },
    { provide: AbstractPageViewRepository, useClass: MongoPageViewRepository },
    { provide: AbstractOrganizationsService, useClass: OrganizationsService },
    { provide: AbstractAnalyticsService, useClass: AnalyticsService },
    { provide: AbstractDataImportRunsService, useClass: DataImportRunsService },
    { provide: AbstractOrganizationsGatewayService, useClass: OrganizationsGatewayService },
    CronRunRecorder,
  ],
  exports: [
    AbstractOrganizationsService,
    AbstractAnalyticsService,
    AbstractDataImportRunsService,
    AbstractOrganizationsGatewayService,
    CronRunRecorder,
    AbstractAiQuotaCounterRepository,
    AbstractCopilotSessionRepository,
  ],
})
export class OrganizationsModule {}

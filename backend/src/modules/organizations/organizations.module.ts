import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { OrganizationSchema } from "./driven/persistence/organization.schema";
import { CronRunSchema } from "./driven/persistence/cron-run.schema";
import { PageViewSchema } from "./driven/persistence/page-view.schema";
import { DataImportRunSchema } from "./driven/persistence/data-import-run.schema";
import { AbstractOrganizationsService } from "./ports/driving/organizations.service.port";
import { OrganizationsService } from "./domain/organizations.service";
import { AbstractAnalyticsService } from "./ports/driving/analytics.service.port";
import { AnalyticsService } from "./domain/analytics.service";
import { AbstractDataImportRunsService } from "./ports/driving/data-import-runs.service.port";
import { DataImportRunsService } from "./domain/data-import-runs.service";
import { CronRunRecorder } from "./domain/cron-run.recorder";

@Module({
  imports: [
    MongooseModule.forFeature(
      [
        { name: "Organization", schema: OrganizationSchema },
        { name: "CronRun", schema: CronRunSchema },
        { name: "PageView", schema: PageViewSchema },
        { name: "DataImportRun", schema: DataImportRunSchema },
      ],
      "organizations",
    ),
  ],
  providers: [
    { provide: AbstractOrganizationsService, useClass: OrganizationsService },
    { provide: AbstractAnalyticsService, useClass: AnalyticsService },
    { provide: AbstractDataImportRunsService, useClass: DataImportRunsService },
    CronRunRecorder,
  ],
  exports: [
    AbstractOrganizationsService,
    AbstractAnalyticsService,
    AbstractDataImportRunsService,
    CronRunRecorder,
  ],
})
export class OrganizationsDomainModule {}

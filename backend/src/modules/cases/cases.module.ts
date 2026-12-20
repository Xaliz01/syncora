import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { CustomersModule } from "../customers/customers.module";
import { TechniciansModule } from "../technicians/technicians.module";
import { OrganizationsModule } from "../organizations/organizations.module";
import { DocumentsModule } from "../documents/documents.module";
import { AbstractCasesGatewayService } from "./ports/driving/cases.gateway.service.port";
import { CasesGatewayService } from "./domain/cases.gateway.service";
import { AbstractMaintenanceContractsGatewayService } from "./ports/driving/maintenance-contracts.gateway.service.port";
import { MaintenanceContractsGatewayService } from "./domain/maintenance-contracts.gateway.service";
import { NotificationsModule } from "../notifications/notifications.module";
import { UsersModule } from "../users/users.module";
import { PermissionsModule } from "../permissions/permissions.module";
import { SubscriptionsModule } from "../subscriptions/subscriptions.module";

import { AbstractCasesService } from "./ports/driving/cases.service.port";
import { AbstractInterventionsService } from "./ports/driving/interventions.service.port";
import { AbstractQuotesService } from "./ports/driving/quotes.service.port";
import { AbstractCommentsService } from "./ports/driving/comments.service.port";
import { AbstractCaseHistoryService } from "./ports/driving/case-history.service.port";
import { AbstractDashboardService } from "./ports/driving/dashboard.service.port";
import { AbstractCaseTemplatesService } from "./ports/driving/case-templates.service.port";
import { AbstractInterventionTypesService } from "./ports/driving/intervention-types.service.port";
import { AbstractCasesDataImportService } from "./ports/driving/cases-data-import.service.port";

import { CasesService } from "./domain/cases.service";
import { InterventionsService } from "./domain/interventions.service";
import { QuotesService } from "./domain/quotes.service";
import { CommentsService } from "./domain/comments.service";
import { CaseHistoryService } from "./domain/case-history.service";
import { DashboardService } from "./domain/dashboard.service";
import { CaseTemplatesService } from "./domain/case-templates.service";
import { InterventionTypesService } from "./domain/intervention-types.service";
import { CasesDataImportService } from "./domain/cases-data-import.service";
import { MaintenanceContractsService } from "./domain/maintenance-contracts.service";
import { MaintenanceContractVisitsScheduler } from "./driving/cron/maintenance-contract-visits.scheduler";
import { whenWorkerCrons } from "../../process-role";
import { CronRunRecorder } from "./domain/cron-run.recorder";

import { CaseTemplateSchema } from "./driven/persistence/case-template.schema";
import { CaseSchema } from "./driven/persistence/case.schema";
import { CaseHistorySchema } from "./driven/persistence/case-history.schema";
import { InterventionSchema } from "./driven/persistence/intervention.schema";
import { InterventionTypeSchema } from "./driven/persistence/intervention-type.schema";
import { QuoteSchema } from "./driven/persistence/quote.schema";
import { CommentSchema } from "./driven/persistence/comment.schema";
import { MaintenanceContractSchema } from "./driven/persistence/maintenance-contract.schema";
import { CronRunSchema } from "./driven/persistence/cron-run.schema";
import { AbstractCaseHistoryRepository } from "./ports/driven/case-history.repository.port";
import { MongoCaseHistoryRepository } from "./driven/persistence/case-history.mongo.repository";
import { AbstractCaseTemplateRepository } from "./ports/driven/case-template.repository.port";
import { MongoCaseTemplateRepository } from "./driven/persistence/case-template.mongo.repository";
import { AbstractCaseRepository } from "./ports/driven/case.repository.port";
import { MongoCaseRepository } from "./driven/persistence/case.mongo.repository";
import { AbstractCommentRepository } from "./ports/driven/comment.repository.port";
import { MongoCommentRepository } from "./driven/persistence/comment.mongo.repository";
import { AbstractCronRunRepository } from "./ports/driven/cron-run.repository.port";
import { MongoCronRunRepository } from "./driven/persistence/cron-run.mongo.repository";
import { AbstractInterventionTypeRepository } from "./ports/driven/intervention-type.repository.port";
import { MongoInterventionTypeRepository } from "./driven/persistence/intervention-type.mongo.repository";
import { AbstractInterventionRepository } from "./ports/driven/intervention.repository.port";
import { MongoInterventionRepository } from "./driven/persistence/intervention.mongo.repository";
import { AbstractMaintenanceContractRepository } from "./ports/driven/maintenance-contract.repository.port";
import { MongoMaintenanceContractRepository } from "./driven/persistence/maintenance-contract.mongo.repository";
import { AbstractQuoteRepository } from "./ports/driven/quote.repository.port";
import { MongoQuoteRepository } from "./driven/persistence/quote.mongo.repository";

@Module({
  imports: [
    MongooseModule.forFeature(
      [
        { name: "CaseTemplate", schema: CaseTemplateSchema },
        { name: "Case", schema: CaseSchema },
        { name: "CaseHistory", schema: CaseHistorySchema },
        { name: "Intervention", schema: InterventionSchema },
        { name: "InterventionType", schema: InterventionTypeSchema },
        { name: "Quote", schema: QuoteSchema },
        { name: "Comment", schema: CommentSchema },
        { name: "MaintenanceContract", schema: MaintenanceContractSchema },
        { name: "CronRun", schema: CronRunSchema },
      ],
      "cases",
    ),
    CustomersModule,
    SubscriptionsModule,
    TechniciansModule,
    OrganizationsModule,
    DocumentsModule,
    NotificationsModule,
    UsersModule,
    PermissionsModule,
  ],
  providers: [
    { provide: AbstractCaseHistoryRepository, useClass: MongoCaseHistoryRepository },
    { provide: AbstractCaseTemplateRepository, useClass: MongoCaseTemplateRepository },
    { provide: AbstractCaseRepository, useClass: MongoCaseRepository },
    { provide: AbstractCommentRepository, useClass: MongoCommentRepository },
    { provide: AbstractCronRunRepository, useClass: MongoCronRunRepository },
    { provide: AbstractInterventionTypeRepository, useClass: MongoInterventionTypeRepository },
    { provide: AbstractInterventionRepository, useClass: MongoInterventionRepository },
    {
      provide: AbstractMaintenanceContractRepository,
      useClass: MongoMaintenanceContractRepository,
    },
    { provide: AbstractQuoteRepository, useClass: MongoQuoteRepository },
    { provide: AbstractCasesService, useClass: CasesService },
    { provide: AbstractInterventionsService, useClass: InterventionsService },
    { provide: AbstractQuotesService, useClass: QuotesService },
    { provide: AbstractCommentsService, useClass: CommentsService },
    { provide: AbstractCaseHistoryService, useClass: CaseHistoryService },
    { provide: AbstractDashboardService, useClass: DashboardService },
    { provide: AbstractCaseTemplatesService, useClass: CaseTemplatesService },
    { provide: AbstractInterventionTypesService, useClass: InterventionTypesService },
    { provide: AbstractCasesDataImportService, useClass: CasesDataImportService },
    MaintenanceContractsService,
    { provide: AbstractCasesGatewayService, useClass: CasesGatewayService },
    {
      provide: AbstractMaintenanceContractsGatewayService,
      useClass: MaintenanceContractsGatewayService,
    },
    ...whenWorkerCrons([MaintenanceContractVisitsScheduler]),
    CronRunRecorder,
  ],
  exports: [
    AbstractCasesService,
    AbstractInterventionsService,
    AbstractQuotesService,
    AbstractCommentsService,
    AbstractCaseHistoryService,
    AbstractDashboardService,
    AbstractCaseTemplatesService,
    AbstractInterventionTypesService,
    AbstractCasesDataImportService,
    AbstractCasesGatewayService,
    AbstractMaintenanceContractsGatewayService,
    MaintenanceContractsService,
    CronRunRecorder,
  ],
})
export class CasesModule {}

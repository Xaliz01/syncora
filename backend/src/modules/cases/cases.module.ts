import { Module } from "@nestjs/common";
import { HttpModule } from "@nestjs/axios";
import { MongooseModule } from "@nestjs/mongoose";
import { CasesController } from "./driving/http/cases.controller";
import { MaintenanceContractsController } from "./driving/http/maintenance-contracts.controller";
import { AbstractCasesGatewayService } from "./ports/driving/cases.gateway.service.port";
import { CasesGatewayService } from "./domain/cases.gateway.service";
import { AbstractMaintenanceContractsGatewayService } from "./ports/driving/maintenance-contracts.gateway.service.port";
import { MaintenanceContractsGatewayService } from "./domain/maintenance-contracts.gateway.service";
import { RequirePermissionGuard } from "../../shared/driving/http/require-permission.guard";
import { CustomersModule } from "../customers/customers-http.module";
import { OrderGiversModule } from "../customers/order-givers-http.module";
import { SubscriptionsModule } from "../subscriptions/subscriptions-http.module";
import { TechniciansDomainModule } from "../technicians/technicians.module";
import { OrganizationsDomainModule } from "../organizations/organizations.module";
import { DocumentsDomainModule } from "../documents/documents.module";
import { NotificationsDomainModule } from "../notifications/notifications.module";
import { UsersModule } from "../users/users.module";
import { PermissionsModule } from "../permissions/permissions.module";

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
import { httpControllers, whenWorkerCrons } from "../../process-role";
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

@Module({
  imports: [
    HttpModule.register({ timeout: 5000, maxRedirects: 0 }),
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
    OrderGiversModule,
    SubscriptionsModule,
    TechniciansDomainModule,
    OrganizationsDomainModule,
    DocumentsDomainModule,
    NotificationsDomainModule,
    UsersModule,
    PermissionsModule,
  ],
  controllers: httpControllers([CasesController, MaintenanceContractsController]),
  providers: [
    { provide: AbstractCasesGatewayService, useClass: CasesGatewayService },
    {
      provide: AbstractMaintenanceContractsGatewayService,
      useClass: MaintenanceContractsGatewayService,
    },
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
    ...whenWorkerCrons([MaintenanceContractVisitsScheduler]),
    CronRunRecorder,
    RequirePermissionGuard,
  ],
  exports: [
    AbstractCasesGatewayService,
    AbstractMaintenanceContractsGatewayService,
    AbstractCasesService,
    AbstractInterventionsService,
    AbstractQuotesService,
    AbstractCommentsService,
    AbstractCaseHistoryService,
    AbstractDashboardService,
    AbstractCaseTemplatesService,
    AbstractInterventionTypesService,
    AbstractCasesDataImportService,
    MaintenanceContractsService,
    CronRunRecorder,
  ],
})
export class CasesModule {}

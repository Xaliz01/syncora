import { Module } from "@nestjs/common";
import { TrialTestDataController } from "./driving/http/trial-test-data.controller";
import { AbstractTrialTestDataService } from "./ports/driving/trial-test-data.service.port";
import { TrialTestDataService } from "./domain/trial-test-data.service";
import { TrialTestDataCleanupScheduler } from "../organizations/driving/cron/trial-test-data-cleanup.scheduler";
import { httpControllers, whenWorkerCrons } from "../../process-role";
import { AdminRoleGuard } from "../../shared/driving/http/admin-role.guard";
import { SubscriptionsModule } from "../subscriptions/subscriptions-http.module";
import { SubscriptionsDomainModule } from "../subscriptions/subscriptions.module";
import { OrganizationsDomainModule } from "../organizations/organizations.module";
import { CasesModule } from "../cases/cases.module";
import { StockDomainModule } from "../stock/stock.module";
import { FleetDomainModule } from "../fleet/fleet.module";
import { TechniciansDomainModule } from "../technicians/technicians.module";
import { CustomersDomainModule } from "../customers/customers.module";
import { PermissionsModule } from "../permissions/permissions.module";
import { IntegrationsDomainModule } from "../integrations/integrations.module";

@Module({
  imports: [
    SubscriptionsModule,
    SubscriptionsDomainModule,
    OrganizationsDomainModule,
    CasesModule,
    StockDomainModule,
    FleetDomainModule,
    TechniciansDomainModule,
    CustomersDomainModule,
    PermissionsModule,
    IntegrationsDomainModule,
  ],
  controllers: httpControllers([TrialTestDataController]),
  providers: [
    TrialTestDataService,
    { provide: AbstractTrialTestDataService, useExisting: TrialTestDataService },
    ...whenWorkerCrons([TrialTestDataCleanupScheduler]),
    AdminRoleGuard,
  ],
  exports: [AbstractTrialTestDataService],
})
export class TrialTestDataModule {}

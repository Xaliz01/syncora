import { Module } from "@nestjs/common";
import { AbstractTrialTestDataService } from "./ports/driving/trial-test-data.service.port";
import { TrialTestDataService } from "./domain/trial-test-data.service";
import { TrialTestDataCleanupScheduler } from "../organizations/driving/cron/trial-test-data-cleanup.scheduler";
import { whenWorkerCrons } from "../../process-role";
import { SubscriptionsModule } from "../subscriptions/subscriptions.module";
import { OrganizationsModule } from "../organizations/organizations.module";
import { CasesModule } from "../cases/cases.module";
import { StockModule } from "../stock/stock.module";
import { FleetModule } from "../fleet/fleet.module";
import { TechniciansModule } from "../technicians/technicians.module";
import { CustomersModule } from "../customers/customers.module";
import { PermissionsModule } from "../permissions/permissions.module";
import { IntegrationsModule } from "../integrations/integrations.module";

@Module({
  imports: [
    SubscriptionsModule,
    OrganizationsModule,
    CasesModule,
    StockModule,
    FleetModule,
    TechniciansModule,
    CustomersModule,
    PermissionsModule,
    IntegrationsModule,
  ],
  providers: [
    TrialTestDataService,
    { provide: AbstractTrialTestDataService, useExisting: TrialTestDataService },
    ...whenWorkerCrons([TrialTestDataCleanupScheduler]),
  ],
  exports: [AbstractTrialTestDataService, TrialTestDataService],
})
export class TrialTestDataModule {}

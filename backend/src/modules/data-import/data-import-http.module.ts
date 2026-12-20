import { httpControllers } from "../../process-role";
import { Module } from "@nestjs/common";
import { DataImportController } from "./driving/http/data-import.controller";
import { AbstractDataImportService } from "./ports/driving/data-import.service.port";
import { DataImportService } from "./domain/data-import.service";
import { AssistantLlmClient } from "../assistant/driven/llm/llm.client";
import { RequirePermissionGuard } from "../../shared/driving/http/require-permission.guard";
import { SubscriptionsModule } from "../subscriptions/subscriptions-http.module";
import { CustomersDomainModule } from "../customers/customers.module";
import { StockDomainModule } from "../stock/stock.module";
import { CasesModule } from "../cases/cases.module";
import { OrganizationsDomainModule } from "../organizations/organizations.module";
import { UsersModule } from "../users/users.module";
import { TechniciansDomainModule } from "../technicians/technicians.module";

@Module({
  imports: [
    SubscriptionsModule,
    CustomersDomainModule,
    StockDomainModule,
    CasesModule,
    OrganizationsDomainModule,
    UsersModule,
    TechniciansDomainModule,
  ],
  controllers: httpControllers([DataImportController]),
  providers: [
    AssistantLlmClient,
    { provide: AbstractDataImportService, useClass: DataImportService },
    RequirePermissionGuard,
  ],
  exports: [AbstractDataImportService],
})
export class DataImportModule {}

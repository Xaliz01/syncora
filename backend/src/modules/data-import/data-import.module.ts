import { Module } from "@nestjs/common";
import { AbstractDataImportService } from "./ports/driving/data-import.service.port";
import { DataImportService } from "./domain/data-import.service";
import { AssistantLlmClient } from "../assistant/driven/llm/llm.client";
import { SubscriptionsModule } from "../subscriptions/subscriptions.module";
import { CustomersModule } from "../customers/customers.module";
import { StockModule } from "../stock/stock.module";
import { CasesModule } from "../cases/cases.module";
import { OrganizationsModule } from "../organizations/organizations.module";
import { UsersModule } from "../users/users.module";
import { TechniciansModule } from "../technicians/technicians.module";
import { AssistantModule } from "../assistant/assistant.module";

@Module({
  imports: [
    SubscriptionsModule,
    CustomersModule,
    StockModule,
    CasesModule,
    OrganizationsModule,
    UsersModule,
    TechniciansModule,
    AssistantModule,
  ],
  providers: [
    AssistantLlmClient,
    { provide: AbstractDataImportService, useClass: DataImportService },
  ],
  exports: [AbstractDataImportService],
})
export class DataImportModule {}

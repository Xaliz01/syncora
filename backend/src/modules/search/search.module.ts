import { Module } from "@nestjs/common";
import { AbstractSearchService } from "./ports/driving/search.service.port";
import { SearchGatewayService } from "./domain/search.service";
import { CasesModule } from "../cases/cases.module";
import { CustomersModule } from "../customers/customers.module";
import { FleetModule } from "../fleet/fleet.module";
import { TechniciansModule } from "../technicians/technicians.module";
import { StockModule } from "../stock/stock.module";
import { BillingModule } from "../billing/billing.module";
import { UsersModule } from "../users/users.module";
import { PermissionsModule } from "../permissions/permissions.module";

@Module({
  imports: [
    CasesModule,
    CustomersModule,
    FleetModule,
    TechniciansModule,
    StockModule,
    BillingModule,
    UsersModule,
    PermissionsModule,
  ],
  providers: [{ provide: AbstractSearchService, useClass: SearchGatewayService }],
  exports: [AbstractSearchService],
})
export class SearchModule {}

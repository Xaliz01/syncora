import { httpControllers } from "../../process-role";
import { Module } from "@nestjs/common";
import { SearchController } from "./driving/http/search.controller";
import { AbstractSearchService } from "./ports/driving/search.service.port";
import { SearchGatewayService } from "./domain/search.service";
import { CasesModule } from "../cases/cases.module";
import { CustomersDomainModule } from "../customers/customers.module";
import { FleetDomainModule } from "../fleet/fleet.module";
import { TechniciansDomainModule } from "../technicians/technicians.module";
import { StockDomainModule } from "../stock/stock.module";
import { BillingDomainModule } from "../billing/billing.module";
import { UsersModule } from "../users/users.module";
import { PermissionsModule } from "../permissions/permissions.module";

@Module({
  imports: [
    CasesModule,
    CustomersDomainModule,
    FleetDomainModule,
    TechniciansDomainModule,
    StockDomainModule,
    BillingDomainModule,
    UsersModule,
    PermissionsModule,
  ],
  controllers: httpControllers([SearchController]),
  providers: [{ provide: AbstractSearchService, useClass: SearchGatewayService }],
})
export class SearchModule {}

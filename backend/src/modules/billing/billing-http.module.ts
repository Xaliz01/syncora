import { httpControllers } from "../../process-role";
import { Module } from "@nestjs/common";
import { HttpModule } from "@nestjs/axios";
import { BillingController } from "./driving/http/billing.controller";
import { AbstractBillingGatewayService } from "./ports/driving/billing.gateway.service.port";
import { BillingGatewayService } from "./domain/billing.gateway.service";
import { RequirePermissionGuard } from "../../shared/driving/http/require-permission.guard";
import { CasesModule } from "../cases/cases.module";
import { CustomersModule } from "../customers/customers-http.module";
import { OrderGiversModule } from "../customers/order-givers-http.module";
import { OrganizationsModule } from "../organizations/organizations-http.module";
import { SubscriptionsModule } from "../subscriptions/subscriptions-http.module";
import { BillingDomainModule } from "./billing.module";
import { DocumentsDomainModule } from "../documents/documents.module";

@Module({
  imports: [
    HttpModule.register({ timeout: 60000, maxRedirects: 0 }),
    CasesModule,
    CustomersModule,
    OrderGiversModule,
    OrganizationsModule,
    SubscriptionsModule,
    BillingDomainModule,
    DocumentsDomainModule,
  ],
  controllers: httpControllers([BillingController]),
  providers: [
    { provide: AbstractBillingGatewayService, useClass: BillingGatewayService },
    RequirePermissionGuard,
  ],
  exports: [AbstractBillingGatewayService],
})
export class BillingModule {}

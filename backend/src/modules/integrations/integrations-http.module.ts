import { httpControllers } from "../../process-role";
import { Module } from "@nestjs/common";
import { IntegrationsController } from "./driving/http/integrations.controller";
import { AbstractIntegrationsGatewayService } from "./ports/driving/integrations.gateway.service.port";
import { IntegrationsGatewayService } from "./domain/integrations.gateway.service";
import { RequirePermissionGuard } from "../../shared/driving/http/require-permission.guard";
import { CasesModule } from "../cases/cases.module";
import { CustomersModule } from "../customers/customers-http.module";
import { OrderGiversModule } from "../customers/order-givers-http.module";
import { SubscriptionsModule } from "../subscriptions/subscriptions-http.module";
import { IntegrationsDomainModule } from "./integrations.module";

@Module({
  imports: [
    IntegrationsDomainModule,
    CasesModule,
    CustomersModule,
    OrderGiversModule,
    SubscriptionsModule,
  ],
  controllers: httpControllers([IntegrationsController]),
  providers: [
    { provide: AbstractIntegrationsGatewayService, useClass: IntegrationsGatewayService },
    RequirePermissionGuard,
  ],
})
export class IntegrationsModule {}

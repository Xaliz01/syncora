import { httpControllers } from "../../process-role";
import { Module } from "@nestjs/common";
import { IntegrationsController } from "./driving/http/integrations.controller";
import { AbstractIntegrationsGatewayService } from "./ports/driving/integrations.gateway.service.port";
import { IntegrationsGatewayService } from "./domain/integrations.gateway.service";
import { RequirePermissionGuard } from "../../shared/driving/http/require-permission.guard";
import { CasesModule } from "../cases/cases.module";
import { CustomersModule } from "../customers/customers.module";
import { SubscriptionsModule } from "../subscriptions/subscriptions.module";
import { IntegrationsModule } from "./integrations.module";

@Module({
  imports: [IntegrationsModule, CasesModule, CustomersModule, SubscriptionsModule],
  controllers: httpControllers([IntegrationsController]),
  providers: [
    { provide: AbstractIntegrationsGatewayService, useClass: IntegrationsGatewayService },
    RequirePermissionGuard,
  ],
})
export class IntegrationsHttpModule {}

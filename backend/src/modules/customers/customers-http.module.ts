import { httpControllers } from "../../process-role";
import { Module } from "@nestjs/common";
import { CustomersController } from "./driving/http/customers.controller";
import { AbstractCustomersGatewayService } from "./ports/driving/customers.gateway.service.port";
import { CustomersGatewayService } from "./domain/customers.gateway.service";
import { RequirePermissionGuard } from "../../shared/driving/http/require-permission.guard";
import { SubscriptionsModule } from "../subscriptions/subscriptions-http.module";
import { CustomersDomainModule } from "./customers.module";

@Module({
  imports: [SubscriptionsModule, CustomersDomainModule],
  controllers: httpControllers([CustomersController]),
  providers: [
    { provide: AbstractCustomersGatewayService, useClass: CustomersGatewayService },
    RequirePermissionGuard,
  ],
  exports: [AbstractCustomersGatewayService],
})
export class CustomersModule {}

import { httpControllers } from "../../process-role";
import { Module } from "@nestjs/common";
import { OrderGiversController } from "./driving/http/order-givers.controller";
import { AbstractOrderGiversGatewayService } from "./ports/driving/order-givers.gateway.service.port";
import { OrderGiversGatewayService } from "./domain/order-givers.gateway.service";
import { RequirePermissionGuard } from "../../shared/driving/http/require-permission.guard";
import { SubscriptionsModule } from "../subscriptions/subscriptions-http.module";
import { CustomersDomainModule } from "./customers.module";

@Module({
  imports: [SubscriptionsModule, CustomersDomainModule],
  controllers: httpControllers([OrderGiversController]),
  providers: [
    { provide: AbstractOrderGiversGatewayService, useClass: OrderGiversGatewayService },
    RequirePermissionGuard,
  ],
  exports: [AbstractOrderGiversGatewayService],
})
export class OrderGiversModule {}

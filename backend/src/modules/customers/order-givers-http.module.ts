import { httpControllers } from "../../process-role";
import { Module } from "@nestjs/common";
import { OrderGiversController } from "./driving/http/order-givers.controller";
import { RequirePermissionGuard } from "../../shared/driving/http/require-permission.guard";
import { SubscriptionsModule } from "../subscriptions/subscriptions.module";
import { CustomersModule } from "./customers.module";

@Module({
  imports: [SubscriptionsModule, CustomersModule],
  controllers: httpControllers([OrderGiversController]),
  providers: [RequirePermissionGuard],
})
export class OrderGiversHttpModule {}

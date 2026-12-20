import { httpControllers } from "../../process-role";
import { Module } from "@nestjs/common";
import { CustomersController } from "./driving/http/customers.controller";
import { RequirePermissionGuard } from "../../shared/driving/http/require-permission.guard";
import { SubscriptionsModule } from "../subscriptions/subscriptions.module";
import { CustomersModule } from "./customers.module";

@Module({
  imports: [SubscriptionsModule, CustomersModule],
  controllers: httpControllers([CustomersController]),
  providers: [RequirePermissionGuard],
})
export class CustomersHttpModule {}

import { httpControllers } from "../../process-role";
import { Module } from "@nestjs/common";
import { BillingController } from "./driving/http/billing.controller";
import { RequirePermissionGuard } from "../../shared/driving/http/require-permission.guard";
import { SubscriptionsModule } from "../subscriptions/subscriptions.module";
import { BillingModule } from "./billing.module";

@Module({
  imports: [SubscriptionsModule, BillingModule],
  controllers: httpControllers([BillingController]),
  providers: [RequirePermissionGuard],
})
export class BillingHttpModule {}

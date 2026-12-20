import { Module } from "@nestjs/common";
import { SubscriptionsController } from "./driving/http/subscriptions.controller";
import { StripeWebhookController } from "./driving/http/stripe-webhook.controller";
import { httpControllers } from "../../process-role";
import { RequirePermissionGuard } from "../../shared/driving/http/require-permission.guard";
import { SubscriptionsModule } from "./subscriptions.module";

@Module({
  imports: [SubscriptionsModule],
  controllers: httpControllers([SubscriptionsController, StripeWebhookController]),
  providers: [RequirePermissionGuard],
})
export class SubscriptionsHttpModule {}

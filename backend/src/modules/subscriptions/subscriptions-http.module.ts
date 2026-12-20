import { Module } from "@nestjs/common";
import { SubscriptionsController } from "./driving/http/subscriptions.controller";
import { StripeWebhookController } from "./driving/http/stripe-webhook.controller";
import { httpControllers } from "../../process-role";
import { AbstractSubscriptionsGatewayService } from "./ports/driving/subscriptions.gateway.service.port";
import { SubscriptionsGatewayService } from "./domain/subscriptions.gateway.service";
import { RequirePermissionGuard } from "../../shared/driving/http/require-permission.guard";
import { SubscriptionAccessGuard } from "../../shared/driving/http/subscription-access.guard";
import { SubscriptionsDomainModule } from "./subscriptions.module";
import { DocumentsDomainModule } from "../documents/documents.module";
import { OrganizationsDomainModule } from "../organizations/organizations.module";

@Module({
  imports: [SubscriptionsDomainModule, DocumentsDomainModule, OrganizationsDomainModule],
  controllers: httpControllers([SubscriptionsController, StripeWebhookController]),
  providers: [
    { provide: AbstractSubscriptionsGatewayService, useClass: SubscriptionsGatewayService },
    RequirePermissionGuard,
    SubscriptionAccessGuard,
  ],
  exports: [AbstractSubscriptionsGatewayService, SubscriptionAccessGuard],
})
export class SubscriptionsModule {}

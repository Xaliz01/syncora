import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { OrganizationSubscriptionSchema } from "./driven/persistence/organization-subscription.schema";
import { ProcessedStripeEventSchema } from "./driven/persistence/processed-stripe-event.schema";
import { SubscriptionsService } from "./domain/subscriptions.service";
import { AbstractSubscriptionsGatewayService } from "./ports/driving/subscriptions.gateway.service.port";
import { SubscriptionsGatewayService } from "./domain/subscriptions.gateway.service";
import { SubscriptionAccessGuard } from "../../shared/driving/http/subscription-access.guard";
import { OrganizationsModule } from "../organizations/organizations.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { DocumentsModule } from "../documents/documents.module";
import { AbstractOrganizationSubscriptionRepository } from "./ports/driven/organization-subscription.repository.port";
import { MongoOrganizationSubscriptionRepository } from "./driven/persistence/organization-subscription.mongo.repository";
import { AbstractProcessedStripeEventRepository } from "./ports/driven/processed-stripe-event.repository.port";
import { MongoProcessedStripeEventRepository } from "./driven/persistence/processed-stripe-event.mongo.repository";

@Module({
  imports: [
    OrganizationsModule,
    NotificationsModule,
    DocumentsModule,
    MongooseModule.forFeature(
      [
        { name: "OrganizationSubscription", schema: OrganizationSubscriptionSchema },
        { name: "ProcessedStripeEvent", schema: ProcessedStripeEventSchema },
      ],
      "subscriptions",
    ),
  ],
  providers: [
    {
      provide: AbstractOrganizationSubscriptionRepository,
      useClass: MongoOrganizationSubscriptionRepository,
    },
    {
      provide: AbstractProcessedStripeEventRepository,
      useClass: MongoProcessedStripeEventRepository,
    },
    SubscriptionsService,
    { provide: AbstractSubscriptionsGatewayService, useClass: SubscriptionsGatewayService },
    SubscriptionAccessGuard,
  ],
  exports: [SubscriptionsService, AbstractSubscriptionsGatewayService, SubscriptionAccessGuard],
})
export class SubscriptionsModule {}

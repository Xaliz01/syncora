import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { OrganizationSubscriptionSchema } from "./driven/persistence/organization-subscription.schema";
import { ProcessedStripeEventSchema } from "./driven/persistence/processed-stripe-event.schema";
import { SubscriptionsService } from "./domain/subscriptions.service";
import { OrganizationsDomainModule } from "../organizations/organizations.module";
import { NotificationsDomainModule } from "../notifications/notifications.module";

@Module({
  imports: [
    OrganizationsDomainModule,
    NotificationsDomainModule,
    MongooseModule.forFeature(
      [
        { name: "OrganizationSubscription", schema: OrganizationSubscriptionSchema },
        { name: "ProcessedStripeEvent", schema: ProcessedStripeEventSchema },
      ],
      "subscriptions",
    ),
  ],
  providers: [SubscriptionsService],
  exports: [SubscriptionsService],
})
export class SubscriptionsDomainModule {}

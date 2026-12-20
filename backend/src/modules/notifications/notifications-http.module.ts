import { httpControllers, runsNotificationCrons } from "../../process-role";
import { Module } from "@nestjs/common";
import { NotificationsController } from "./driving/http/notifications.controller";
import { NotificationEventListener } from "./driving/events/notification-event.listener";
import { SubscriptionsModule } from "../subscriptions/subscriptions.module";
import { NotificationsModule } from "./notifications.module";
import { UsersModule } from "../users/users.module";
import { NotificationSchedulersModule } from "./notification-schedulers.module";

@Module({
  imports: [
    SubscriptionsModule,
    NotificationsModule,
    UsersModule,
    ...(runsNotificationCrons() ? [NotificationSchedulersModule] : []),
  ],
  controllers: httpControllers([NotificationsController]),
  providers: [NotificationEventListener],
})
export class NotificationsHttpModule {}

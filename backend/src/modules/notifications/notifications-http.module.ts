import { httpControllers } from "../../process-role";
import { Module } from "@nestjs/common";
import { NotificationsController } from "./driving/http/notifications.controller";
import { AbstractNotificationsGatewayService } from "./ports/driving/notifications.gateway.service.port";
import { NotificationsGatewayService } from "./domain/notifications.gateway.service";
import { NotificationEventListener } from "./driving/events/notification-event.listener";
import { SubscriptionsModule } from "../subscriptions/subscriptions-http.module";
import { NotificationsDomainModule } from "./notifications.module";
import { UsersModule } from "../users/users.module";

@Module({
  imports: [SubscriptionsModule, NotificationsDomainModule, UsersModule],
  controllers: httpControllers([NotificationsController]),
  providers: [
    {
      provide: AbstractNotificationsGatewayService,
      useClass: NotificationsGatewayService,
    },
    NotificationEventListener,
  ],
})
export class NotificationsModule {}

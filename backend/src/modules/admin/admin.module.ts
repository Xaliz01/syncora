import { Module } from "@nestjs/common";
import { AbstractAdminService } from "./ports/driving/admin.service.port";
import { AdminService } from "./domain/admin.service";
import { UsersModule } from "../users/users.module";
import { PermissionsModule } from "../permissions/permissions.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { SubscriptionsModule } from "../subscriptions/subscriptions.module";

@Module({
  imports: [UsersModule, PermissionsModule, NotificationsModule, SubscriptionsModule],
  providers: [{ provide: AbstractAdminService, useClass: AdminService }],
  exports: [AbstractAdminService],
})
export class AdminModule {}

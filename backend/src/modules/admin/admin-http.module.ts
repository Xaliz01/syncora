import { httpControllers } from "../../process-role";
import { Module } from "@nestjs/common";
import { AdminController } from "./driving/http/admin.controller";
import { AbstractAdminService } from "./ports/driving/admin.service.port";
import { AdminService } from "./domain/admin.service";
import { RequirePermissionGuard } from "../../shared/driving/http/require-permission.guard";
import { UsersModule } from "../users/users.module";
import { PermissionsModule } from "../permissions/permissions.module";
import { NotificationsDomainModule } from "../notifications/notifications.module";
import { SubscriptionsDomainModule } from "../subscriptions/subscriptions.module";
import { SubscriptionsModule } from "../subscriptions/subscriptions-http.module";

@Module({
  imports: [
    UsersModule,
    PermissionsModule,
    NotificationsDomainModule,
    SubscriptionsDomainModule,
    SubscriptionsModule,
  ],
  controllers: httpControllers([AdminController]),
  providers: [{ provide: AbstractAdminService, useClass: AdminService }, RequirePermissionGuard],
  exports: [AbstractAdminService],
})
export class AdminModule {}

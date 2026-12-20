import { httpControllers } from "../../process-role";
import { Module } from "@nestjs/common";
import { TechniciansController } from "./driving/http/technicians.controller";
import { AbstractTechniciansGatewayService } from "./ports/driving/technicians.gateway.service.port";
import { TechniciansGatewayService } from "./domain/technicians.gateway.service";
import { RequirePermissionGuard } from "../../shared/driving/http/require-permission.guard";
import { SubscriptionsModule } from "../subscriptions/subscriptions.module";
import { AdminModule } from "../admin/admin.module";
import { TechniciansModule } from "./technicians.module";
import { UsersModule } from "../users/users.module";
import { PermissionsModule } from "../permissions/permissions.module";

@Module({
  imports: [SubscriptionsModule, AdminModule, TechniciansModule, UsersModule, PermissionsModule],
  controllers: httpControllers([TechniciansController]),
  providers: [
    { provide: AbstractTechniciansGatewayService, useClass: TechniciansGatewayService },
    RequirePermissionGuard,
  ],
})
export class TechniciansHttpModule {}

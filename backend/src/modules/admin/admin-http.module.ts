import { httpControllers } from "../../process-role";
import { Module } from "@nestjs/common";
import { AdminController } from "./driving/http/admin.controller";
import { RequirePermissionGuard } from "../../shared/driving/http/require-permission.guard";
import { AdminModule } from "./admin.module";
import { SubscriptionsModule } from "../subscriptions/subscriptions.module";

@Module({
  imports: [AdminModule, SubscriptionsModule],
  controllers: httpControllers([AdminController]),
  providers: [RequirePermissionGuard],
})
export class AdminHttpModule {}

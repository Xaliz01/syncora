import { httpControllers } from "../../process-role";
import { Module } from "@nestjs/common";
import { ExportsController } from "./driving/http/exports.controller";
import { RequirePermissionGuard } from "../../shared/driving/http/require-permission.guard";
import { ExportsModule } from "./exports.module";
import { SubscriptionsModule } from "../subscriptions/subscriptions.module";

@Module({
  imports: [ExportsModule, SubscriptionsModule],
  controllers: httpControllers([ExportsController]),
  providers: [RequirePermissionGuard],
})
export class ExportsHttpModule {}

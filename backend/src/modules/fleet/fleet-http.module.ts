import { httpControllers } from "../../process-role";
import { Module } from "@nestjs/common";
import { FleetController } from "./driving/http/fleet.controller";
import { RequirePermissionGuard } from "../../shared/driving/http/require-permission.guard";
import { SubscriptionsModule } from "../subscriptions/subscriptions.module";
import { FleetModule } from "./fleet.module";

@Module({
  imports: [SubscriptionsModule, FleetModule],
  controllers: httpControllers([FleetController]),
  providers: [RequirePermissionGuard],
})
export class FleetHttpModule {}

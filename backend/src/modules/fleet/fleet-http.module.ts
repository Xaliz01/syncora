import { httpControllers } from "../../process-role";
import { Module } from "@nestjs/common";
import { FleetController } from "./driving/http/fleet.controller";
import { AbstractFleetGatewayService } from "./ports/driving/fleet.gateway.service.port";
import { FleetGatewayService } from "./domain/fleet.gateway.service";
import { RequirePermissionGuard } from "../../shared/driving/http/require-permission.guard";
import { SubscriptionsModule } from "../subscriptions/subscriptions-http.module";
import { FleetDomainModule } from "./fleet.module";

@Module({
  imports: [SubscriptionsModule, FleetDomainModule],
  controllers: httpControllers([FleetController]),
  providers: [
    { provide: AbstractFleetGatewayService, useClass: FleetGatewayService },
    RequirePermissionGuard,
  ],
})
export class FleetModule {}

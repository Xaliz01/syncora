import { Module } from "@nestjs/common";
import { CasesController } from "./driving/http/cases.controller";
import { MaintenanceContractsController } from "./driving/http/maintenance-contracts.controller";
import { RequirePermissionGuard } from "../../shared/driving/http/require-permission.guard";
import { CasesModule } from "./cases.module";
import { SubscriptionsModule } from "../subscriptions/subscriptions.module";
import { httpControllers } from "../../process-role";

@Module({
  imports: [CasesModule, SubscriptionsModule],
  controllers: httpControllers([CasesController, MaintenanceContractsController]),
  providers: [RequirePermissionGuard],
})
export class CasesHttpModule {}

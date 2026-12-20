import { httpControllers } from "../../process-role";
import { Module } from "@nestjs/common";
import { DataImportController } from "./driving/http/data-import.controller";
import { RequirePermissionGuard } from "../../shared/driving/http/require-permission.guard";
import { DataImportModule } from "./data-import.module";
import { SubscriptionsModule } from "../subscriptions/subscriptions.module";

@Module({
  imports: [DataImportModule, SubscriptionsModule],
  controllers: httpControllers([DataImportController]),
  providers: [RequirePermissionGuard],
  exports: [DataImportModule],
})
export class DataImportHttpModule {}

import { httpControllers } from "../../process-role";
import { Module } from "@nestjs/common";
import { StockController } from "./driving/http/stock.controller";
import { RequirePermissionGuard } from "../../shared/driving/http/require-permission.guard";
import { SubscriptionsModule } from "../subscriptions/subscriptions.module";
import { StockModule } from "./stock.module";

@Module({
  imports: [SubscriptionsModule, StockModule],
  controllers: httpControllers([StockController]),
  providers: [RequirePermissionGuard],
})
export class StockHttpModule {}

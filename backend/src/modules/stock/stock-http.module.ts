import { httpControllers } from "../../process-role";
import { Module } from "@nestjs/common";
import { StockController } from "./driving/http/stock.controller";
import { AbstractStockGatewayService } from "./ports/driving/stock.gateway.service.port";
import { StockGatewayService } from "./domain/stock.gateway.service";
import { RequirePermissionGuard } from "../../shared/driving/http/require-permission.guard";
import { SubscriptionsModule } from "../subscriptions/subscriptions-http.module";
import { StockDomainModule } from "./stock.module";

@Module({
  imports: [SubscriptionsModule, StockDomainModule],
  controllers: httpControllers([StockController]),
  providers: [
    { provide: AbstractStockGatewayService, useClass: StockGatewayService },
    RequirePermissionGuard,
  ],
})
export class StockModule {}

import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import { AbstractOrderGiversGatewayService } from "../../ports/driving/order-givers.gateway.service.port";
import type {
  CreateOrderGiverForOrgBody,
  UpdateOrderGiverForOrgBody,
} from "../../ports/driving/order-givers.gateway.service.port";
import { JwtAuthGuard } from "../../../../shared/driving/http/jwt-auth.guard";
import {
  RequirePermissionGuard,
  RequirePermissions,
} from "../../../../shared/driving/http/require-permission.guard";
import { SubscriptionAccessGuard } from "../../../../shared/driving/http/subscription-access.guard";
import { CurrentUser } from "../../../../shared/driving/http/current-user.decorator";
import { NotifyEntity } from "../../../../shared/driving/http/notify-entity.decorator";
import { parsePaginationQueryParams } from "@planwise/shared";
import type { AuthUser } from "@planwise/shared";

@Controller("order-givers")
@UseGuards(JwtAuthGuard, SubscriptionAccessGuard, RequirePermissionGuard)
export class OrderGiversController {
  constructor(private readonly orderGiversService: AbstractOrderGiversGatewayService) {}

  @Post()
  @RequirePermissions("order_givers.create")
  @NotifyEntity({ type: "order_giver", labelField: "displayName" })
  async createOrderGiver(@CurrentUser() user: AuthUser, @Body() body: CreateOrderGiverForOrgBody) {
    return this.orderGiversService.createOrderGiver(user, body);
  }

  @Get()
  @RequirePermissions("order_givers.read")
  async listOrderGivers(
    @CurrentUser() user: AuthUser,
    @Query("search") search?: string,
    @Query("limit") limit?: string,
    @Query("offset") offset?: string,
  ) {
    const pagination = parsePaginationQueryParams(limit, offset);
    return this.orderGiversService.listOrderGivers(user, { search, ...pagination });
  }

  @Get(":orderGiverId")
  @RequirePermissions("order_givers.read")
  async getOrderGiver(@CurrentUser() user: AuthUser, @Param("orderGiverId") orderGiverId: string) {
    return this.orderGiversService.getOrderGiver(user, orderGiverId);
  }

  @Patch(":orderGiverId")
  @RequirePermissions("order_givers.update")
  @NotifyEntity({ type: "order_giver", labelField: "displayName" })
  async updateOrderGiver(
    @CurrentUser() user: AuthUser,
    @Param("orderGiverId") orderGiverId: string,
    @Body() body: UpdateOrderGiverForOrgBody,
  ) {
    return this.orderGiversService.updateOrderGiver(user, orderGiverId, body);
  }

  @Delete(":orderGiverId")
  @RequirePermissions("order_givers.delete")
  @NotifyEntity({ type: "order_giver", idParam: "orderGiverId" })
  async deleteOrderGiver(
    @CurrentUser() user: AuthUser,
    @Param("orderGiverId") orderGiverId: string,
  ) {
    return this.orderGiversService.deleteOrderGiver(user, orderGiverId);
  }
}

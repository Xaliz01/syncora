import { Body, Controller, Get, Post, UseGuards } from "@nestjs/common";
import { AbstractSubscriptionsGatewayService } from "../../ports/driving/subscriptions.gateway.service.port";
import { JwtAuthGuard } from "../../../../shared/driving/http/jwt-auth.guard";
import {
  RequirePermissionGuard,
  RequirePermissions,
} from "../../../../shared/driving/http/require-permission.guard";
import { CurrentUser } from "../../../../shared/driving/http/current-user.decorator";
import type {
  AuthUser,
  CreateAddonCheckoutSessionGatewayBody,
  CreateBillingPortalGatewayBody,
  CreateCheckoutSessionGatewayBody,
  UpdateSubscriptionAddonsGatewayBody,
} from "@planwise/shared";

@Controller("subscriptions")
@UseGuards(JwtAuthGuard)
export class SubscriptionsController {
  constructor(private readonly subscriptionsService: AbstractSubscriptionsGatewayService) {}

  @Get("current")
  getCurrent(@CurrentUser() user: AuthUser) {
    return this.subscriptionsService.getCurrentSubscription(user);
  }

  @Post("checkout-session")
  @UseGuards(RequirePermissionGuard)
  @RequirePermissions("subscriptions.manage_billing")
  createCheckoutSession(
    @CurrentUser() user: AuthUser,
    @Body() body: CreateCheckoutSessionGatewayBody,
  ) {
    return this.subscriptionsService.createCheckoutSession(user, body);
  }

  @Post("start-trial")
  @UseGuards(RequirePermissionGuard)
  @RequirePermissions("subscriptions.manage_billing")
  startTrial(@CurrentUser() user: AuthUser) {
    return this.subscriptionsService.startTrial(user);
  }

  @Post("extend-trial")
  @UseGuards(RequirePermissionGuard)
  @RequirePermissions("subscriptions.manage_billing")
  extendTrial(@CurrentUser() user: AuthUser) {
    return this.subscriptionsService.extendTrial(user);
  }

  @Post("addon-checkout-session")
  @UseGuards(RequirePermissionGuard)
  @RequirePermissions("subscriptions.manage_billing")
  createAddonCheckoutSession(
    @CurrentUser() user: AuthUser,
    @Body() body: CreateAddonCheckoutSessionGatewayBody,
  ) {
    return this.subscriptionsService.createAddonCheckoutSession(user, body);
  }

  @Post("billing-portal")
  @UseGuards(RequirePermissionGuard)
  @RequirePermissions("subscriptions.manage_billing")
  createBillingPortal(@CurrentUser() user: AuthUser, @Body() body: CreateBillingPortalGatewayBody) {
    return this.subscriptionsService.createBillingPortalSession(user, body);
  }

  @Post("update-addons")
  @UseGuards(RequirePermissionGuard)
  @RequirePermissions("subscriptions.manage_billing")
  updateSubscriptionAddons(
    @CurrentUser() user: AuthUser,
    @Body() body: UpdateSubscriptionAddonsGatewayBody,
  ) {
    return this.subscriptionsService.updateSubscriptionAddons(user, body);
  }
}

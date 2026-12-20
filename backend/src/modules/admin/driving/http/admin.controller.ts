import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from "@nestjs/common";
import { AbstractAdminService } from "../../ports/driving/admin.service.port";
import type {
  CreatePermissionProfileForOrgBody,
  InviteOrganizationUserBody,
  UpdatePermissionProfileForOrgBody,
  UpdateUserPermissionsBody,
} from "../../ports/driving/admin.service.port";
import { JwtAuthGuard } from "../../../../shared/driving/http/jwt-auth.guard";
import {
  RequireAnyPermissions,
  RequirePermissionGuard,
  RequirePermissions,
} from "../../../../shared/driving/http/require-permission.guard";
import { SubscriptionAccessGuard } from "../../../../shared/driving/http/subscription-access.guard";
import { CurrentUser } from "../../../../shared/driving/http/current-user.decorator";
import { NotifyEntity } from "../../../../shared/driving/http/notify-entity.decorator";
import type { AuthUser } from "@planwise/shared";

@Controller("admin")
@UseGuards(JwtAuthGuard, SubscriptionAccessGuard, RequirePermissionGuard)
export class AdminController {
  constructor(private readonly adminService: AbstractAdminService) {}

  @Get("permissions/catalog")
  @RequirePermissions("profiles.read")
  getPermissionsCatalog() {
    return this.adminService.getPermissionsCatalog();
  }

  @Post("users/invite")
  @RequirePermissions("users.invite")
  @NotifyEntity({ type: "user", action: "created" })
  async inviteUser(@CurrentUser() user: AuthUser, @Body() body: InviteOrganizationUserBody) {
    return this.adminService.inviteUser(user, body);
  }

  @Get("users")
  @RequirePermissions("users.read")
  async listOrganizationUsers(@CurrentUser() user: AuthUser) {
    return this.adminService.listOrganizationUsers(user);
  }

  @Get("users/:userId")
  @RequirePermissions("users.read")
  async getOrganizationUser(@CurrentUser() user: AuthUser, @Param("userId") userId: string) {
    return this.adminService.getOrganizationUser(user, userId);
  }

  @Post("users/:userId/deactivate")
  @RequirePermissions("users.deactivate")
  async deactivateOrganizationUser(@CurrentUser() user: AuthUser, @Param("userId") userId: string) {
    return this.adminService.deactivateOrganizationUser(user, userId);
  }

  @Post("users/:userId/reactivate")
  @RequirePermissions("users.deactivate")
  async reactivateOrganizationUser(@CurrentUser() user: AuthUser, @Param("userId") userId: string) {
    return this.adminService.reactivateOrganizationUser(user, userId);
  }

  @Put("users/:userId/permissions")
  @RequireAnyPermissions("users.manage_permissions", "users.assign_profile")
  async assignUserPermissions(
    @CurrentUser() user: AuthUser,
    @Param("userId") userId: string,
    @Body() body: UpdateUserPermissionsBody,
  ) {
    return this.adminService.assignUserPermissions(user, userId, body);
  }

  @Post("permission-profiles")
  @RequirePermissions("profiles.create")
  @NotifyEntity({ type: "permission_profile", labelField: "name" })
  async createPermissionProfile(
    @CurrentUser() user: AuthUser,
    @Body() body: CreatePermissionProfileForOrgBody,
  ) {
    return this.adminService.createPermissionProfile(user, body);
  }

  @Get("permission-profiles")
  @RequirePermissions("profiles.read")
  async listPermissionProfiles(@CurrentUser() user: AuthUser) {
    return this.adminService.listPermissionProfiles(user);
  }

  @Get("permission-profiles/:profileId")
  @RequirePermissions("profiles.read")
  async getPermissionProfile(@CurrentUser() user: AuthUser, @Param("profileId") profileId: string) {
    return this.adminService.getPermissionProfile(user, profileId);
  }

  @Patch("permission-profiles/:profileId")
  @RequirePermissions("profiles.update")
  @NotifyEntity({ type: "permission_profile", labelField: "name" })
  async updatePermissionProfile(
    @CurrentUser() user: AuthUser,
    @Param("profileId") profileId: string,
    @Body() body: UpdatePermissionProfileForOrgBody,
  ) {
    return this.adminService.updatePermissionProfile(user, profileId, body);
  }

  @Delete("permission-profiles/:profileId")
  @RequirePermissions("profiles.delete")
  @NotifyEntity({ type: "permission_profile", idParam: "profileId" })
  async deletePermissionProfile(
    @CurrentUser() user: AuthUser,
    @Param("profileId") profileId: string,
  ) {
    return this.adminService.deletePermissionProfile(user, profileId);
  }

  @Get("invitations")
  @RequirePermissions("users.invite")
  async listInvitations(
    @CurrentUser() user: AuthUser,
    @Query("status") status?: "pending" | "accepted" | "cancelled",
  ) {
    return this.adminService.listInvitations(user, status);
  }

  @Post("invitations/:invitationId/resend")
  @RequirePermissions("users.invite")
  async resendInvitation(
    @CurrentUser() user: AuthUser,
    @Param("invitationId") invitationId: string,
  ) {
    return this.adminService.resendInvitation(user, invitationId);
  }

  @Patch("invitations/:invitationId")
  @RequirePermissions("users.invite")
  async updatePendingInvitation(
    @CurrentUser() user: AuthUser,
    @Param("invitationId") invitationId: string,
    @Body() body: { email: string },
  ) {
    return this.adminService.updatePendingInvitation(user, invitationId, body);
  }

  @Delete("invitations/:invitationId")
  @RequirePermissions("users.invite")
  async cancelInvitation(
    @CurrentUser() user: AuthUser,
    @Param("invitationId") invitationId: string,
  ) {
    return this.adminService.cancelInvitation(user, invitationId);
  }
}

import { Controller, Delete, Get, Post, UseGuards } from "@nestjs/common";
import { AdminRoleGuard } from "../../../../shared/driving/http/admin-role.guard";
import { JwtAuthGuard } from "../../../../shared/driving/http/jwt-auth.guard";
import { CurrentUser } from "../../../../shared/driving/http/current-user.decorator";
import type { AuthUser } from "@planwise/shared";
import { AbstractTrialTestDataService } from "../../ports/driving/trial-test-data.service.port";

@Controller("trial-test-data")
@UseGuards(JwtAuthGuard, AdminRoleGuard)
export class TrialTestDataController {
  constructor(private readonly trialTestDataService: AbstractTrialTestDataService) {}

  @Get("status")
  getStatus(@CurrentUser() user: AuthUser) {
    return this.trialTestDataService.getStatus(user);
  }

  @Post("inject")
  inject(@CurrentUser() user: AuthUser) {
    return this.trialTestDataService.inject(user);
  }

  @Delete()
  purge(@CurrentUser() user: AuthUser) {
    return this.trialTestDataService.purge(user);
  }
}

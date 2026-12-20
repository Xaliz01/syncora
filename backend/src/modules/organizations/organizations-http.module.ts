import { httpControllers } from "../../process-role";
import { Module } from "@nestjs/common";
import { OrganizationsController } from "./driving/http/organizations.controller";
import { RequirePermissionGuard } from "../../shared/driving/http/require-permission.guard";
import { AuthOrOnboardingGuard } from "../../shared/driving/http/auth-or-onboarding.guard";
import { OrganizationsModule } from "./organizations.module";

@Module({
  imports: [OrganizationsModule],
  controllers: httpControllers([OrganizationsController]),
  providers: [RequirePermissionGuard, AuthOrOnboardingGuard],
})
export class OrganizationsHttpModule {}

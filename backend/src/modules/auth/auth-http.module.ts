import { httpControllers } from "../../process-role";
import { Module } from "@nestjs/common";
import { AuthController } from "./driving/http/auth.controller";
import { RequirePermissionGuard } from "../../shared/driving/http/require-permission.guard";
import { OnboardingAuthGuard } from "../../shared/driving/http/onboarding-auth.guard";
import { CreateOrganizationGuard } from "../../shared/driving/http/create-organization.guard";
import { AuthOrOnboardingGuard } from "../../shared/driving/http/auth-or-onboarding.guard";
import { AuthModule } from "./auth.module";

@Module({
  imports: [AuthModule],
  controllers: httpControllers([AuthController]),
  providers: [
    RequirePermissionGuard,
    OnboardingAuthGuard,
    CreateOrganizationGuard,
    AuthOrOnboardingGuard,
  ],
})
export class AuthHttpModule {}

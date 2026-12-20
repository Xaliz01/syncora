import { httpControllers } from "../../process-role";
import { Module } from "@nestjs/common";
import { HttpModule } from "@nestjs/axios";
import { OrganizationsController } from "./driving/http/organizations.controller";
import { AbstractOrganizationsGatewayService } from "./ports/driving/organizations.gateway.service.port";
import { OrganizationsGatewayService } from "./domain/organizations.gateway.service";
import { RequirePermissionGuard } from "../../shared/driving/http/require-permission.guard";
import { AuthOrOnboardingGuard } from "../../shared/driving/http/auth-or-onboarding.guard";
import { OrganizationsDomainModule } from "./organizations.module";
import { UsersModule } from "../users/users.module";

@Module({
  imports: [
    HttpModule.register({ timeout: 5000, maxRedirects: 0 }),
    OrganizationsDomainModule,
    UsersModule,
  ],
  controllers: httpControllers([OrganizationsController]),
  providers: [
    { provide: AbstractOrganizationsGatewayService, useClass: OrganizationsGatewayService },
    RequirePermissionGuard,
    AuthOrOnboardingGuard,
  ],
  exports: [AbstractOrganizationsGatewayService],
})
export class OrganizationsModule {}

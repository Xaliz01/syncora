import { httpControllers } from "../../process-role";
import { Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { ConfigModule } from "@nestjs/config";
import { resolve } from "node:path";
import { AuthController } from "./driving/http/auth.controller";
import { AbstractAuthService } from "./ports/driving/auth.service.port";
import { AuthService } from "./domain/auth.service";
import { RequirePermissionGuard } from "../../shared/driving/http/require-permission.guard";
import { OnboardingAuthGuard } from "../../shared/driving/http/onboarding-auth.guard";
import { CreateOrganizationGuard } from "../../shared/driving/http/create-organization.guard";
import { AuthOrOnboardingGuard } from "../../shared/driving/http/auth-or-onboarding.guard";
import { SubscriptionsModule } from "../subscriptions/subscriptions-http.module";
import { UsersModule } from "../users/users.module";
import { OrganizationsDomainModule } from "../organizations/organizations.module";
import { PermissionsModule } from "../permissions/permissions.module";
import { TechniciansDomainModule } from "../technicians/technicians.module";
import { NotificationsDomainModule } from "../notifications/notifications.module";

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: resolve(__dirname, "../../../.env"),
    }),
    SubscriptionsModule,
    UsersModule,
    OrganizationsDomainModule,
    PermissionsModule,
    TechniciansDomainModule,
    NotificationsDomainModule,
    JwtModule.register({
      global: true,
      secret: process.env.JWT_SECRET ?? "planwise-dev-secret-change-in-production",
      signOptions: { expiresIn: "7d" },
    }),
  ],
  controllers: httpControllers([AuthController]),
  providers: [
    { provide: AbstractAuthService, useClass: AuthService },
    RequirePermissionGuard,
    OnboardingAuthGuard,
    CreateOrganizationGuard,
    AuthOrOnboardingGuard,
  ],
})
export class AuthModule {}

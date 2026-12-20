import { Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { ConfigModule } from "@nestjs/config";
import { resolve } from "node:path";
import { AbstractAuthService } from "./ports/driving/auth.service.port";
import { AuthService } from "./domain/auth.service";
import { SubscriptionsModule } from "../subscriptions/subscriptions.module";
import { UsersModule } from "../users/users.module";
import { OrganizationsModule } from "../organizations/organizations.module";
import { PermissionsModule } from "../permissions/permissions.module";
import { TechniciansModule } from "../technicians/technicians.module";
import { NotificationsModule } from "../notifications/notifications.module";

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: resolve(__dirname, "../../../.env"),
    }),
    SubscriptionsModule,
    UsersModule,
    OrganizationsModule,
    PermissionsModule,
    TechniciansModule,
    NotificationsModule,
    JwtModule.register({
      global: true,
      secret: process.env.JWT_SECRET ?? "planwise-dev-secret-change-in-production",
      signOptions: { expiresIn: "7d" },
    }),
  ],
  providers: [{ provide: AbstractAuthService, useClass: AuthService }],
  exports: [AbstractAuthService],
})
export class AuthModule {}

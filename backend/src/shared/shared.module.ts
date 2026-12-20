import { Global, Module } from "@nestjs/common";
import { HttpModule } from "@nestjs/axios";
import { OrganizationScopedHttpClient } from "./driving/http/organization-scoped-http.client";
import { JwtAuthGuard } from "./driving/http/jwt-auth.guard";
import { UsersModule } from "../modules/users/users.module";

@Global()
@Module({
  imports: [HttpModule.register({ timeout: 5000, maxRedirects: 0 }), UsersModule],
  providers: [OrganizationScopedHttpClient, JwtAuthGuard],
  // @UseGuards(JwtAuthGuard) instancie le garde dans le module du contrôleur.
  exports: [OrganizationScopedHttpClient, HttpModule, JwtAuthGuard, UsersModule],
})
export class GatewayHttpModule {}

import { httpControllers } from "../../process-role";
import { Module } from "@nestjs/common";
import { PlatformController } from "./driving/http/platform.controller";
import { PlatformJwtAuthGuard } from "../../shared/driving/http/platform-jwt-auth.guard";
import { PlatformModule } from "./platform.module";

@Module({
  imports: [PlatformModule],
  controllers: httpControllers([PlatformController]),
  providers: [PlatformJwtAuthGuard],
})
export class PlatformHttpModule {}

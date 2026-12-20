import { Global, Module } from "@nestjs/common";
import { EventEmitterModule } from "@nestjs/event-emitter";
import { ScheduleModule } from "@nestjs/schedule";
import { HttpModule } from "@nestjs/axios";
import { APP_INTERCEPTOR } from "@nestjs/core";
import { provideHttpAccessLogInterceptor } from "@planwise/shared/nest";
import { DatabaseModule } from "./driven/mongo/database.module";
import { JwtAuthGuard } from "./driving/http/jwt-auth.guard";
import { UsersModule } from "../modules/users/users.module";
import { PermissionsModule } from "../modules/permissions/permissions.module";
import { AppController } from "./driving/http/app.controller";
import { AbstractAppService } from "./ports/driving/app.service.port";
import { AppService } from "./domain/app.service";
import { NotifyInterceptor } from "./driving/http/notify.interceptor";
import { AppVersionInterceptor } from "./driving/http/app-version.interceptor";

@Global()
@Module({
  imports: [
    EventEmitterModule.forRoot(),
    ScheduleModule.forRoot(),
    DatabaseModule,
    HttpModule.register({ timeout: 5000, maxRedirects: 0 }),
    UsersModule,
    PermissionsModule,
  ],
  controllers: [AppController],
  providers: [
    JwtAuthGuard,
    { provide: AbstractAppService, useClass: AppService },
    { provide: APP_INTERCEPTOR, useClass: AppVersionInterceptor },
    { provide: APP_INTERCEPTOR, useClass: NotifyInterceptor },
    provideHttpAccessLogInterceptor(),
  ],
  exports: [
    HttpModule,
    JwtAuthGuard,
    UsersModule,
    PermissionsModule,
    DatabaseModule,
    AbstractAppService,
  ],
})
export class SharedModule {}

import { httpControllers } from "../../process-role";
import { Module } from "@nestjs/common";
import { AccountController } from "./driving/http/account.controller";
import { AbstractAccountService } from "./ports/driving/account.service.port";
import { AccountService } from "./domain/account.service";
import { UsersModule } from "../users/users.module";
import { TechniciansDomainModule } from "../technicians/technicians.module";

@Module({
  imports: [UsersModule, TechniciansDomainModule],
  controllers: httpControllers([AccountController]),
  providers: [{ provide: AbstractAccountService, useClass: AccountService }],
})
export class AccountModule {}

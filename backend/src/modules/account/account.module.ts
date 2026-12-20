import { Module } from "@nestjs/common";
import { AbstractAccountService } from "./ports/driving/account.service.port";
import { AccountService } from "./domain/account.service";
import { UsersModule } from "../users/users.module";
import { TechniciansModule } from "../technicians/technicians.module";

@Module({
  imports: [UsersModule, TechniciansModule],
  providers: [{ provide: AbstractAccountService, useClass: AccountService }],
  exports: [AbstractAccountService],
})
export class AccountModule {}

import { httpControllers } from "../../process-role";
import { Module } from "@nestjs/common";
import { AccountController } from "./driving/http/account.controller";
import { AccountModule } from "./account.module";

@Module({
  imports: [AccountModule],
  controllers: httpControllers([AccountController]),
})
export class AccountHttpModule {}

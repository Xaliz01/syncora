import { Module } from "@nestjs/common";
import { TrialTestDataController } from "./driving/http/trial-test-data.controller";
import { httpControllers } from "../../process-role";
import { AdminRoleGuard } from "../../shared/driving/http/admin-role.guard";
import { TrialTestDataModule } from "./trial-test-data.module";
import { SubscriptionsModule } from "../subscriptions/subscriptions.module";

@Module({
  imports: [TrialTestDataModule, SubscriptionsModule],
  controllers: httpControllers([TrialTestDataController]),
  providers: [AdminRoleGuard],
  exports: [TrialTestDataModule],
})
export class TrialTestDataHttpModule {}

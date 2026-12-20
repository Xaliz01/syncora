import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import type { Model } from "mongoose";
import { MongoCollectionRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import { AbstractCronRunRepository } from "../../ports/driven/cron-run.repository.port";
import type { CronRunRecord } from "../../ports/driven/cron-run.record";
import type { CronRunDocument } from "./cron-run.schema";

@Injectable()
export class MongoCronRunRepository
  extends MongoCollectionRepository<CronRunRecord>
  implements AbstractCronRunRepository
{
  constructor(@InjectModel("CronRun", "organizations") model: Model<CronRunDocument>) {
    super(model);
  }
}

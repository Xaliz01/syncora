import { AbstractMongoRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import type { CronRunRecord } from "./cron-run.record";

export abstract class AbstractCronRunRepository extends AbstractMongoRepository<CronRunRecord> {}

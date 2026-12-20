import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import type { Model } from "mongoose";
import { MongoCollectionRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import { AbstractDataImportRunRepository } from "../../ports/driven/data-import-run.repository.port";
import type { DataImportRunRecord } from "../../ports/driven/data-import-run.record";
import type { DataImportRunDocument } from "./data-import-run.schema";

@Injectable()
export class MongoDataImportRunRepository
  extends MongoCollectionRepository<DataImportRunRecord>
  implements AbstractDataImportRunRepository
{
  constructor(@InjectModel("DataImportRun", "organizations") model: Model<DataImportRunDocument>) {
    super(model);
  }
}

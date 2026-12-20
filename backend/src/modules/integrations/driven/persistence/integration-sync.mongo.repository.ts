import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import type { Model } from "mongoose";
import { MongoCollectionRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import { AbstractIntegrationSyncRepository } from "../../ports/driven/integration-sync.repository.port";
import type { IntegrationSyncRecord } from "../../ports/driven/integration-sync.record";
import type { IntegrationSyncDocument } from "./integration.schema";

@Injectable()
export class MongoIntegrationSyncRepository
  extends MongoCollectionRepository<IntegrationSyncRecord>
  implements AbstractIntegrationSyncRepository
{
  constructor(
    @InjectModel("IntegrationSync", "integrations") model: Model<IntegrationSyncDocument>,
  ) {
    super(model);
  }
}

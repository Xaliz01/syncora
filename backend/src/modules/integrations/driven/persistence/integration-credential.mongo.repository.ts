import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import type { Model } from "mongoose";
import { MongoCollectionRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import { AbstractIntegrationCredentialRepository } from "../../ports/driven/integration-credential.repository.port";
import type { IntegrationCredentialRecord } from "../../ports/driven/integration-credential.record";
import type { IntegrationCredentialDocument } from "./integration.schema";

@Injectable()
export class MongoIntegrationCredentialRepository
  extends MongoCollectionRepository<IntegrationCredentialRecord>
  implements AbstractIntegrationCredentialRepository
{
  constructor(
    @InjectModel("IntegrationCredential", "integrations")
    model: Model<IntegrationCredentialDocument>,
  ) {
    super(model);
  }
}

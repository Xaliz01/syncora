import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import type { Model } from "mongoose";
import { MongoCollectionRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import { AbstractOrganizationRepository } from "../../ports/driven/organization.repository.port";
import type { OrganizationRecord } from "../../ports/driven/organization.record";
import type { OrganizationDocument } from "./organization.schema";

@Injectable()
export class MongoOrganizationRepository
  extends MongoCollectionRepository<OrganizationRecord>
  implements AbstractOrganizationRepository
{
  constructor(@InjectModel("Organization", "organizations") model: Model<OrganizationDocument>) {
    super(model);
  }
}

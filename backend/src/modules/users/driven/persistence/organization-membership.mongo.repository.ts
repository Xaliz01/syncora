import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import type { Model } from "mongoose";
import { MongoCollectionRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import { AbstractOrganizationMembershipRepository } from "../../ports/driven/organization-membership.repository.port";
import type { OrganizationMembershipRecord } from "../../ports/driven/organization-membership.record";
import type { OrganizationMembershipDocument } from "./organization-membership.schema";

@Injectable()
export class MongoOrganizationMembershipRepository
  extends MongoCollectionRepository<OrganizationMembershipRecord>
  implements AbstractOrganizationMembershipRepository
{
  constructor(
    @InjectModel("OrganizationMembership", "users") model: Model<OrganizationMembershipDocument>,
  ) {
    super(model);
  }
}

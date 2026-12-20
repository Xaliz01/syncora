import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import type { Model } from "mongoose";
import { MongoCollectionRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import { AbstractPermissionProfileRepository } from "../../ports/driven/permission-profile.repository.port";
import type { PermissionProfileRecord } from "../../ports/driven/permission-profile.record";
import type { PermissionProfileDocument } from "./permission-profile.schema";

@Injectable()
export class MongoPermissionProfileRepository
  extends MongoCollectionRepository<PermissionProfileRecord>
  implements AbstractPermissionProfileRepository
{
  constructor(
    @InjectModel("PermissionProfile", "permissions") model: Model<PermissionProfileDocument>,
  ) {
    super(model);
  }
}

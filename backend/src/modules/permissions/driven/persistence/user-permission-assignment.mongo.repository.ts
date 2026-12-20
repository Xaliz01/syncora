import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import type { Model } from "mongoose";
import { MongoCollectionRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import { AbstractUserPermissionAssignmentRepository } from "../../ports/driven/user-permission-assignment.repository.port";
import type { UserPermissionAssignmentRecord } from "../../ports/driven/user-permission-assignment.record";
import type { UserPermissionAssignmentDocument } from "./user-permission-assignment.schema";

@Injectable()
export class MongoUserPermissionAssignmentRepository
  extends MongoCollectionRepository<UserPermissionAssignmentRecord>
  implements AbstractUserPermissionAssignmentRepository
{
  constructor(
    @InjectModel("UserPermissionAssignment", "permissions")
    model: Model<UserPermissionAssignmentDocument>,
  ) {
    super(model);
  }
}

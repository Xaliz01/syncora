import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import type { Model } from "mongoose";
import { MongoCollectionRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import { AbstractUserRepository } from "../../ports/driven/user.repository.port";
import type { UserRecord } from "../../ports/driven/user.record";
import type { UserDocument } from "./user.schema";

@Injectable()
export class MongoUserRepository
  extends MongoCollectionRepository<UserRecord>
  implements AbstractUserRepository
{
  constructor(@InjectModel("User", "users") model: Model<UserDocument>) {
    super(model);
  }
}

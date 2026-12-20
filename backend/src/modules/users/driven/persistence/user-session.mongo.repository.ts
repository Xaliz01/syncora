import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import type { Model } from "mongoose";
import { MongoCollectionRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import { AbstractUserSessionRepository } from "../../ports/driven/user-session.repository.port";
import type { UserSessionRecord } from "../../ports/driven/user-session.record";
import type { UserSessionDocument } from "./user-session.schema";

@Injectable()
export class MongoUserSessionRepository
  extends MongoCollectionRepository<UserSessionRecord>
  implements AbstractUserSessionRepository
{
  constructor(@InjectModel("UserSession", "users") model: Model<UserSessionDocument>) {
    super(model);
  }
}

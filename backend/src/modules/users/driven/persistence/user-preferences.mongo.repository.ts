import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import type { Model } from "mongoose";
import { MongoCollectionRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import { AbstractUserPreferencesRepository } from "../../ports/driven/user-preferences.repository.port";
import type { UserPreferencesRecord } from "../../ports/driven/user-preferences.record";
import type { UserPreferencesDocument } from "./user-preferences.schema";

@Injectable()
export class MongoUserPreferencesRepository
  extends MongoCollectionRepository<UserPreferencesRecord>
  implements AbstractUserPreferencesRepository
{
  constructor(@InjectModel("UserPreferences", "users") model: Model<UserPreferencesDocument>) {
    super(model);
  }
}

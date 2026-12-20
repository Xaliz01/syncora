import { AbstractMongoRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import type { UserPreferencesRecord } from "./user-preferences.record";

export abstract class AbstractUserPreferencesRepository extends AbstractMongoRepository<UserPreferencesRecord> {}

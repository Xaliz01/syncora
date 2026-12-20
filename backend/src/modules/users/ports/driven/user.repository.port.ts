import { AbstractMongoRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import type { UserRecord } from "./user.record";

export abstract class AbstractUserRepository extends AbstractMongoRepository<UserRecord> {}

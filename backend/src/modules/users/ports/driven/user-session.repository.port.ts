import { AbstractMongoRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import type { UserSessionRecord } from "./user-session.record";

export abstract class AbstractUserSessionRepository extends AbstractMongoRepository<UserSessionRecord> {}

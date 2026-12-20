import { AbstractMongoRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import type { PermissionProfileRecord } from "./permission-profile.record";

export abstract class AbstractPermissionProfileRepository extends AbstractMongoRepository<PermissionProfileRecord> {}

import { AbstractMongoRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import type { UserPermissionAssignmentRecord } from "./user-permission-assignment.record";

export abstract class AbstractUserPermissionAssignmentRepository extends AbstractMongoRepository<UserPermissionAssignmentRecord> {}

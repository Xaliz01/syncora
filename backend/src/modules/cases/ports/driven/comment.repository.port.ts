import { AbstractMongoRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import type { CommentRecord } from "./comment.record";

export abstract class AbstractCommentRepository extends AbstractMongoRepository<CommentRecord> {}

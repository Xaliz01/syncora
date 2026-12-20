import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import type { Model } from "mongoose";
import { MongoCollectionRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import { AbstractCommentRepository } from "../../ports/driven/comment.repository.port";
import type { CommentRecord } from "../../ports/driven/comment.record";
import type { CommentDocument } from "./comment.schema";

@Injectable()
export class MongoCommentRepository
  extends MongoCollectionRepository<CommentRecord>
  implements AbstractCommentRepository
{
  constructor(@InjectModel("Comment", "cases") model: Model<CommentDocument>) {
    super(model);
  }
}

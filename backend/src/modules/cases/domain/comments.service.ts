import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import {
  activeDocumentFilter,
  MAX_COMMENT_BODY_LENGTH,
  type CommentEntityType,
  type CommentResponse,
  type CreateCommentBody,
  type UpdateCommentBody,
} from "@planwise/shared";
import { AbstractCommentsService } from "../ports/driving/comments.service.port";
import { toCommentResponse } from "./mappers/comment.mapper";
import { AbstractCommentRepository } from "../ports/driven/comment.repository.port";
import { AbstractCaseRepository } from "../ports/driven/case.repository.port";
import { AbstractInterventionRepository } from "../ports/driven/intervention.repository.port";

@Injectable()
export class CommentsService extends AbstractCommentsService {
  constructor(
    private readonly comments: AbstractCommentRepository,
    private readonly cases: AbstractCaseRepository,
    private readonly interventions: AbstractInterventionRepository,
  ) {
    super();
  }

  async createComment(body: CreateCommentBody): Promise<CommentResponse> {
    const trimmed = body.body?.trim() ?? "";
    if (!trimmed) throw new BadRequestException("Comment body is required");
    if (trimmed.length > MAX_COMMENT_BODY_LENGTH) {
      throw new BadRequestException(
        `Comment body must be at most ${MAX_COMMENT_BODY_LENGTH} characters`,
      );
    }
    if (body.entityType !== "case" && body.entityType !== "intervention") {
      throw new BadRequestException("entityType must be case or intervention");
    }

    const caseId = await this.resolveCommentCaseId(
      body.organizationId,
      body.entityType,
      body.entityId,
    );

    const doc = await this.comments.create({
      organizationId: body.organizationId,
      entityType: body.entityType,
      entityId: body.entityId,
      caseId,
      body: trimmed,
      authorId: body.authorId,
      authorName: body.authorName,
    });
    return toCommentResponse(doc);
  }

  async listComments(
    organizationId: string,
    entityType: CommentEntityType,
    entityId: string,
  ): Promise<CommentResponse[]> {
    if (entityType !== "case" && entityType !== "intervention") {
      throw new BadRequestException("entityType must be case or intervention");
    }
    const docs = await this.comments.find(
      {
        organizationId,
        entityType,
        entityId,
        ...activeDocumentFilter,
      },
      { sort: { createdAt: 1 }, limit: 500 },
    );
    return docs.map((d) => toCommentResponse(d));
  }

  async getComment(id: string, organizationId: string): Promise<CommentResponse> {
    const doc = await this.comments.findOne({ _id: id, organizationId, ...activeDocumentFilter });
    if (!doc) throw new NotFoundException("Comment not found");
    return toCommentResponse(doc);
  }

  async updateComment(id: string, body: UpdateCommentBody): Promise<CommentResponse> {
    const trimmed = body.body?.trim() ?? "";
    if (!trimmed) throw new BadRequestException("Comment body is required");
    if (trimmed.length > MAX_COMMENT_BODY_LENGTH) {
      throw new BadRequestException(
        `Comment body must be at most ${MAX_COMMENT_BODY_LENGTH} characters`,
      );
    }
    const doc = await this.comments.findOneAndUpdate(
      { _id: id, organizationId: body.organizationId, ...activeDocumentFilter },
      { $set: { body: trimmed } },
    );
    if (!doc) throw new NotFoundException("Comment not found");
    return toCommentResponse(doc);
  }

  async deleteComment(id: string, organizationId: string): Promise<{ deleted: true }> {
    const result = await this.comments.updateOne(
      { _id: id, organizationId, ...activeDocumentFilter },
      { $set: { deletedAt: new Date() } },
    );
    if (!result.matchedCount) throw new NotFoundException("Comment not found");
    return { deleted: true };
  }

  private async resolveCommentCaseId(
    organizationId: string,
    entityType: CommentEntityType,
    entityId: string,
  ): Promise<string> {
    if (entityType === "case") {
      const caseDoc = await this.cases.findOne({
        _id: entityId,
        organizationId,
        ...activeDocumentFilter,
      });
      if (!caseDoc) throw new NotFoundException("Case not found");
      return caseDoc.id;
    }
    const intervention = await this.interventions.findOne({
      _id: entityId,
      organizationId,
      ...activeDocumentFilter,
    });
    if (!intervention) throw new NotFoundException("Intervention not found");
    return intervention.caseId;
  }
}

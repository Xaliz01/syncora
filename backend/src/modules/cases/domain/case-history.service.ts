import { Injectable } from "@nestjs/common";
import type { CaseHistoryEntryResponse, CreateCaseHistoryBody } from "@planwise/shared";
import { AbstractCaseHistoryService } from "../ports/driving/case-history.service.port";
import { toHistoryResponse } from "./mappers/case-history.mapper";
import { AbstractCaseHistoryRepository } from "../ports/driven/case-history.repository.port";

@Injectable()
export class CaseHistoryService extends AbstractCaseHistoryService {
  constructor(private readonly caseHistorys: AbstractCaseHistoryRepository) {
    super();
  }

  async addCaseHistory(body: CreateCaseHistoryBody): Promise<CaseHistoryEntryResponse> {
    const doc = await this.caseHistorys.create({
      organizationId: body.organizationId,
      caseId: body.caseId,
      actorId: body.actorId,
      actorName: body.actorName,
      action: body.action,
      details: body.details,
      changes: body.changes ?? [],
    });
    return toHistoryResponse(doc);
  }

  async listCaseHistory(
    caseId: string,
    organizationId: string,
  ): Promise<CaseHistoryEntryResponse[]> {
    const docs = await this.caseHistorys.find(
      { caseId, organizationId },
      { sort: { createdAt: -1 }, limit: 200 },
    );
    return docs.map((d) => toHistoryResponse(d));
  }
}

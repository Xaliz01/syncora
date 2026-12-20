import { Test } from "@nestjs/testing";
import type { ExecutionContext, INestApplication } from "@nestjs/common";
import type { JwtPayload, PermissionCode } from "@planwise/shared";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import request from "supertest";
import { SearchController } from "../../../../search/driving/http/search.controller";
import { DocumentsController } from "../../../../documents/driving/http/documents.controller";
import { SearchGatewayService } from "../../../../search/domain/search.service";
import { DocumentsGatewayService } from "../../../../documents/domain/documents.gateway.service";
import { AbstractSearchService } from "../../../../search/ports/driving/search.service.port";
import { AbstractDocumentsGatewayService } from "../../../../documents/ports/driving/documents.gateway.service.port";
import { AbstractCasesService } from "../../../../cases/ports/driving/cases.service.port";
import { AbstractInterventionsService } from "../../../../cases/ports/driving/interventions.service.port";
import { AbstractCustomersService } from "../../../../customers/ports/driving/customers.service.port";
import { AbstractOrderGiversService } from "../../../../customers/ports/driving/order-givers.service.port";
import { AbstractFleetService } from "../../../../fleet/ports/driving/fleet.service.port";
import { AbstractTechniciansService } from "../../../../technicians/ports/driving/technicians.service.port";
import { AbstractTeamsService } from "../../../../technicians/ports/driving/teams.service.port";
import { AbstractAgencesService } from "../../../../technicians/ports/driving/agences.service.port";
import { AbstractArticleStockService } from "../../../../stock/ports/driving/article-stock.service.port";
import { AbstractPrestationService } from "../../../../stock/ports/driving/prestation.service.port";
import { AbstractInvoicesService } from "../../../../billing/ports/driving/invoices.service.port";
import { AbstractUsersService } from "../../../../users/ports/driving/users.service.port";
import { AbstractPermissionsService } from "../../../ports/driving/permissions.service.port";
import { AbstractDocumentsService } from "../../../../documents/ports/driving/documents.service.port";
import { AbstractSubscriptionsGatewayService } from "../../../../subscriptions/ports/driving/subscriptions.gateway.service.port";
import { AbstractStorageProvider } from "../../../../../shared/driven/storage/storage.port";
import { LocalStorageProvider } from "../../../../../shared/driven/storage/local-storage.provider";
import { AbstractOrganizationsService } from "../../../../organizations/ports/driving/organizations.service.port";
import { JwtAuthGuard } from "../../../../../shared/driving/http/jwt-auth.guard";
import { SubscriptionAccessGuard } from "../../../../../shared/driving/http/subscription-access.guard";

describe("Restricted member access", () => {
  let app: INestApplication;
  let currentJwt: JwtPayload;
  let livePermissions: PermissionCode[];
  let storageDir: string;

  const invoices = {
    listInvoices: jest.fn().mockResolvedValue({
      invoices: [
        {
          id: "inv-1",
          organizationId: "org-1",
          caseId: "case-99",
          kind: "full",
          status: "finalized",
          number: "F-2026-00001",
          invoiceDate: "2026-09-01T00:00:00.000Z",
          amountHt: "150.00",
          amountTtc: "180.00",
          lines: [],
          customer: {
            partyId: "cust-inv",
            partyType: "customer",
            displayName: "Toiture Dupont",
          },
          caseTitle: "Réfection toiture",
        },
      ],
      total: 1,
    }),
  };

  const customers = {
    listCustomers: jest.fn().mockResolvedValue({
      customers: [
        {
          id: "cust-1",
          organizationId: "org-1",
          kind: "company",
          displayName: "Dupont Services",
        },
      ],
      total: 1,
    }),
    getCustomer: jest.fn(),
  };

  const caseDocument = {
    id: "507f1f77bcf86cd799439011",
    organizationId: "org-1",
    entityType: "case" as const,
    entityId: "case-1",
    originalName: "rapport.pdf",
    mimeType: "application/pdf",
    size: 12,
    storageKey: "org-1/case/case-1/rapport.pdf",
    uploadedBy: "user-2",
    createdAt: "2026-01-01T00:00:00.000Z",
  };

  const documents = {
    upload: jest.fn().mockResolvedValue(caseDocument),
    listByEntity: jest.fn().mockResolvedValue([caseDocument]),
    getDownloadUrl: jest.fn().mockResolvedValue("https://files.example/rapport.pdf"),
    findActiveById: jest.fn().mockResolvedValue(caseDocument),
    findActiveByStorageKey: jest.fn().mockResolvedValue(caseDocument),
    deleteDocument: jest.fn().mockResolvedValue({ deleted: true }),
  };

  const emptyList = { listCases: jest.fn(), listInterventions: jest.fn() };

  function signIn(permissions: PermissionCode[]) {
    livePermissions = permissions;
    currentJwt = {
      sub: "member-1",
      email: "membre@test.fr",
      organizationId: "org-1",
      role: "member",
      status: "active",
      permissions,
      name: "Membre",
    };
  }

  beforeAll(async () => {
    signIn(["customers.read"]);
    storageDir = fs.mkdtempSync(path.join(os.tmpdir(), "planwise-doc-download-"));
    process.env.DOCUMENT_STORAGE_PATH = storageDir;

    const moduleRef = await Test.createTestingModule({
      controllers: [SearchController, DocumentsController],
      providers: [
        { provide: AbstractSearchService, useClass: SearchGatewayService },
        { provide: AbstractDocumentsGatewayService, useClass: DocumentsGatewayService },
        {
          provide: AbstractCasesService,
          useValue: {
            ...emptyList,
            listCases: jest.fn().mockResolvedValue({ cases: [], total: 0 }),
            getCase: jest.fn().mockResolvedValue({ title: "Chantier" }),
          },
        },
        {
          provide: AbstractInterventionsService,
          useValue: {
            listInterventions: jest.fn().mockResolvedValue({ interventions: [], total: 0 }),
            getIntervention: jest.fn(),
          },
        },
        { provide: AbstractCustomersService, useValue: customers },
        {
          provide: AbstractOrderGiversService,
          useValue: { listOrderGivers: jest.fn().mockResolvedValue({ orderGivers: [], total: 0 }) },
        },
        {
          provide: AbstractFleetService,
          useValue: { listVehicles: jest.fn(), getVehicle: jest.fn() },
        },
        {
          provide: AbstractTechniciansService,
          useValue: { listTechnicians: jest.fn(), getTechnician: jest.fn() },
        },
        {
          provide: AbstractTeamsService,
          useValue: { listTeams: jest.fn(), getTeam: jest.fn() },
        },
        { provide: AbstractAgencesService, useValue: { listAgences: jest.fn() } },
        {
          provide: AbstractArticleStockService,
          useValue: { listArticles: jest.fn().mockResolvedValue({ articles: [], total: 0 }) },
        },
        {
          provide: AbstractPrestationService,
          useValue: { listPrestations: jest.fn().mockResolvedValue({ prestations: [], total: 0 }) },
        },
        { provide: AbstractInvoicesService, useValue: invoices },
        { provide: AbstractUsersService, useValue: { listByOrganization: jest.fn() } },
        {
          provide: AbstractPermissionsService,
          useValue: {
            resolveEffectivePermissions: jest.fn(async () => ({ permissions: livePermissions })),
          },
        },
        { provide: AbstractDocumentsService, useValue: documents },
        { provide: AbstractStorageProvider, useClass: LocalStorageProvider },
        {
          provide: AbstractSubscriptionsGatewayService,
          useValue: {
            getCurrentSubscription: jest.fn().mockResolvedValue({ storageQuotaBytes: 1 }),
          },
        },
        { provide: AbstractOrganizationsService, useValue: { findById: jest.fn() } },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate: (context: ExecutionContext) => {
          context.switchToHttp().getRequest().user = currentJwt;
          return true;
        },
      })
      .overrideGuard(SubscriptionAccessGuard)
      .useValue({ canActivate: () => true })
      .compile();

    app = moduleRef.createNestApplication({ logger: false });
    app.setGlobalPrefix("api");
    await app.init();
    await app
      .get(AbstractStorageProvider)
      .upload(caseDocument.storageKey, Buffer.from("pdf-bytes"), "application/pdf");
  });

  afterAll(async () => {
    await app.close();
    fs.rmSync(storageDir, { recursive: true, force: true });
  });

  beforeEach(() => {
    jest.clearAllMocks();
    signIn(["customers.read"]);
  });

  it("omits invoices from search when the member cannot read them", async () => {
    const response = await request(app.getHttpServer()).get("/api/search").query({ q: "Dupont" });

    expect(response.status).toBe(200);
    expect(response.body.results.map((item: { type: string }) => item.type)).toEqual(["customer"]);
    expect(invoices.listInvoices).not.toHaveBeenCalled();
    expect(customers.listCustomers).toHaveBeenCalledWith("org-1", {
      search: "dupont",
      limit: 50,
      offset: 0,
    });
  });

  it("returns invoices when the member holds billing.invoices.read", async () => {
    signIn(["customers.read", "billing.invoices.read"]);

    const response = await request(app.getHttpServer()).get("/api/search").query({ q: "Dupont" });

    expect(response.status).toBe(200);
    expect(response.body.results).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ type: "invoice", id: "inv-1", title: "F-2026-00001" }),
        expect.objectContaining({ type: "customer", id: "cust-1" }),
      ]),
    );
    expect(invoices.listInvoices).toHaveBeenCalledWith("org-1", {
      search: "dupont",
      limit: 50,
      offset: 0,
    });
  });

  it("returns 403 for a document attached to an entity the member cannot read", async () => {
    const list = await request(app.getHttpServer()).get("/api/documents/case/case-1");
    const download = await request(app.getHttpServer()).get(
      `/api/documents/${caseDocument.id}/download-url`,
    );

    expect(list.status).toBe(403);
    expect(download.status).toBe(403);
    expect(list.body.message).toBe("Permissions insuffisantes");
    expect(documents.listByEntity).not.toHaveBeenCalled();
    expect(documents.getDownloadUrl).not.toHaveBeenCalled();
  });

  it("lists and downloads a document when the member can read the parent", async () => {
    signIn(["cases.read"]);

    const list = await request(app.getHttpServer()).get("/api/documents/case/case-1");
    const download = await request(app.getHttpServer()).get(
      `/api/documents/${caseDocument.id}/download-url`,
    );

    expect(list.status).toBe(200);
    expect(list.body).toEqual([caseDocument]);
    expect(download.status).toBe(200);
    expect(download.body.url).toBe("https://files.example/rapport.pdf");
    expect(documents.listByEntity).toHaveBeenCalledWith("org-1", "case", "case-1");
  });

  it("returns 403 when downloading a file whose parent the member cannot read", async () => {
    const response = await request(app.getHttpServer()).get(
      `/api/documents/download/${encodeURIComponent(caseDocument.storageKey)}`,
    );

    expect(response.status).toBe(403);
    expect(response.body.message).toBe("Permissions insuffisantes");
  });

  it("downloads the file when the member can read the parent", async () => {
    signIn(["cases.read"]);

    const response = await request(app.getHttpServer()).get(
      `/api/documents/download/${encodeURIComponent(caseDocument.storageKey)}`,
    );

    expect(response.status).toBe(200);
    expect(response.headers["content-type"]).toContain("application/pdf");
    expect(response.headers["content-disposition"]).toContain("rapport.pdf");
    const payload = Buffer.isBuffer(response.body) ? response.body.toString("utf8") : response.text;
    expect(payload).toBe("pdf-bytes");
  });

  it("returns 403 on upload and delete without the parent update permission", async () => {
    signIn(["cases.read"]);

    const upload = await request(app.getHttpServer()).post("/api/documents/upload/case/case-1");
    const removal = await request(app.getHttpServer()).delete(`/api/documents/${caseDocument.id}`);

    expect(upload.status).toBe(403);
    expect(removal.status).toBe(403);
    expect(documents.upload).not.toHaveBeenCalled();
    expect(documents.deleteDocument).not.toHaveBeenCalled();
  });

  it("deletes a document when the member can update the parent", async () => {
    signIn(["cases.update"]);

    const removal = await request(app.getHttpServer()).delete(`/api/documents/${caseDocument.id}`);

    expect(removal.status).toBe(200);
    expect(removal.body).toEqual({ deleted: true });
    expect(documents.deleteDocument).toHaveBeenCalledWith("org-1", caseDocument.id);
  });
});

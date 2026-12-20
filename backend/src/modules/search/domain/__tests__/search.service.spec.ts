import { Test, TestingModule } from "@nestjs/testing";
import type { AuthUser, PermissionCode } from "@planwise/shared";
import { SearchGatewayService } from "../search.service";
import { AbstractCasesService } from "../../../cases/ports/driving/cases.service.port";
import { AbstractInterventionsService } from "../../../cases/ports/driving/interventions.service.port";
import { AbstractCustomersService } from "../../../customers/ports/driving/customers.service.port";
import { AbstractOrderGiversService } from "../../../customers/ports/driving/order-givers.service.port";
import { AbstractFleetService } from "../../../fleet/ports/driving/fleet.service.port";
import { AbstractTechniciansService } from "../../../technicians/ports/driving/technicians.service.port";
import { AbstractTeamsService } from "../../../technicians/ports/driving/teams.service.port";
import { AbstractAgencesService } from "../../../technicians/ports/driving/agences.service.port";
import { AbstractArticleStockService } from "../../../stock/ports/driving/article-stock.service.port";
import { AbstractPrestationService } from "../../../stock/ports/driving/prestation.service.port";
import { AbstractInvoicesService } from "../../../billing/ports/driving/invoices.service.port";
import { AbstractUsersService } from "../../../users/ports/driving/users.service.port";
import { AbstractPermissionsService } from "../../../permissions/ports/driving/permissions.service.port";

describe("SearchGatewayService", () => {
  let service: SearchGatewayService;
  let casesService: { listCases: jest.Mock };
  let interventionsService: { listInterventions: jest.Mock };
  let customersService: { listCustomers: jest.Mock };
  let orderGiversService: { listOrderGivers: jest.Mock };
  let articlesService: { listArticles: jest.Mock };
  let prestationsService: { listPrestations: jest.Mock };
  let invoicesService: { listInvoices: jest.Mock };
  let fleetService: { listVehicles: jest.Mock };
  let techniciansService: { listTechnicians: jest.Mock };
  let teamsService: { listTeams: jest.Mock };
  let agencesService: { listAgences: jest.Mock };
  let usersService: { listByOrganization: jest.Mock };
  let permissions: { resolveEffectivePermissions: jest.Mock };

  const user: AuthUser = {
    id: "user-1",
    email: "admin@test.fr",
    organizationId: "org-1",
    role: "admin",
    status: "active",
    permissions: [],
    name: "Admin",
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    casesService = { listCases: jest.fn().mockResolvedValue({ cases: [], total: 0 }) };
    interventionsService = {
      listInterventions: jest.fn().mockResolvedValue({ interventions: [], total: 0 }),
    };
    customersService = { listCustomers: jest.fn() };
    orderGiversService = { listOrderGivers: jest.fn() };
    articlesService = { listArticles: jest.fn() };
    prestationsService = { listPrestations: jest.fn() };
    invoicesService = { listInvoices: jest.fn() };
    fleetService = { listVehicles: jest.fn().mockResolvedValue([]) };
    techniciansService = { listTechnicians: jest.fn().mockResolvedValue([]) };
    teamsService = { listTeams: jest.fn().mockResolvedValue([]) };
    agencesService = { listAgences: jest.fn().mockResolvedValue([]) };
    usersService = { listByOrganization: jest.fn().mockResolvedValue([]) };
    permissions = {
      resolveEffectivePermissions: jest.fn().mockResolvedValue({ permissions: [] }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SearchGatewayService,
        { provide: AbstractCasesService, useValue: casesService },
        { provide: AbstractInterventionsService, useValue: interventionsService },
        { provide: AbstractCustomersService, useValue: customersService },
        { provide: AbstractOrderGiversService, useValue: orderGiversService },
        { provide: AbstractFleetService, useValue: fleetService },
        { provide: AbstractTechniciansService, useValue: techniciansService },
        { provide: AbstractTeamsService, useValue: teamsService },
        { provide: AbstractAgencesService, useValue: agencesService },
        { provide: AbstractArticleStockService, useValue: articlesService },
        { provide: AbstractPrestationService, useValue: prestationsService },
        { provide: AbstractInvoicesService, useValue: invoicesService },
        { provide: AbstractUsersService, useValue: usersService },
        { provide: AbstractPermissionsService, useValue: permissions },
      ],
    }).compile();

    service = module.get(SearchGatewayService);

    customersService.listCustomers.mockResolvedValue({
      customers: [
        {
          id: "cust-1",
          organizationId: "org-1",
          kind: "company",
          displayName: "Acme Plomberie",
          companyName: "Acme Plomberie SARL",
          email: "contact@acme.fr",
          legalIdentifier: "12345678900012",
          address: {
            line1: "12 rue de Vaugirard",
            postalCode: "75015",
            city: "Paris",
            country: "FR",
          },
        },
        {
          id: "cust-2",
          organizationId: "org-1",
          kind: "individual",
          displayName: "Jean Moulin",
          firstName: "Jean",
          lastName: "Moulin",
          email: "jean.moulin@example.fr",
          sites: [
            {
              id: "site-1",
              label: "Chantier Lyon",
              address: {
                line1: "5 place Bellecour",
                postalCode: "69002",
                city: "Lyon",
                country: "FR",
              },
            },
          ],
        },
      ],
      total: 2,
    });
    orderGiversService.listOrderGivers.mockResolvedValue({
      orderGivers: [
        {
          id: "og-1",
          organizationId: "org-1",
          kind: "company",
          displayName: "Syndic Alpha",
          companyName: "Syndic Alpha",
          email: "contact@syndic-alpha.fr",
        },
      ],
      total: 1,
    });
    articlesService.listArticles.mockResolvedValue({
      articles: [
        {
          id: "art-42",
          organizationId: "org-1",
          name: "Cable RJ45",
          reference: "CAB-001",
          description: "Câble réseau",
          unit: "m",
          stockQuantity: 12,
        },
      ],
      total: 1,
    });
    prestationsService.listPrestations.mockResolvedValue({
      prestations: [
        {
          id: "prest-1",
          organizationId: "org-1",
          name: "Main d'œuvre plomberie",
          reference: "MO-PLB",
          description: "Intervention sur site",
          unit: "heure",
          defaultPrice: 55,
          defaultTvaRate: 20,
          isActive: true,
        },
      ],
      total: 1,
    });
    invoicesService.listInvoices.mockResolvedValue({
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
          lines: [
            {
              label: "Main d'œuvre toiture",
              quantity: 1,
              unitPriceHt: "150.00",
              tvaRate: 20,
            },
          ],
          customer: {
            partyId: "cust-inv",
            partyType: "customer",
            displayName: "Toiture Dupont",
            email: "dupont@example.fr",
          },
          caseTitle: "Réfection toiture",
        },
      ],
      total: 1,
    });
  });

  it("should link article search results to the article detail page", async () => {
    const result = await service.search(user, "cable");

    expect(result.results).toEqual([
      expect.objectContaining({
        id: "art-42",
        type: "article",
        url: "/settings/stock/articles/art-42",
      }),
    ]);
  });

  it("should include prestations in global search", async () => {
    const result = await service.search(user, "plomberie");

    expect(result.results).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: "prest-1",
          type: "prestation",
          title: "Main d'œuvre plomberie (MO-PLB)",
          url: "/settings/prestations?q=MO-PLB",
        }),
      ]),
    );
    expect(prestationsService.listPrestations).toHaveBeenCalledWith("org-1", {
      search: "plomberie",
      limit: 50,
      offset: 0,
    });
  });

  it("should return customers matching company name (raison sociale)", async () => {
    const result = await service.search(user, "acme");

    expect(result.results).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: "cust-1",
          type: "customer",
          title: "Acme Plomberie",
          url: "/customers/cust-1",
        }),
      ]),
    );
    expect(customersService.listCustomers).toHaveBeenCalledWith("org-1", {
      search: "acme",
      limit: 50,
      offset: 0,
    });
  });

  it("should match customers when query tokens span first and last name", async () => {
    const result = await service.search(user, "Jean Moulin");

    expect(result.results).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: "cust-2",
          type: "customer",
          title: "Jean Moulin",
          url: "/customers/cust-2",
        }),
      ]),
    );
  });

  it("should match customers by main address", async () => {
    const result = await service.search(user, "Vaugirard");

    expect(result.results).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: "cust-1",
          type: "customer",
          title: "Acme Plomberie",
          subtitle: expect.stringContaining("12 rue de Vaugirard"),
        }),
      ]),
    );
  });

  it("should match customers by site address", async () => {
    const result = await service.search(user, "Bellecour Lyon");

    expect(result.results).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: "cust-2",
          type: "customer",
          title: "Jean Moulin",
        }),
      ]),
    );
  });

  it("should include order givers in global search", async () => {
    const result = await service.search(user, "syndic");

    expect(result.results).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: "og-1",
          type: "order_giver",
          title: "Syndic Alpha",
          url: "/order-givers/og-1",
        }),
      ]),
    );
    expect(orderGiversService.listOrderGivers).toHaveBeenCalledWith("org-1", {
      search: "syndic",
      limit: 50,
      offset: 0,
    });
  });

  it("should pass search and limit to paginated list endpoints", async () => {
    await service.search(user, "cable");

    const page = { search: "cable", limit: 50, offset: 0 };
    expect(casesService.listCases).toHaveBeenCalledWith("org-1", page);
    expect(interventionsService.listInterventions).toHaveBeenCalledWith("org-1", page);
    expect(customersService.listCustomers).toHaveBeenCalledWith("org-1", page);
    expect(articlesService.listArticles).toHaveBeenCalledWith("org-1", page);
    expect(prestationsService.listPrestations).toHaveBeenCalledWith("org-1", page);
    expect(invoicesService.listInvoices).toHaveBeenCalledWith("org-1", page);
  });

  it("should include invoices in global search and link to the case", async () => {
    const result = await service.search(user, "F-2026-00001");

    expect(result.results).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: "inv-1",
          type: "invoice",
          title: "F-2026-00001",
          subtitle: expect.stringContaining("Toiture Dupont"),
          url: "/cases/case-99",
        }),
      ]),
    );
    expect(invoicesService.listInvoices).toHaveBeenCalledWith("org-1", {
      search: "f-2026-00001",
      limit: 50,
      offset: 0,
    });
  });

  it("should match invoices by customer name", async () => {
    const result = await service.search(user, "Dupont");

    expect(result.results).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: "inv-1",
          type: "invoice",
          title: "F-2026-00001",
        }),
      ]),
    );
  });

  it("should return empty results for blank query", async () => {
    const result = await service.search(user, "   ");

    expect(result).toEqual({ query: "   ", results: [], counts: {} });
    expect(casesService.listCases).not.toHaveBeenCalled();
    expect(customersService.listCustomers).not.toHaveBeenCalled();
    expect(permissions.resolveEffectivePermissions).not.toHaveBeenCalled();
  });

  describe("membre restreint", () => {
    function memberWith(token: PermissionCode[], live: PermissionCode[] = token): AuthUser {
      permissions.resolveEffectivePermissions.mockResolvedValue({ permissions: live });
      return {
        id: "member-1",
        email: "membre@test.fr",
        organizationId: "org-1",
        role: "member",
        status: "active",
        permissions: token,
        name: "Membre",
      };
    }

    it("does not query or return invoices without billing.invoices.read", async () => {
      const member = memberWith(["customers.read"]);

      const result = await service.search(member, "Dupont");

      expect(invoicesService.listInvoices).not.toHaveBeenCalled();
      expect(result.results.filter((item) => item.type === "invoice")).toEqual([]);
      expect(customersService.listCustomers).toHaveBeenCalledWith("org-1", {
        search: "dupont",
        limit: 50,
        offset: 0,
      });
    });

    it("returns invoices when the member holds billing.invoices.read", async () => {
      const member = memberWith(["customers.read", "billing.invoices.read"]);

      const result = await service.search(member, "F-2026-00001");

      expect(invoicesService.listInvoices).toHaveBeenCalledWith("org-1", {
        search: "f-2026-00001",
        limit: 50,
        offset: 0,
      });
      expect(result.results).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ id: "inv-1", type: "invoice", title: "F-2026-00001" }),
        ]),
      );
    });

    it("ignores a stale token once the permissions module has revoked the right", async () => {
      const member = memberWith(["billing.invoices.read", "customers.read"], ["customers.read"]);

      await service.search(member, "F-2026-00001");

      expect(invoicesService.listInvoices).not.toHaveBeenCalled();
    });

    it("does not exceed the token even if the permissions module is broader", async () => {
      const member = memberWith(["customers.read"], ["customers.read", "billing.invoices.read"]);

      await service.search(member, "F-2026-00001");

      expect(invoicesService.listInvoices).not.toHaveBeenCalled();
    });

    it("queries only the entity types the member can read", async () => {
      const member = memberWith(["customers.read"]);

      await service.search(member, "acme");

      expect(customersService.listCustomers).toHaveBeenCalled();
      expect(casesService.listCases).not.toHaveBeenCalled();
      expect(interventionsService.listInterventions).not.toHaveBeenCalled();
      expect(orderGiversService.listOrderGivers).not.toHaveBeenCalled();
      expect(fleetService.listVehicles).not.toHaveBeenCalled();
      expect(techniciansService.listTechnicians).not.toHaveBeenCalled();
      expect(teamsService.listTeams).not.toHaveBeenCalled();
      expect(agencesService.listAgences).not.toHaveBeenCalled();
      expect(articlesService.listArticles).not.toHaveBeenCalled();
      expect(prestationsService.listPrestations).not.toHaveBeenCalled();
      expect(invoicesService.listInvoices).not.toHaveBeenCalled();
      expect(usersService.listByOrganization).not.toHaveBeenCalled();
    });

    it("includes users when the member holds users.read", async () => {
      usersService.listByOrganization.mockResolvedValue([
        {
          id: "user-9",
          email: "paul@example.fr",
          name: "Paul Martin",
          role: "member",
          organizationId: "org-1",
        },
      ]);
      const member = memberWith(["users.read"]);

      const result = await service.search(member, "paul");

      expect(usersService.listByOrganization).toHaveBeenCalledWith("org-1");
      expect(result.results).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ id: "user-9", type: "user", url: "/users/user-9" }),
        ]),
      );
    });

    it("searches agences when the member can read teams", async () => {
      agencesService.listAgences.mockResolvedValue([
        { id: "ag-1", name: "Agence Lyon", city: "Lyon", postalCode: "69002" },
      ]);
      const member = memberWith(["teams.read"]);

      const result = await service.search(member, "lyon");

      expect(agencesService.listAgences).toHaveBeenCalledWith("org-1");
      expect(result.results).toEqual(
        expect.arrayContaining([expect.objectContaining({ id: "ag-1", type: "agence" })]),
      );
    });

    it("falls back to the token when the permissions module is unavailable", async () => {
      const member = memberWith(["customers.read"]);
      permissions.resolveEffectivePermissions.mockRejectedValue(new Error("permissions down"));

      const result = await service.search(member, "acme");

      expect(customersService.listCustomers).toHaveBeenCalled();
      expect(invoicesService.listInvoices).not.toHaveBeenCalled();
      expect(result.results.some((item) => item.type === "customer")).toBe(true);
    });
  });
});

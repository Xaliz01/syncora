import { BadRequestException } from "@nestjs/common";
import { HttpService } from "@nestjs/axios";
import { Test } from "@nestjs/testing";
import type {
  AuthUser,
  CaseResponse,
  CustomerResponse,
  LocalInvoiceResponse,
  OrderGiverResponse,
  QuoteResponse,
} from "@planwise/shared";
import { BillingGatewayService } from "../billing.gateway.service";
import { AbstractInvoicesService } from "../../ports/driving/invoices.service.port";
import { AbstractDocumentsService } from "../../../documents/ports/driving/documents.service.port";
import { AbstractStorageProvider } from "../../../../shared/driven/storage/storage.port";
import { AbstractCasesGatewayService } from "../../../cases/ports/driving/cases.gateway.service.port";
import { AbstractCustomersGatewayService } from "../../../customers/ports/driving/customers.gateway.service.port";
import { AbstractOrderGiversGatewayService } from "../../../customers/ports/driving/order-givers.gateway.service.port";
import { AbstractOrganizationsGatewayService } from "../../../organizations/ports/driving/organizations.gateway.service.port";

describe("BillingGatewayService prepareInvoice billing party", () => {
  let service: BillingGatewayService;
  let casesService: {
    getCase: jest.Mock;
    listQuotes: jest.Mock;
    getQuote: jest.Mock;
    updateCase: jest.Mock;
    getIntervention: jest.Mock;
    setInterventionBillingStatus: jest.Mock;
  };
  let customersService: { getCustomer: jest.Mock };
  let orderGiversService: { getOrderGiver: jest.Mock };
  let organizationsService: { getMine: jest.Mock };
  let invoices: {
    listInvoices: jest.Mock;
    createInvoice: jest.Mock;
    renderInvoicePdf: jest.Mock;
    sendInvoice: jest.Mock;
    cancelInvoice: jest.Mock;
  };

  const user: AuthUser = {
    id: "user-1",
    email: "user@example.com",
    organizationId: "org-1",
    role: "admin",
    status: "active",
    permissions: ["billing.invoices.create"],
    name: "Admin",
  };

  const customer: CustomerResponse = {
    id: "cust-1",
    organizationId: "org-1",
    kind: "company",
    displayName: "Client SA",
    email: "client@example.com",
  };

  const orderGiver: OrderGiverResponse = {
    id: "og-1",
    organizationId: "org-1",
    kind: "company",
    displayName: "Donneur SA",
    email: "billing@donneur.fr",
    legalIdentifier: "FR123",
  };

  const quote: QuoteResponse = {
    id: "quote-1",
    organizationId: "org-1",
    caseId: "case-1",
    quoteNumber: "D-001",
    status: "accepted",
    lines: [
      {
        id: "line-1",
        description: "Prestation",
        quantity: 1,
        unitPrice: 100,
        tvaRate: 20,
        totalHt: 100,
        totalTtc: 120,
      },
    ],
    totalHt: 100,
    totalTva: 20,
    totalTtc: 120,
  };

  const baseCase: CaseResponse = {
    id: "case-1",
    organizationId: "org-1",
    customerId: customer.id,
    caseNumber: "2026-0001",
    title: "2026-0001 - Dossier",
    status: "completed",
    billingStatus: "to_invoice",
    priority: "medium",
    assignees: [],
    tags: [],
    steps: [],
    progress: 100,
    interventionCount: 1,
  };

  const createdInvoice: LocalInvoiceResponse = {
    id: "inv-1",
    organizationId: "org-1",
    caseId: "case-1",
    quoteId: quote.id,
    kind: "full",
    status: "draft",
    invoiceDate: "2026-09-01T00:00:00.000Z",
    amountHt: "100.00",
    amountTtc: "120.00",
    lines: [{ label: "Prestation", quantity: 1, unitPriceHt: "100.00", tvaRate: 20 }],
    customer: { partyId: "cust-1", partyType: "customer", displayName: "Client SA" },
  };

  beforeEach(async () => {
    casesService = {
      getCase: jest.fn(),
      listQuotes: jest.fn().mockResolvedValue([quote]),
      getQuote: jest.fn().mockResolvedValue(quote),
      updateCase: jest.fn(),
      getIntervention: jest.fn(),
      setInterventionBillingStatus: jest.fn().mockResolvedValue({}),
    };
    customersService = { getCustomer: jest.fn().mockResolvedValue(customer) };
    orderGiversService = { getOrderGiver: jest.fn().mockResolvedValue(orderGiver) };
    organizationsService = {
      getMine: jest.fn().mockResolvedValue({
        id: "org-1",
        name: "SARL Demo",
        siret: "123",
        legalForm: "SARL",
        invoiceMentions: { paymentTerms: "Paiement à 15 jours" },
      }),
    };
    invoices = {
      listInvoices: jest.fn().mockResolvedValue({ invoices: [], total: 0 }),
      createInvoice: jest.fn().mockImplementation(async (body: { interventionIds?: string[] }) => ({
        ...createdInvoice,
        interventionIds: body.interventionIds,
      })),
      renderInvoicePdf: jest.fn().mockResolvedValue(Buffer.from("%PDF-preview")),
      sendInvoice: jest
        .fn()
        .mockResolvedValue({ ...createdInvoice, status: "finalized", emailSends: [] }),
      cancelInvoice: jest.fn(),
    };

    const module = await Test.createTestingModule({
      providers: [
        BillingGatewayService,
        { provide: AbstractInvoicesService, useValue: invoices },
        { provide: AbstractDocumentsService, useValue: { getDownloadUrl: jest.fn() } },
        { provide: AbstractStorageProvider, useValue: {} },
        {
          provide: HttpService,
          useValue: {
            get: jest.fn(() => {
              throw new Error("no logo");
            }),
          },
        },
        { provide: AbstractCasesGatewayService, useValue: casesService },
        { provide: AbstractCustomersGatewayService, useValue: customersService },
        { provide: AbstractOrderGiversGatewayService, useValue: orderGiversService },
        { provide: AbstractOrganizationsGatewayService, useValue: organizationsService },
      ],
    }).compile();

    service = module.get(BillingGatewayService);
  });

  it("bills the customer when no order giver is set", async () => {
    casesService.getCase.mockResolvedValue(baseCase);
    await service.createInvoice(user, "case-1", { quoteId: quote.id });
    expect(customersService.getCustomer).toHaveBeenCalledWith(user, customer.id);
    expect(orderGiversService.getOrderGiver).not.toHaveBeenCalled();
    const payload = invoices.createInvoice.mock.calls[0]?.[0];
    expect(payload.customer.displayName).toBe("Client SA");
    expect(payload.customer.partyId).toBe("cust-1");
    expect(payload.seller.legalForm).toBe("SARL");
    expect(payload.seller.mentions.paymentTerms).toBe("Paiement à 15 jours");
    expect(payload.seller.mentions.latePenalties).toMatch(/L441-10/);
  });

  it("bills the order giver when set on the case", async () => {
    casesService.getCase.mockResolvedValue({ ...baseCase, orderGiverId: orderGiver.id });
    await service.createInvoice(user, "case-1", { quoteId: quote.id });
    expect(orderGiversService.getOrderGiver).toHaveBeenCalledWith(user, orderGiver.id);
    expect(customersService.getCustomer).not.toHaveBeenCalled();
    const payload = invoices.createInvoice.mock.calls[0]?.[0];
    expect(payload.customer.displayName).toBe("Donneur SA");
    expect(payload.customer.partyType).toBe("order_giver");
  });

  it("creates a full invoice from custom lines without a quote", async () => {
    casesService.getCase.mockResolvedValue(baseCase);
    await service.createInvoice(user, "case-1", {
      lines: [
        { label: "Pièce", quantity: 2, unitPriceHt: 25, tvaRate: 20, unit: "u" },
        { label: "Main d'œuvre", quantity: 1, unitPriceHt: 50, tvaRate: 20 },
      ],
    });
    expect(casesService.getQuote).not.toHaveBeenCalled();
    const payload = invoices.createInvoice.mock.calls[0]?.[0];
    expect(payload.quoteId).toBeUndefined();
    expect(payload.kind).toBe("full");
    expect(payload.amountHt).toBe("100.00");
  });

  it("creates a custom-line invoice when the case billing status is none", async () => {
    casesService.getCase.mockResolvedValue({ ...baseCase, billingStatus: "none" });
    invoices.listInvoices.mockResolvedValue({
      invoices: [{ ...createdInvoice, quoteId: undefined }],
      total: 1,
    });
    invoices.createInvoice.mockResolvedValue({ ...createdInvoice, quoteId: undefined });
    await service.createInvoice(user, "case-1", {
      lines: [{ label: "Pièce", quantity: 1, unitPriceHt: 80, tvaRate: 20 }],
    });
    expect(casesService.getQuote).not.toHaveBeenCalled();
    expect(casesService.updateCase).toHaveBeenCalledWith(
      user,
      "case-1",
      expect.objectContaining({ billingStatus: "invoice_draft" }),
    );
  });

  it("still requires an accepted quote when creating without custom lines", async () => {
    casesService.getCase.mockResolvedValue({ ...baseCase, billingStatus: "none" });
    await expect(service.createInvoice(user, "case-1", { quoteId: quote.id })).rejects.toThrow(
      /À facturer/,
    );
  });

  it("creates a custom-line invoice linked to same-case interventions", async () => {
    casesService.getCase.mockResolvedValue(baseCase);
    casesService.getIntervention
      .mockResolvedValueOnce({
        id: "int-1",
        organizationId: "org-1",
        caseId: "case-1",
        billingStatus: "none",
      })
      .mockResolvedValueOnce({
        id: "int-2",
        organizationId: "org-1",
        caseId: "case-1",
        billingStatus: "to_invoice",
      })
      .mockResolvedValue({
        id: "int-1",
        organizationId: "org-1",
        caseId: "case-1",
        billingStatus: "none",
      });
    await service.createInvoice(user, "case-1", {
      lines: [{ label: "Pièce", quantity: 1, unitPriceHt: 40, tvaRate: 20 }],
      interventionIds: ["int-1", "int-2"],
    });
    const payload = invoices.createInvoice.mock.calls[0]?.[0];
    expect(payload.interventionIds).toEqual(["int-1", "int-2"]);
    expect(casesService.setInterventionBillingStatus).toHaveBeenCalledWith(
      user,
      "int-1",
      "invoice_draft",
    );
    expect(casesService.setInterventionBillingStatus).toHaveBeenCalledWith(
      user,
      "int-2",
      "invoice_draft",
    );
  });

  it("rejects intervention ids that belong to another case", async () => {
    casesService.getCase.mockResolvedValue(baseCase);
    casesService.getIntervention.mockResolvedValue({
      id: "int-x",
      organizationId: "org-1",
      caseId: "other-case",
      billingStatus: "none",
    });
    await expect(
      service.createInvoice(user, "case-1", {
        lines: [{ label: "Pièce", quantity: 1, unitPriceHt: 40, tvaRate: 20 }],
        interventionIds: ["int-x"],
      }),
    ).rejects.toThrow(/dossier facturé/);
    expect(invoices.createInvoice).not.toHaveBeenCalled();
  });

  it("reverts intervention billing status when a draft is cancelled and no other invoice remains", async () => {
    const cancelled = {
      ...createdInvoice,
      status: "cancelled" as const,
      interventionIds: ["int-1"],
    };
    invoices.listInvoices.mockResolvedValue({ invoices: [cancelled], total: 1 });
    invoices.cancelInvoice.mockResolvedValue(cancelled);
    await service.cancelInvoice(user, "inv-1");
    expect(casesService.setInterventionBillingStatus).toHaveBeenCalledWith(
      user,
      "int-1",
      "to_invoice",
    );
  });

  it("rejects create without quote and without lines", async () => {
    casesService.getCase.mockResolvedValue(baseCase);
    casesService.listQuotes.mockResolvedValue([]);
    await expect(service.createInvoice(user, "case-1", {})).rejects.toThrow(/devis accepté/i);
  });

  it("rejects invoice creation from a non-accepted quote", async () => {
    casesService.getCase.mockResolvedValue(baseCase);
    casesService.getQuote.mockResolvedValue({ ...quote, status: "sent" });
    await expect(service.createInvoice(user, "case-1", { quoteId: quote.id })).rejects.toThrow(
      /devis accepté/i,
    );
    expect(invoices.createInvoice).not.toHaveBeenCalled();
  });

  it("rejects invoice creation when the case has no accepted quote", async () => {
    casesService.getCase.mockResolvedValue(baseCase);
    casesService.listQuotes.mockResolvedValue([{ ...quote, status: "draft" }]);
    await expect(service.createInvoice(user, "case-1", {})).rejects.toThrow(/devis accepté/i);
  });

  it("rejects when neither customer nor order giver is set", async () => {
    casesService.getCase.mockResolvedValue({
      ...baseCase,
      customerId: undefined,
      orderGiverId: undefined,
    });
    await expect(service.createInvoice(user, "case-1", { quoteId: quote.id })).rejects.toThrow(
      BadRequestException,
    );
  });

  it("previews a draft PDF without persisting an invoice", async () => {
    casesService.getCase.mockResolvedValue(baseCase);
    const pdf = await service.previewInvoice(user, "case-1", { quoteId: quote.id });
    expect(Buffer.from(pdf).toString()).toContain("%PDF");
    expect(invoices.createInvoice).not.toHaveBeenCalled();
    expect(invoices.renderInvoicePdf).toHaveBeenCalled();
    const rendered = invoices.renderInvoicePdf.mock.calls[0]?.[1];
    expect(rendered.invoice.status).toBe("draft");
    expect(rendered.invoice.seller.name).toBe("SARL Demo");
  });

  it("returns send history on list payloads", async () => {
    invoices.listInvoices.mockResolvedValueOnce({
      invoices: [
        {
          id: "inv-1",
          organizationId: "org-1",
          emailSends: [
            {
              sentAt: "2026-09-10T12:00:00.000Z",
              to: "client@example.com",
              sentByUserId: "user-1",
              status: "sent",
            },
          ],
        },
      ],
      total: 1,
    });
    const listed = await service.listInvoices(user, { limit: 50, offset: 0 });
    expect(listed.invoices[0]?.emailSends).toHaveLength(1);
  });

  it("surfaces a 400 when sending a draft invoice", async () => {
    invoices.sendInvoice.mockRejectedValueOnce(
      new BadRequestException("Validez la facture avant de l’envoyer."),
    );
    await expect(
      service.sendInvoice(user, "inv-1", { to: "client@example.com" }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("forwards send identity and organization on invoice email", async () => {
    await service.sendInvoice(user, "inv-1", {
      to: "client@example.com",
      subject: "Facture F-2026-00001",
      body: "Ci-joint",
    });
    expect(invoices.sendInvoice).toHaveBeenCalledWith(
      "inv-1",
      expect.objectContaining({
        organizationId: "org-1",
        to: "client@example.com",
        subject: "Facture F-2026-00001",
        body: "Ci-joint",
        sentByUserId: "user-1",
        sentByName: "Admin",
      }),
    );
  });
});

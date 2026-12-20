import { Injectable, ConflictException, NotFoundException } from "@nestjs/common";
import {
  activeDocumentFilter,
  type CreateVehicleBody,
  type UpdateVehicleBody,
  type VehicleResponse,
} from "@planwise/shared";
import { toVehicleResponse } from "./mappers/vehicle.mapper";
import { AbstractFleetService } from "../ports/driving/fleet.service.port";
import { AbstractVehicleRepository } from "../ports/driven/vehicle.repository.port";

@Injectable()
export class FleetService extends AbstractFleetService {
  constructor(private readonly vehicles: AbstractVehicleRepository) {
    super();
  }

  async createVehicle(body: CreateVehicleBody): Promise<VehicleResponse> {
    const existing = await this.vehicles.findOne({
      organizationId: body.organizationId,
      registrationNumber: body.registrationNumber,
      ...activeDocumentFilter,
    });
    if (existing) {
      throw new ConflictException("Un véhicule avec cette immatriculation existe déjà");
    }
    const doc = await this.vehicles.create({
      organizationId: body.organizationId,
      type: body.type,
      registrationNumber: body.registrationNumber,
      brand: body.brand,
      vehicleModel: body.model,
      year: body.year,
      color: body.color,
      vin: body.vin,
      mileage: body.mileage ?? 0,
      status: body.status ?? "actif",
      isTestData: body.isTestData === true,
    });
    return toVehicleResponse(doc);
  }

  async updateVehicle(
    organizationId: string,
    vehicleId: string,
    body: UpdateVehicleBody,
  ): Promise<VehicleResponse> {
    const doc = await this.vehicles.findOne({
      _id: vehicleId,
      organizationId,
      ...activeDocumentFilter,
    });
    if (!doc) {
      throw new NotFoundException("Véhicule introuvable");
    }
    if (body.registrationNumber && body.registrationNumber !== doc.registrationNumber) {
      const dup = await this.vehicles.findOne({
        organizationId,
        registrationNumber: body.registrationNumber,
        _id: { $ne: vehicleId },
        ...activeDocumentFilter,
      });
      if (dup) {
        throw new ConflictException("Un véhicule avec cette immatriculation existe déjà");
      }
    }
    if (body.type !== undefined) doc.type = body.type;
    if (body.registrationNumber !== undefined) doc.registrationNumber = body.registrationNumber;
    if (body.brand !== undefined) doc.brand = body.brand;
    if (body.model !== undefined) doc.vehicleModel = body.model;
    if (body.year !== undefined) doc.year = body.year;
    if (body.color !== undefined) doc.color = body.color;
    if (body.vin !== undefined) doc.vin = body.vin;
    if (body.mileage !== undefined) doc.mileage = body.mileage;
    if (body.status !== undefined) doc.status = body.status;
    const saved = await this.vehicles.save(doc);
    return toVehicleResponse(saved);
  }

  async getVehicle(organizationId: string, vehicleId: string): Promise<VehicleResponse> {
    const doc = await this.vehicles.findOne({
      _id: vehicleId,
      organizationId,
      ...activeDocumentFilter,
    });
    if (!doc) {
      throw new NotFoundException("Véhicule introuvable");
    }
    return toVehicleResponse(doc);
  }

  async listVehicles(organizationId: string): Promise<VehicleResponse[]> {
    const docs = await this.vehicles.find(
      { organizationId, ...activeDocumentFilter },
      { sort: { createdAt: -1 } },
    );
    return docs.map((doc) => toVehicleResponse(doc));
  }

  async deleteVehicle(organizationId: string, vehicleId: string): Promise<{ deleted: true }> {
    const result = await this.vehicles.updateOne(
      { _id: vehicleId, organizationId, ...activeDocumentFilter },
      { $set: { deletedAt: new Date() } },
    );
    if (!result.matchedCount) {
      throw new NotFoundException("Véhicule introuvable");
    }
    return { deleted: true };
  }

  async assignTeam(
    organizationId: string,
    vehicleId: string,
    teamId: string,
  ): Promise<VehicleResponse> {
    const vehicle = await this.vehicles.findOne({
      _id: vehicleId,
      organizationId,
      ...activeDocumentFilter,
    });
    if (!vehicle) {
      throw new NotFoundException("Véhicule introuvable");
    }
    vehicle.assignedTeamId = teamId;
    const saved = await this.vehicles.save(vehicle);
    return toVehicleResponse(saved);
  }

  async unassignTeam(organizationId: string, vehicleId: string): Promise<VehicleResponse> {
    const vehicle = await this.vehicles.findOne({
      _id: vehicleId,
      organizationId,
      ...activeDocumentFilter,
    });
    if (!vehicle) {
      throw new NotFoundException("Véhicule introuvable");
    }
    vehicle.assignedTeamId = undefined;
    const saved = await this.vehicles.save(vehicle);
    return toVehicleResponse(saved);
  }

  async unassignTeamFromAllVehicles(organizationId: string, teamId: string): Promise<void> {
    await this.vehicles.updateMany(
      { organizationId, assignedTeamId: teamId },
      { $unset: { assignedTeamId: "" } },
    );
  }

  async purgeTestData(organizationId: string): Promise<{ purged: true }> {
    await this.vehicles.deleteMany({ organizationId, isTestData: true });
    return { purged: true };
  }
}

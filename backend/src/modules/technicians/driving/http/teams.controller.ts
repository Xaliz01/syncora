import { Body, Controller, Delete, Get, Param, Patch, Post, Put, UseGuards } from "@nestjs/common";
import { AbstractTeamsGatewayService } from "../../ports/driving/teams.gateway.service.port";
import { JwtAuthGuard } from "../../../../shared/driving/http/jwt-auth.guard";
import {
  RequirePermissionGuard,
  RequirePermissions,
} from "../../../../shared/driving/http/require-permission.guard";
import { CurrentUser } from "../../../../shared/driving/http/current-user.decorator";
import { NotifyEntity } from "../../../../shared/driving/http/notify-entity.decorator";
import type { AuthUser } from "@planwise/shared";
import type { UpdateTeamBody, TeamStatus } from "@planwise/shared";

interface CreateTeamPayload {
  name: string;
  agenceId?: string;
  technicianIds?: string[];
  status?: TeamStatus;
  calendarColor?: string;
}

@Controller("fleet/teams")
@UseGuards(JwtAuthGuard, RequirePermissionGuard)
export class TeamsGatewayController {
  constructor(private readonly teamsService: AbstractTeamsGatewayService) {}

  @Post()
  @RequirePermissions("teams.create")
  @NotifyEntity({ type: "team", labelField: "name" })
  async createTeam(@CurrentUser() user: AuthUser, @Body() body: CreateTeamPayload) {
    return this.teamsService.createTeam(user, body);
  }

  @Get()
  @RequirePermissions("teams.read")
  async listTeams(@CurrentUser() user: AuthUser) {
    return this.teamsService.listTeams(user);
  }

  @Get(":teamId")
  @RequirePermissions("teams.read")
  async getTeam(@CurrentUser() user: AuthUser, @Param("teamId") teamId: string) {
    return this.teamsService.getTeam(user, teamId);
  }

  @Patch(":teamId")
  @RequirePermissions("teams.update")
  @NotifyEntity({ type: "team", labelField: "name" })
  async updateTeam(
    @CurrentUser() user: AuthUser,
    @Param("teamId") teamId: string,
    @Body() body: UpdateTeamBody,
  ) {
    return this.teamsService.updateTeam(user, teamId, body);
  }

  @Delete(":teamId")
  @RequirePermissions("teams.delete")
  @NotifyEntity({ type: "team", idParam: "teamId" })
  async deleteTeam(@CurrentUser() user: AuthUser, @Param("teamId") teamId: string) {
    return this.teamsService.deleteTeam(user, teamId);
  }

  @Put(":teamId/members/:technicianId")
  @RequirePermissions("teams.update")
  @NotifyEntity({ type: "team", labelField: "name", action: "updated" })
  async addMember(
    @CurrentUser() user: AuthUser,
    @Param("teamId") teamId: string,
    @Param("technicianId") technicianId: string,
  ) {
    return this.teamsService.addMember(user, teamId, technicianId);
  }

  @Delete(":teamId/members/:technicianId")
  @RequirePermissions("teams.update")
  @NotifyEntity({ type: "team", idParam: "teamId", action: "updated" })
  async removeMember(
    @CurrentUser() user: AuthUser,
    @Param("teamId") teamId: string,
    @Param("technicianId") technicianId: string,
  ) {
    return this.teamsService.removeMember(user, teamId, technicianId);
  }
}

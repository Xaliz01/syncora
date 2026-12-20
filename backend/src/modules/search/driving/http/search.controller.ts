import { Controller, Get, Query, UseGuards } from "@nestjs/common";
import { JwtAuthGuard } from "../../../../shared/driving/http/jwt-auth.guard";
import { CurrentUser } from "../../../../shared/driving/http/current-user.decorator";
import { AbstractSearchService } from "../../ports/driving/search.service.port";
import type { AuthUser } from "@planwise/shared";

@Controller("search")
@UseGuards(JwtAuthGuard)
export class SearchController {
  constructor(private readonly searchService: AbstractSearchService) {}

  @Get()
  async search(@CurrentUser() user: AuthUser, @Query("q") query?: string) {
    return this.searchService.search(user, query ?? "");
  }
}

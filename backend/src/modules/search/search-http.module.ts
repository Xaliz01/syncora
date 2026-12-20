import { httpControllers } from "../../process-role";
import { Module } from "@nestjs/common";
import { SearchController } from "./driving/http/search.controller";
import { SearchModule } from "./search.module";

@Module({
  imports: [SearchModule],
  controllers: httpControllers([SearchController]),
})
export class SearchHttpModule {}

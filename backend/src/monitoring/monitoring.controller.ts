import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { MonitoringService } from './monitoring.service';
import { QueryMetricsDto } from './dto/query-metrics.dto';

@ApiTags('monitoring')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('monitoring')
export class MonitoringController {
  constructor(private readonly monitoringService: MonitoringService) {}

  @Get('servers/:serverId/metrics')
  @Roles(Role.Admin, Role.DevOps, Role.Viewer)
  @ApiOperation({ summary: 'Get bounded CPU/RAM metric history for a server' })
  @ApiParam({ name: 'serverId', format: 'uuid' })
  @ApiOkResponse({ description: 'Paginated timestamped metrics' })
  findMetrics(
    @Param('serverId', ParseUUIDPipe) serverId: string,
    @Query() query: QueryMetricsDto,
  ) {
    return this.monitoringService.findMetrics(serverId, query);
  }
}

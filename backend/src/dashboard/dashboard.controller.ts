import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { DashboardQueryDto } from './dto/dashboard-query.dto';
import { DashboardService } from './dashboard.service';

@ApiTags('dashboard')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.Admin, Role.DevOps, Role.Viewer)
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get('summary')
  @ApiOperation({ summary: 'Get global counts and filtered monitoring KPIs' })
  @ApiOkResponse({ description: 'Dashboard counts, availability and alerts' })
  summary(@Query() query: DashboardQueryDto) {
    return this.dashboardService.summary(query);
  }

  @Get('metrics')
  @ApiOperation({ summary: 'Get bounded time-bucketed metric chart data' })
  @ApiOkResponse({ description: 'At most 24 aggregated time buckets' })
  metricSeries(@Query() query: DashboardQueryDto) {
    return this.dashboardService.metricSeries(query);
  }
}

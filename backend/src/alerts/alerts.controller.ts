import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { AlertsService } from './alerts.service';
import { CreateAlertDto } from './dto/create-alert.dto';
import { QueryAlertsDto } from './dto/query-alerts.dto';
import { QueryIncidentsDto } from './dto/query-incidents.dto';
import { UpdateAlertDto } from './dto/update-alert.dto';

@ApiTags('alerts and incidents')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller()
export class AlertsController {
  constructor(private readonly alertsService: AlertsService) {}

  @Get('alerts')
  @Roles(Role.Admin, Role.DevOps, Role.Viewer)
  @ApiOperation({ summary: 'List alert rules with filters and pagination' })
  @ApiOkResponse({ description: 'Paginated alert rules' })
  findAll(@Query() query: QueryAlertsDto) {
    return this.alertsService.findAll(query);
  }

  @Post('alerts')
  @Roles(Role.Admin, Role.DevOps)
  @ApiOperation({ summary: 'Create a CPU/RAM alert rule' })
  @ApiCreatedResponse({ description: 'Alert rule created' })
  create(@Body() dto: CreateAlertDto) {
    return this.alertsService.create(dto);
  }

  @Patch('alerts/:id')
  @Roles(Role.Admin, Role.DevOps)
  @ApiOperation({ summary: 'Update an alert rule' })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOkResponse({ description: 'Alert rule updated' })
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateAlertDto) {
    return this.alertsService.update(id, dto);
  }

  @Delete('alerts/:id')
  @Roles(Role.Admin, Role.DevOps)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete an alert rule without incident history' })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiNoContentResponse({ description: 'Alert rule deleted' })
  remove(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.alertsService.remove(id);
  }

  @Get('incidents')
  @Roles(Role.Admin, Role.DevOps, Role.Viewer)
  @ApiOperation({ summary: 'List incidents with filters and pagination' })
  @ApiOkResponse({ description: 'Paginated incident history' })
  findIncidents(@Query() query: QueryIncidentsDto) {
    return this.alertsService.findIncidents(query);
  }

  @Patch('incidents/:id/resolve')
  @Roles(Role.Admin, Role.DevOps)
  @ApiOperation({ summary: 'Resolve an open incident' })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOkResponse({ description: 'Incident resolved' })
  resolve(@Param('id', ParseUUIDPipe) id: string) {
    return this.alertsService.resolveIncident(id);
  }
}

import { Module } from '@nestjs/common';
import { AlertsModule } from '../alerts/alerts.module';
import { PrismaModule } from '../prisma/prisma.module';
import { AwsMonitoringClients } from './aws-monitoring-clients';
import { MonitoringController } from './monitoring.controller';
import { MonitoringService } from './monitoring.service';

@Module({
  imports: [AlertsModule, PrismaModule],
  controllers: [MonitoringController],
  providers: [AwsMonitoringClients, MonitoringService],
  exports: [MonitoringService],
})
export class MonitoringModule {}

import { Module } from '@nestjs/common';
import { PrismaModule } from './prisma/prisma.module';
import { UsersModule } from './users/users.module';
import { AuthModule } from './auth/auth.module';
import { ProjectsModule } from './projects/projects.module';
import { ServersModule } from './servers/servers.module';
import { TeamsModule } from './teams/teams.module';
import { ApplicationsModule } from './applications/applications.module';
import { AlertsModule } from './alerts/alerts.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { HealthController } from './health.controller';
import { MonitoringModule } from './monitoring/monitoring.module';

@Module({
  imports: [
    PrismaModule,
    UsersModule,
    AuthModule,
    ProjectsModule,
    ServersModule,
    TeamsModule,
    ApplicationsModule,
    MonitoringModule,
    AlertsModule,
    DashboardModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}

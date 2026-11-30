import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AlertMetric, AlertSeverity } from '@prisma/client';
import {
  IsBoolean,
  IsEnum,
  IsNumber,
  IsOptional,
  IsUUID,
  Max,
  Min,
} from 'class-validator';

export class CreateAlertDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  serverId!: string;

  @ApiProperty({ enum: AlertMetric })
  @IsEnum(AlertMetric)
  metric!: AlertMetric;

  @ApiProperty({ minimum: 0, maximum: 100 })
  @IsNumber()
  @Min(0)
  @Max(100)
  threshold!: number;

  @ApiProperty({ enum: AlertSeverity })
  @IsEnum(AlertSeverity)
  severity!: AlertSeverity;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;
}

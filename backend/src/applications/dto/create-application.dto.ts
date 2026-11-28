import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ApplicationStatus } from '@prisma/client';
import {
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateApplicationDto {
  @ApiProperty({ example: 'Payments API' })
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name!: string;

  @ApiProperty({ example: '1.4.2' })
  @IsString()
  @MinLength(1)
  @MaxLength(50)
  version!: string;

  @ApiProperty({ example: 'production' })
  @IsString()
  @MinLength(1)
  @MaxLength(50)
  environment!: string;

  @ApiPropertyOptional({
    enum: ApplicationStatus,
    default: ApplicationStatus.Active,
  })
  @IsOptional()
  @IsEnum(ApplicationStatus)
  status?: ApplicationStatus;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  serverId!: string;
}

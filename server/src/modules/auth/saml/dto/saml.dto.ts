import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export class MockSamlIdpDto {
  @ApiPropertyOptional({ example: 'elena.rodriguez@stanford.edu' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  eppn?: string;

  @ApiPropertyOptional({ example: 'Dr. Elena Rodriguez' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  fullName?: string;

  @ApiPropertyOptional({ enum: ['faculty', 'staff', 'student', 'researcher'] })
  @IsOptional()
  @IsIn(['faculty', 'staff', 'student', 'researcher'])
  affiliation?: 'faculty' | 'staff' | 'student' | 'researcher';
}

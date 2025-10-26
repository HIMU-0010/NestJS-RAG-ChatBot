/* eslint-disable @typescript-eslint/no-unsafe-call */
import {
  IsString,
  IsUrl,
  IsOptional,
  IsNumber,
  Min,
  Max,
} from 'class-validator';

export class UploadDocumentDto {
  @IsUrl()
  url: string;

  @IsOptional()
  @IsString()
  documentName?: string;

  @IsOptional()
  @IsNumber()
  @Min(100)
  @Max(2000)
  chunkSize?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(500)
  chunkOverlap?: number;
}

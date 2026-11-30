import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { TOGO_BOUNDS } from '../../../common/constants';

const OUTSIDE_TOGO = 'Cette position n’est pas au Togo : réessayez depuis votre atelier.';

// Position de l'atelier, lue par le téléphone de l'artisan.
export class ArtisanLocationDto {
  @ApiProperty({ example: 6.1319 })
  @Type(() => Number)
  @IsNumber()
  @Min(TOGO_BOUNDS.minLat, { message: OUTSIDE_TOGO })
  @Max(TOGO_BOUNDS.maxLat, { message: OUTSIDE_TOGO })
  latitude!: number;

  @ApiProperty({ example: 1.2228 })
  @Type(() => Number)
  @IsNumber()
  @Min(TOGO_BOUNDS.minLng, { message: OUTSIDE_TOGO })
  @Max(TOGO_BOUNDS.maxLng, { message: OUTSIDE_TOGO })
  longitude!: number;
}

export class ArtisanConsentDecisionDto {
  @ApiProperty({ enum: ['ACCEPT', 'REFUSE'] })
  @IsIn(['ACCEPT', 'REFUSE'])
  decision!: 'ACCEPT' | 'REFUSE';

  @ApiProperty({ description: 'Version du texte d’accord affiché (renvoyée par GET)' })
  @IsString()
  @MaxLength(40)
  noticeVersion!: string;

  @ApiPropertyOptional({
    type: ArtisanLocationDto,
    description: 'Position de l’atelier, si l’artisan accepte aussi la carte (ignorée en cas de refus)',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => ArtisanLocationDto)
  location?: ArtisanLocationDto;
}

export class SuspendArtisanDto {
  @ApiProperty({ description: 'Motif obligatoire (journal d’audit)' })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason!: string;
}

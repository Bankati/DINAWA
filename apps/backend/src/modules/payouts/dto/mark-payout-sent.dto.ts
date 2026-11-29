import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsString, Length } from 'class-validator';

// Reversement fait à la main (loyer encaissé par FedaPay) : la référence du
// transfert (FedaPay, Flooz, Mixx, PI-SPI...) est obligatoire, comme preuve.
export class MarkPayoutSentDto {
  @ApiProperty({ example: 'TRX-2026-11-29-0042', description: 'Référence du transfert effectué' })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(3, 100)
  reference!: string;
}

import { Module } from '@nestjs/common';
import { ArtisansController } from './artisans.controller';
import {
  ArtisanConsentController,
  ArtisanLocationController,
  PublicArtisansController,
} from './public-artisans.controller';
import { AdminArtisansController } from './admin-artisans.controller';
import { ArtisansService } from './artisans.service';

@Module({
  controllers: [
    ArtisansController,
    PublicArtisansController,
    ArtisanConsentController,
    ArtisanLocationController,
    AdminArtisansController,
  ],
  providers: [ArtisansService],
  exports: [ArtisansService],
})
export class ArtisansModule {}

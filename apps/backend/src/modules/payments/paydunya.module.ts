import { Module } from '@nestjs/common';
import { PaydunyaService } from './paydunya.service';
import { FedapayService } from './fedapay.service';

// Extrait de PaymentsModule (voir /architect abonnements, 2026-09-30) —
// PaydunyaService est réutilisé par SubscriptionsModule (facturation
// d'abonnement, unité 36) ; un module dédié évite l'import circulaire
// PaymentsModule ↔ SubscriptionsModule qu'un export direct depuis
// PaymentsModule aurait créé (le webhook PayDunya, dans PaymentsModule, doit
// aussi router vers SubscriptionsService).
// FedapayService (agrégateur de relais, 2026-11-29) vit ici pour la même
// raison : partagé par les paiements, la réconciliation et les reversements.
@Module({
  providers: [PaydunyaService, FedapayService],
  exports: [PaydunyaService, FedapayService],
})
export class PaydunyaModule {}

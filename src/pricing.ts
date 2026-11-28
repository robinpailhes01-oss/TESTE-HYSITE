/* ---------------------------------------------------------------------------
   Catalogue des tarifs — source unique de vérité.
   Utilisé par le site (affichage, formulaire) ET par la fonction serveur
   SumUp (Supabase Edge Function sumup-webhook) pour calculer le montant et
   le type de réservation : on ne fait jamais confiance à un montant envoyé
   par le navigateur, on ne recalcule qu'à partir de ce fichier, via l'id.

   Aligné avec agent_config.offers (Supabase, config de Léa) au 2026-08.
--------------------------------------------------------------------------- */

export const DEPOSIT_RATE = 0.3 // acompte de 30 %, réglé en ligne à la réservation

/* Ce qui est encaissé en ligne au moment de réserver :
   - 'deposit' : l'acompte de 30 %, le solde se règle à bord (sorties en mer) ;
   - 'full'    : la totalité, il n'y a pas de solde à bord (nuits à bord).
   Le choix est porté par la formule, jamais par le navigateur. */
export type PaymentMode = 'deposit' | 'full'

/* Créneau des sorties : entre 9 h et 21 h, 1 h de battement laissée entre
   deux sorties (cf. src/availability.ts). */
export const SORTIE_WINDOW = { openHour: 9, closeHour: 21, bufferHours: 1 }

/* Préavis minimum : pas de réservation en ligne à moins de 24 h du départ
   (nuit : 18 h ; sortie : l'heure de départ choisie). En dessous, le client
   doit nous contacter. Calculé à l'heure de Paris, côté navigateur comme côté
   serveur, pour que les deux disent toujours la même chose. */
export const MIN_NOTICE_HOURS = 24

function parisWallClockMs(now: Date): number {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Paris',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(now)
      .map((x) => [x.type, x.value]),
  )
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute)
}

/* dateISO = YYYY-MM-DD, startTime = HH:MM (heure de Paris). */
export function isTooSoon(dateISO: string, startTime: string, now: Date = new Date()): boolean {
  const [y, m, d] = dateISO.split('-').map(Number)
  const [h, min] = startTime.split(':').map(Number)
  const start = Date.UTC(y, m - 1, d, h, min)
  return start - parisWallClockMs(now) < MIN_NOTICE_HOURS * 3600_000
}

export const TOO_SOON_MESSAGE =
  'Les réservations en ligne se font au moins 24 h avant le départ. Pour une date plus proche, contactez-nous directement.'

/* Doit correspondre exactement aux valeurs acceptées par
   bookings.booking_type côté Supabase (contrainte CHECK). La formule
   « Nuit à quai — petit-déjeuner seul » réutilise 'nuit_insolite' côté base
   (seules 3 valeurs sont acceptées), le libellé affiché reste indépendant. */
export type BookingType = 'sortie_privative' | 'nuit_prestige' | 'nuit_insolite'

export type PriceItem = {
  id: string
  group: 'sortie' | 'nuit'
  bookingType: BookingType
  label: string
  detail: string
  amount: number // prix total en euros
  durationHours?: number // pour calculer l'heure de fin d'une sortie
  /* Première date réservable (YYYY-MM-DD) — ex. Nuit à quai à 200 €,
     ouverte à partir du 1er septembre. */
  availableFrom?: string
  /* Par défaut 'deposit'. */
  paymentMode?: PaymentMode
}

function deposit(amount: number) {
  return Math.round(amount * DEPOSIT_RATE)
}

export const PRICES: PriceItem[] = [
  { id: 'sortie-2h-capitaine', group: 'sortie', bookingType: 'sortie_privative', label: 'Sortie 2 h — avec capitaine', detail: '2 heures, capitaine inclus', amount: 380, durationHours: 2 },
  { id: 'sortie-2h-solo', group: 'sortie', bookingType: 'sortie_privative', label: 'Sortie 2 h — sans capitaine', detail: '2 heures, sans capitaine — permis côtier depuis 5 ans minimum et 5 ans de navigation justifiés sur ce type de bateau ; carburant non inclus ; caution obligatoire', amount: 320, durationHours: 2 },
  { id: 'sortie-3h-capitaine', group: 'sortie', bookingType: 'sortie_privative', label: 'Sortie 3 h — avec capitaine', detail: '3 heures, capitaine inclus', amount: 550, durationHours: 3 },
  { id: 'sortie-3h-solo', group: 'sortie', bookingType: 'sortie_privative', label: 'Sortie 3 h — sans capitaine', detail: '3 heures, sans capitaine — permis côtier depuis 5 ans minimum et 5 ans de navigation justifiés sur ce type de bateau ; carburant non inclus ; caution obligatoire', amount: 470, durationHours: 3 },
  { id: 'sortie-4h-capitaine', group: 'sortie', bookingType: 'sortie_privative', label: 'Sortie 4 h — avec capitaine', detail: '4 heures, capitaine inclus', amount: 750, durationHours: 4 },
  { id: 'sortie-4h-solo', group: 'sortie', bookingType: 'sortie_privative', label: 'Sortie 4 h — sans capitaine', detail: '4 heures, sans capitaine — permis côtier depuis 5 ans minimum et 5 ans de navigation justifiés sur ce type de bateau ; carburant non inclus ; caution obligatoire', amount: 640, durationHours: 4 },
  {
    id: 'sortie-8h-ultra-premium',
    group: 'sortie',
    bookingType: 'sortie_privative',
    label: 'Sortie Ultra Premium 8 h',
    detail: 'Journée complète, direction Les Aresquiers — efoil et BBQ à bord, capitaine et tout compris',
    amount: 1250,
    durationHours: 8,
  },
  {
    id: 'nuit-prestige',
    group: 'nuit',
    bookingType: 'nuit_prestige',
    label: 'Nuit Prestige — avec sortie en mer',
    detail: 'Sortie en mer au coucher de soleil, tapas (Una Mas) et petit-déjeuner à bord inclus, servi jusqu’à 10 h — 18 h à 12 h le lendemain. Du 1er décembre au 10 janvier : pas de tapas (partenaires fermés), raclette possible sur demande. Disponible à partir du 1er avril 2027.',
    amount: 380,
    availableFrom: '2027-04-01',
    paymentMode: 'full',
  },
  {
    id: 'nuit-sans-sortie',
    group: 'nuit',
    bookingType: 'nuit_insolite',
    label: 'Nuit à quai — petit-déjeuner',
    detail: 'Amarré au calme, petit-déjeuner à bord inclus le lendemain matin, servi jusqu’à 10 h — 18 h à 12 h le lendemain.',
    amount: 200,
    availableFrom: '2026-09-01',
    paymentMode: 'full',
  },
]

export function findPrice(id: string) {
  return PRICES.find((p) => p.id === id) ?? null
}

export function paymentModeFor(price: PriceItem | null): PaymentMode {
  return price?.paymentMode ?? 'deposit'
}

/* Montant réellement encaissé en ligne pour cette formule, à partir du
   montant total (remise promo déjà appliquée). */
export function amountDueOnline(price: PriceItem | null, total: number): number {
  return paymentModeFor(price) === 'full' ? total : deposit(total)
}

export function depositFor(id: string) {
  const price = findPrice(id)
  return price ? amountDueOnline(price, price.amount) : null
}

/* Codes promo — remise sur le montant total (donc sur l'acompte ET le
   solde), pas seulement sur ce qui est payé en ligne aujourd'hui.
   BIENVENUE5 est distribué en échange d'un email (popup site). */
export const PROMO_CODES: Record<string, number> = {
  BIENVENUE5: 0.05,
}

export function promoDiscountRate(code?: string | null): number {
  if (!code) return 0
  return PROMO_CODES[code.trim().toUpperCase()] ?? 0
}

export function applyPromo(amount: number, code?: string | null): number {
  const rate = promoDiscountRate(code)
  return rate ? Math.round(amount * (1 - rate)) : amount
}

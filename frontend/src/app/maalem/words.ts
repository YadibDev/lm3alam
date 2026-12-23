import { dayAndMonth } from '../base/format';
import { errorText, Language, language } from '../texts/texts';
import { OfferState } from './types';

const arabicPlural = new Intl.PluralRules('ar');

const fr = {
  jobs: 'Travaux',
  earnings: 'Gains',
  menu: 'Espace maalem',
  account: 'Mon compte',
  on: 'Disponible',
  off: 'Pas disponible',
  until: (time: string) => `Jusqu’à ${time}`,
  offText: 'Vous ne recevez pas de travaux',
  pausedTitle: 'Vous êtes en pause.',
  pausedText: 'Activez «\u00a0Disponible\u00a0» pour recevoir les travaux près de vous.',
  busyTitle: 'Vous avez un travail en cours.',
  busyText: 'Terminez-le pour recevoir de nouveaux travaux.',
  seeAccepted: 'Voir le travail',

  intro: 'Trouvez des missions et suivez vos candidatures.',
  refresh: 'Actualiser les offres',
  refreshed: 'Les offres sont à jour.',
  nearby: 'Offres près de vous',
  applications: 'Mes candidatures',
  available: 'Offres disponibles',
  around: (n: number) => (n === 1 ? '1 travail autour de vous' : `${n} travaux autour de vous`),
  live: 'En direct',
  informedTitle: 'Restez informé.',
  informed: 'Une notification vous signalera chaque nouvelle offre publiée dans votre secteur.',
  noJobs: 'Aucun travail près de vous pour le moment. Les nouveaux travaux s’affichent ici.',
  customerOffers: 'Le client propose',
  customerOffersPrice: (n: number) => `Le client propose ${n} DH`,
  yourTurn: 'À vous de proposer le prix',
  km: 'km',
  min: 'min',
  photos: (n: number) => (n === 1 ? '1 photo' : `${n} photos`),
  voices: 'message vocal',
  choose: 'Choisissez un travail pour voir les détails.',

  photo: 'Photo du problème',
  photoViewer: 'Photos du problème',
  inspectPhoto: (index: number, total: number) => `Agrandir la photo ${index} sur ${total}`,
  closePhoto: 'Fermer les photos',
  previousPhoto: 'Photo précédente',
  nextPhoto: 'Photo suivante',
  photoPosition: (index: number, total: number) => `${index} sur ${total}`,
  play: 'Écouter le message vocal',
  pause: 'Mettre en pause',
  howPrice: 'Votre offre',
  accept: (n: number) => `Accepter ${n} DH`,
  myPrice: 'Mon prix',
  visitPrice: 'Prix de la visite',
  visitText: 'Vous regardez, puis vous envoyez le prix final.',
  fixedText: 'C’est le prix de tout le travail.',
  parts: 'Avec les pièces',
  arrive: 'J’arrive dans',
  sendVisit: (n: number) => `Proposer la visite à ${n} DH`,
  sendFixed: (n: number) => `Proposer ${n} DH`,
  sending: 'Envoi…',
  keep: 'Garder mon offre',

  sentTitle: 'Votre offre est envoyée',
  sentText: 'Le client compare les offres et choisit un maalem.',
  yourVisit: 'Votre prix pour la visite',
  yourFixed: 'Votre prix',
  arriveIn: (n: number) => `J’arrive en ${n} min`,
  answerHere: 'La réponse du client s’affiche ici.',
  edit: 'Modifier mon offre',
  withdraw: 'Retirer mon offre',
  withdrawSure: 'Retirer votre offre\u00a0? Le client ne la verra plus.',
  acceptedTitle: 'Votre offre est acceptée',
  acceptedText: 'Le client vous attend.',
  nowHere: 'Vous êtes chez le client.',
  nowWorking: 'Le travail est en cours.',
  nowFinished: 'Le travail est terminé. Le client confirme le montant payé.',
  nowClosed: (paid: number | null) =>
    paid === null ? 'Travail terminé.' : `Travail terminé. Le client a payé ${paid} DH.`,
  call: 'Appeler',
  directions: 'Itinéraire',
  closed: 'Ce travail n’est plus disponible.',
  back: 'Retour',

  follow: 'Suivez la réponse du client pour chaque offre.',
  filters: 'Filtrer les candidatures',
  all: 'Toutes',
  pendingMany: 'En attente',
  acceptedMany: 'Acceptées',
  rejectedMany: 'Refusées',
  doneMany: 'Terminées',
  states: {
    pending: 'En attente',
    accepted: 'Acceptée',
    rejected: 'Refusée',
    withdrawn: 'Retirée',
    cancelled: 'Annulée',
  } as Record<OfferState, string>,
  sentAgo: (ago: string) => `Envoyée ${ago}`,
  proposal: (n: number) => `Votre proposition\u00a0: ${n} DH`,
  proposalVisit: (n: number) => `Votre proposition\u00a0: ${n} DH la visite`,
  answers: {
    pending: 'Le client n’a pas encore répondu.',
    accepted: 'Le client a accepté votre offre. Voir le travail',
    refused: 'Le client a refusé votre offre.',
    rejected: 'Le client a choisi une autre proposition, ou la demande est terminée.',
    withdrawn: 'Votre offre n’est plus visible pour le client.',
    cancelled: 'Ce travail a été annulé après l’accord.',
  } as Record<OfferState | 'refused', string>,
  noneHere: 'Aucune candidature dans cette catégorie.',
  more: 'Voir plus',

  week: 'Reçu en espèces cette semaine',
  ratedBy: (n: number) => (n === 1 ? 'note sur 1 avis' : `note sur ${n} avis`),
  cancelled: (n: number) => `${n > 1 ? 'annulations' : 'annulation'} sur 30 jours`,
  yourJobs: 'Vos travaux',
  columns: ['Travail', 'Client', 'Jour', 'Note', 'Reçu'],
  visitOnly: 'Visite seulement',
  noEarnings: 'Vos travaux terminés et l’argent reçu s’affichent ici.',
  today: 'Aujourd’hui',
  yesterday: 'Hier',

  signIn: 'Je suis déjà maalem\u00a0: me connecter',
  becomeText: 'Recevez les travaux près de vous et proposez votre prix.',
  yourTrades: 'Vos métiers',
  yourTown: 'Votre ville',
  chooseTown: 'Choisissez une ville',
  myPosition: 'Utiliser ma position',
  positionFound: (town: string) => `Votre position\u00a0: ${town}`,
  positionFailed: 'Position introuvable. Choisissez votre ville.',
  townText: 'Vous recevez les travaux autour de cet endroit.',
  tradesNeeded: 'Choisissez au moins un métier.',
  townNeeded: 'Choisissez votre ville.',
  become: 'Devenir maalem',
  waitTitle: 'Votre inscription est envoyée',
  waitText: 'Notre équipe la vérifie. Les travaux s’affichent ici dès qu’elle est acceptée.',
  errors: {
    already_applied: 'Vous avez déjà répondu à ce travail.',
    job_closed: 'Ce travail n’est plus disponible.',
    maalem_busy: 'Terminez votre travail en cours avant d’en prendre un autre.',
    not_available: 'Activez «\u00a0Disponible\u00a0» pour envoyer une offre.',
    offer_answered: 'Cette offre a déjà une réponse\u00a0: elle ne peut plus changer.',
    already_maalem: 'Vous êtes déjà inscrit comme maalem.',
    profile_incomplete: 'Complétez d’abord votre nom et votre numéro.',
    bad_trade: 'Ce métier n’est pas encore ouvert.',
  } as Record<string, string>,
};

const ar: typeof fr = {
  jobs: 'الأشغال',
  earnings: 'الأرباح',
  menu: 'فضاء المعلّم',
  account: 'حسابي',
  on: 'متاح',
  off: 'غير متاح',
  until: (time) => `إلى غاية ${time}`,
  offText: 'لا تصلك أشغال الآن',
  pausedTitle: 'أنت في استراحة.',
  pausedText: 'فعّل «متاح» لتصلك الأشغال القريبة منك.',
  busyTitle: 'لديك عمل جارٍ.',
  busyText: 'أكمله لتصلك أشغال جديدة.',
  seeAccepted: 'شاهد العمل',

  intro: 'اعثر على أشغال وتابع عروضك.',
  refresh: 'تحديث الأشغال',
  refreshed: 'تم تحديث الأشغال.',
  nearby: 'أشغال قريبة منك',
  applications: 'عروضي',
  available: 'الأشغال المتاحة',
  around: (n) => {
    const word = {
      one: 'عمل واحد',
      two: 'عملان',
      few: `${n} أعمال`,
      many: `${n} عملًا`,
      other: `${n} عمل`,
      zero: 'لا عمل',
    };
    return `${word[arabicPlural.select(n)]} بالقرب منك`;
  },
  live: 'مباشر',
  informedTitle: 'ابقَ على اطلاع.',
  informed: 'سيصلك إشعار بكل عمل جديد يُنشر في منطقتك.',
  noJobs: 'لا يوجد عمل قريب منك حاليًا. ستظهر الأشغال الجديدة هنا.',
  customerOffers: 'يقترح الزبون',
  customerOffersPrice: (n) => `يقترح الزبون ${n} درهم`,
  yourTurn: 'اقترح أنت الثمن',
  km: 'كم',
  min: 'د',
  photos: (n) => `الصور: ${n}`,
  voices: 'رسالة صوتية',
  choose: 'اختر عملًا لترى التفاصيل.',

  photo: 'صورة المشكلة',
  photoViewer: 'صور المشكلة',
  inspectPhoto: (index, total) => `تكبير الصورة ${index} من ${total}`,
  closePhoto: 'إغلاق الصور',
  previousPhoto: 'الصورة السابقة',
  nextPhoto: 'الصورة التالية',
  photoPosition: (index, total) => `${index} من ${total}`,
  play: 'استمع إلى الرسالة الصوتية',
  pause: 'إيقاف مؤقت',
  howPrice: 'عرضك',
  accept: (n) => `قبول ${n} درهم`,
  myPrice: 'ثمني',
  visitPrice: 'ثمن الزيارة',
  visitText: 'تعاين المشكلة، ثم ترسل الثمن النهائي.',
  fixedText: 'هذا ثمن العمل كله.',
  parts: 'مع قطع الغيار',
  arrive: 'أصل خلال',
  sendVisit: (n) => `اقتراح زيارة بـ ${n} درهم`,
  sendFixed: (n) => `اقتراح ${n} درهم`,
  sending: 'جارٍ الإرسال…',
  keep: 'الاحتفاظ بعرضي',

  sentTitle: 'تم إرسال عرضك',
  sentText: 'يقارن الزبون العروض ويختار معلّمًا.',
  yourVisit: 'ثمنك للزيارة',
  yourFixed: 'ثمنك',
  arriveIn: (n) => `أصل خلال ${n} دقيقة`,
  answerHere: 'سيظهر ردّ الزبون هنا.',
  edit: 'تعديل عرضي',
  withdraw: 'سحب عرضي',
  withdrawSure: 'هل تريد سحب عرضك؟ لن يراه الزبون بعد الآن.',
  acceptedTitle: 'تم قبول عرضك',
  acceptedText: 'الزبون في انتظارك.',
  nowHere: 'أنت عند الزبون.',
  nowWorking: 'العمل جارٍ.',
  nowFinished: 'انتهى العمل. يؤكّد الزبون المبلغ المدفوع.',
  nowClosed: (paid) => (paid === null ? 'انتهى العمل.' : `انتهى العمل. دفع الزبون ${paid} درهم.`),
  call: 'اتصال',
  directions: 'الطريق',
  closed: 'هذا العمل لم يعد متاحًا.',
  back: 'رجوع',

  follow: 'تابع ردّ الزبون على كل عرض.',
  filters: 'تصفية العروض',
  all: 'الكل',
  pendingMany: 'في الانتظار',
  acceptedMany: 'مقبولة',
  rejectedMany: 'مرفوضة',
  doneMany: 'المنتهية',
  states: {
    pending: 'في الانتظار',
    accepted: 'مقبول',
    rejected: 'مرفوض',
    withdrawn: 'مسحوب',
    cancelled: 'ملغى',
  },
  sentAgo: (ago) => `أُرسل ${ago}`,
  proposal: (n) => `اقتراحك: ${n} درهم`,
  proposalVisit: (n) => `اقتراحك: ${n} درهم للزيارة`,
  answers: {
    pending: 'لم يردّ الزبون بعد.',
    accepted: 'قبل الزبون عرضك. شاهد العمل',
    refused: 'رفض الزبون عرضك.',
    rejected: 'اختار الزبون عرضًا آخر، أو انتهى الطلب.',
    withdrawn: 'لم يعد الزبون يرى عرضك.',
    cancelled: 'أُلغي هذا العمل بعد الاتفاق.',
  },
  noneHere: 'لا توجد عروض في هذه الفئة.',
  more: 'عرض المزيد',

  week: 'ما قبضته نقدًا هذا الأسبوع',
  ratedBy: (n) => `التقييم (${n})`,
  cancelled: () => 'إلغاء خلال 30 يومًا',
  yourJobs: 'أشغالك',
  columns: ['العمل', 'الزبون', 'اليوم', 'التقييم', 'المبلغ'],
  visitOnly: 'زيارة فقط',
  noEarnings: 'ستظهر هنا أشغالك المنتهية والمبالغ التي قبضتها.',
  today: 'اليوم',
  yesterday: 'أمس',

  signIn: 'أنا معلّم مسجّل: تسجيل الدخول',
  becomeText: 'توصّل بالأشغال القريبة منك واقترح ثمنك.',
  yourTrades: 'حِرفك',
  yourTown: 'مدينتك',
  chooseTown: 'اختر مدينة',
  myPosition: 'استعمال موقعي',
  positionFound: (town) => `موقعك: ${town}`,
  positionFailed: 'تعذّر تحديد موقعك. اختر مدينتك.',
  townText: 'ستصلك الأشغال القريبة من هذا المكان.',
  tradesNeeded: 'اختر حرفة واحدة على الأقل.',
  townNeeded: 'اختر مدينتك.',
  become: 'انضمّ كمعلّم',
  waitTitle: 'تم إرسال تسجيلك',
  waitText: 'يراجعه فريقنا. ستظهر الأشغال هنا فور قبوله.',
  errors: {
    already_applied: 'لقد أجبت عن هذا العمل من قبل.',
    job_closed: 'هذا العمل لم يعد متاحًا.',
    maalem_busy: 'أكمل عملك الجاري قبل أن تأخذ عملًا آخر.',
    not_available: 'فعّل «متاح» لإرسال عرض.',
    offer_answered: 'هذا العرض تم الردّ عليه: لا يمكن تغييره.',
    already_maalem: 'أنت مسجّل كمعلّم من قبل.',
    profile_incomplete: 'أكمل اسمك ورقم هاتفك أولًا.',
    bad_trade: 'هذه الحرفة غير متاحة بعد.',
  },
};

const WORDS: Record<Language, typeof fr> = { fr, ar };

/** The words of the maalem side in the language of the site. */
export const words = () => WORDS[language()];

export const problemText = (code: string) => words().errors[code] ?? errorText(code);

/** Where a job of the chosen maalem is, after "En route"; null while he is on the way. */
export function progressText(status: string, paid: number | null = null): string | null {
  const w = words();
  switch (status) {
    case 'arrived':
      return w.nowHere;
    case 'working':
      return w.nowWorking;
    case 'finished':
      return w.nowFinished;
    case 'closed':
      return w.nowClosed(paid);
    default:
      return null;
  }
}

const ZONE = 'Africa/Casablanca';
const dayNumber = (time: number) =>
  Date.parse(new Intl.DateTimeFormat('en-CA', { timeZone: ZONE }).format(time)) / 86_400_000;

/** "Aujourd’hui", "Hier", "Lundi", then "12 déc.": the day in Morocco. */
export function dayLabel(iso: string, now = Date.now()): string {
  const time = Date.parse(iso);
  const days = dayNumber(now) - dayNumber(time);
  if (days <= 0) return words().today;
  if (days === 1) return words().yesterday;
  if (days > 6) return dayAndMonth(iso);
  const locale = language() === 'ar' ? 'ar-MA' : 'fr-FR';
  const name = new Intl.DateTimeFormat(locale, { weekday: 'long', timeZone: ZONE }).format(time);
  return name[0].toUpperCase() + name.slice(1);
}

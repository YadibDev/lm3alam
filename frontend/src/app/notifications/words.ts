import { Language, language } from '../texts/texts';

const fr = {
  notifications: 'Notifications',
  unread: (n: number) => (n === 1 ? '1 notification non lue' : `${n} notifications non lues`),
  readAll: 'Tout marquer comme lu',
  close: 'Fermer',
  noNews: 'Pas encore de notification.',
  pagination: 'Pages des notifications',
  previousPage: 'Précédent',
  nextPage: 'Suivant',
  page: (n: number) => `Page ${n}`,
  news: {
    job_new: 'Nouveau travail près de vous',
    offer_accepted: 'Votre offre est acceptée',
    offer_refused: 'Votre offre est refusée',
    offer_not_chosen: 'Votre offre n’a pas été choisie',
    job_cancelled: 'Le client a annulé le travail',
    offer_new: 'Vous avez une nouvelle offre',
    maalem_arrived: 'Le maalem est arrivé',
    price_new: 'Le maalem propose un prix final',
    job_finished: 'Le travail est terminé',
    maalem_cancelled: 'Le maalem a annulé',
    job_expired: 'Votre demande a expiré',
    price_accepted: 'Le client a accepté votre prix final',
    price_refused: 'Le client a refusé votre prix final',
    customer_says_arrived: 'Le client dit que vous êtes arrivé',
    customer_says_finished: 'Le client dit que le travail est terminé',
    job_closed: 'Le travail est clôturé',
  } as Record<string, string>,
  turnOn: 'Activer sur cet appareil',
  turnOnText:
    'Pour être prévenu aussi quand vous regardez une autre page ou une autre application.',
  blocked: 'Les notifications sont bloquées dans les réglages de votre navigateur.',
};

const ar: typeof fr = {
  notifications: 'الإشعارات',
  unread: (n) => `إشعارات غير مقروءة: ${n}`,
  readAll: 'تحديد الكل كمقروء',
  close: 'إغلاق',
  noNews: 'لا توجد إشعارات بعد.',
  pagination: 'صفحات الإشعارات',
  previousPage: 'السابقة',
  nextPage: 'التالية',
  page: (n) => `الصفحة ${n}`,
  news: {
    job_new: 'عمل جديد بالقرب منك',
    offer_accepted: 'تم قبول عرضك',
    offer_refused: 'تم رفض عرضك',
    offer_not_chosen: 'لم يتم اختيار عرضك',
    job_cancelled: 'ألغى الزبون العمل',
    offer_new: 'لديك عرض جديد',
    maalem_arrived: 'وصل المعلّم',
    price_new: 'اقترح المعلّم ثمنًا نهائيًا',
    job_finished: 'انتهى العمل',
    maalem_cancelled: 'ألغى المعلّم العمل',
    job_expired: 'انتهت مدة طلبك',
    price_accepted: 'قبل الزبون ثمنك النهائي',
    price_refused: 'رفض الزبون ثمنك النهائي',
    customer_says_arrived: 'يقول الزبون إنك وصلت',
    customer_says_finished: 'يقول الزبون إن العمل انتهى',
    job_closed: 'أُغلق العمل',
  },
  turnOn: 'تفعيل على هذا الجهاز',
  turnOnText: 'لتصلك أيضًا وأنت في صفحة أخرى أو تطبيق آخر.',
  blocked: 'الإشعارات محظورة في إعدادات متصفّحك.',
};

const WORDS: Record<Language, typeof fr> = { fr, ar };

export const words = () => WORDS[language()];

/** Digits stay Latin in Arabic, like in the other pages. */
const SINCE: Record<Language, Intl.RelativeTimeFormat> = {
  fr: new Intl.RelativeTimeFormat('fr', { style: 'short', numeric: 'auto' }),
  ar: new Intl.RelativeTimeFormat('ar-u-nu-latn', { numeric: 'auto' }),
};

/** "il y a 2 min", "il y a 3 h", "hier" */
export function ago(iso: string, now: number): string {
  const minutes = Math.max(1, Math.floor((now - new Date(iso).getTime()) / 60_000));
  const since = SINCE[language()];
  if (minutes < 60) return since.format(-minutes, 'minute');
  if (minutes < 24 * 60) return since.format(-Math.floor(minutes / 60), 'hour');
  return since.format(-Math.floor(minutes / (24 * 60)), 'day');
}

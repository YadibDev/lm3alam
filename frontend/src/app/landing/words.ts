import { Language, language } from '../texts/texts';

interface Words {
  title: string;
  intro: string;
  start: string;
  ask: string;
  demoTitle: string;
  demoReplies: string;
  demoNote: string;
  how: string;
  steps: { title: string; text: string }[];
  trades: string;
  promise: string;
  promiseText: string;
  rules: { big: string; unit: string; text: string }[];
  b3Title: string;
  b3Text: string;
  b3Questions: string[];
  maalemTitle: string;
  maalemText: string;
}

const WORDS: Record<Language, Words> = {
  fr: {
    title: 'Le bon maalem, au prix que vous acceptez.',
    intro:
      'Montrez votre problème et dites votre prix. Les maalems proches vous répondent, et vous choisissez.',
    start: 'Trouver un maalem',
    ask: 'Demander à Bouch3ayb',
    demoTitle: 'Votre prix pour une fuite d’eau',
    demoReplies: 'Les maalems répondent',
    demoNote: 'Exemple. Bougez le ruban pour voir les réponses changer.',
    how: 'Comment ça marche',
    steps: [
      {
        title: 'Montrez le problème',
        text: 'Une photo ou un message vocal suffit. Ajoutez le lieu et votre prix. Vous ne le connaissez pas\u00a0? Laissez les maalems proposer.',
      },
      {
        title: 'Comparez les offres',
        text: 'Pour chaque maalem, vous voyez le prix, le temps d’arrivée et la note des autres clients.',
      },
      {
        title: 'Payez à la fin',
        text: 'Le travail est fini\u00a0? Vous payez en espèces le prix accepté, puis vous donnez une note.',
      },
    ],
    trades: 'De qui avez-vous besoin\u00a0?',
    promise: 'Pas de travail sans votre accord.',
    promiseText:
      'Si le maalem doit d’abord voir le problème, il propose une visite. Le prix final vient après, et vous pouvez le refuser\u00a0: vous payez alors seulement la visite.',
    rules: [
      { big: '30', unit: 'min', text: 'pour comparer les offres et choisir' },
      { big: '50', unit: 'DH', text: 'par exemple, pour une visite avant le prix final' },
      { big: '0', unit: 'DH', text: 'à payer avant la fin du travail' },
    ],
    b3Title: 'Vous hésitez\u00a0? Parlez à Bouch3ayb.',
    b3Text:
      'Il vous dit quel maalem appeler, combien ça coûte d’habitude et quoi faire en attendant. En français ou en darija.',
    b3Questions: [
      'J’ai une fuite d’eau',
      'Je ne connais pas le prix',
      'Comment choisir une offre\u00a0?',
    ],
    maalemTitle: 'Vous êtes maalem\u00a0?',
    maalemText: 'Recevez des travaux à moins de 10 km de chez vous, et répondez avec votre prix.',
  },
  ar: {
    title: 'المعلّم المناسب، بالثمن الذي تقبله.',
    intro: 'أظهر المشكلة واقترح ثمنك. يجيبك المعلّمون القريبون منك، وأنت تختار.',
    start: 'ابحث عن معلّم',
    ask: 'اسأل بوشعيب',
    demoTitle: 'ثمنك لإصلاح تسرّب الماء',
    demoReplies: 'المعلّمون يجيبون',
    demoNote: 'مثال. حرّك الشريط لترى كيف تتغيّر الأجوبة.',
    how: 'كيف يعمل الموقع',
    steps: [
      {
        title: 'أظهر المشكلة',
        text: 'تكفي صورة أو رسالة صوتية. أضف المكان وثمنك. لا تعرف الثمن؟ اترك المعلّمين يقترحون.',
      },
      {
        title: 'قارن العروض',
        text: 'ترى لكل معلّم الثمن ووقت الوصول وتقييم الزبناء الآخرين.',
      },
      {
        title: 'ادفع في النهاية',
        text: 'انتهى العمل؟ تدفع نقدًا الثمن الذي قبلته، ثم تعطي تقييمك.',
      },
    ],
    trades: 'من تحتاج؟',
    promise: 'لا عمل دون موافقتك.',
    promiseText:
      'إذا كان على المعلّم أن يرى المشكلة أولًا، فإنه يقترح زيارة. يأتي الثمن النهائي بعدها، ويمكنك رفضه: عندئذ تدفع ثمن الزيارة فقط.',
    rules: [
      { big: '30', unit: 'دقيقة', text: 'لمقارنة العروض والاختيار' },
      { big: '50', unit: 'درهم', text: 'مثلًا، لزيارة قبل الثمن النهائي' },
      { big: '0', unit: 'درهم', text: 'تدفعه قبل نهاية العمل' },
    ],
    b3Title: 'متردّد؟ تحدّث مع بوشعيب.',
    b3Text: 'يقول لك أيّ معلّم تحتاج، وكم يكون الثمن عادةً، وماذا تفعل في انتظاره. يجيبك بالدارجة.',
    b3Questions: ['عندي تسرب ديال الما', 'ما عرفتش الثمن', 'كيفاش نختار العرض؟'],
    maalemTitle: 'هل أنت معلّم؟',
    maalemText: 'احصل على أشغال على بُعد أقل من 10 كيلومترات منك، وأجب بثمنك.',
  },
};

/** The words of the landing page in the language of the site. */
export const words = () => WORDS[language()];

// Every Arabic text of the user part, with the same keys as fr.ts.
// Modern Standard Arabic, simple words. Numbers stay in Latin digits, like in Morocco.
// Prices say "درهم" after the number, like on Moroccan price tags.
import type { Texts, Words } from './texts';

const rules = new Intl.PluralRules('ar');

/** The forms of a counted word in Arabic. */
interface Counted {
  /** 1: "عرض واحد" */
  one: string;
  /** 2: "عرضان" (no number in Arabic) */
  two: string;
  /** 3 to 10: "3 عروض" */
  few: string;
  /** 11 to 99: "11 عرضًا" */
  many: string;
  /** 0, 100, 1000…: "100 عرض" */
  other: string;
}

/** A number and its word, with the Arabic plural rules. */
function count(n: number, word: Counted): string {
  switch (rules.select(n)) {
    case 'one':
      return word.one;
    case 'two':
      return word.two;
    case 'few':
      return `${n} ${word.few}`;
    case 'many':
      return `${n} ${word.many}`;
    default:
      return `${n} ${word.other}`;
  }
}

/** The word alone, after a number shown apart in big: "3" + "عروض". */
function wordFor(n: number, word: Counted): string {
  switch (rules.select(n)) {
    case 'one':
      return word.other;
    case 'two':
      return word.two;
    case 'few':
      return word.few;
    case 'many':
      return word.many;
    default:
      return word.other;
  }
}

/**
 * Keeps a name in its place in the Arabic sentence, also when it is in Latin
 * letters ("Said") and a number follows it (Unicode isolate marks, invisible).
 */
const keep = (name: string) => `\u2068${name}\u2069`;

const OFFERS: Counted = { one: 'عرض واحد', two: 'عرضان', few: 'عروض', many: 'عرضًا', other: 'عرض' };
const AVAILABLE: Counted = {
  one: 'متاح واحد',
  two: 'متاحان',
  few: 'متاحين',
  many: 'متاحًا',
  other: 'متاح',
};
const MINUTES: Counted = {
  one: 'دقيقة واحدة',
  two: 'دقيقتين',
  few: 'دقائق',
  many: 'دقيقة',
  other: 'دقيقة',
};
const PHOTOS: Counted = {
  one: 'صورة واحدة',
  two: 'صورتان',
  few: 'صور',
  many: 'صورة',
  other: 'صورة',
};
const REVIEWS: Counted = {
  one: 'تقييم واحد',
  two: 'تقييمين',
  few: 'تقييمات',
  many: 'تقييمًا',
  other: 'تقييم',
};
const STARS: Counted = {
  one: 'نجمة واحدة',
  two: 'نجمتان',
  few: 'نجمات',
  many: 'نجمة',
  other: 'نجمة',
};
const TIMES: Counted = { one: 'مرّة واحدة', two: 'مرّتين', few: 'مرّات', many: 'مرّة', other: 'مرّة' };

interface Worker {
  /** "سبّاك", for "ابحث عن سبّاك آخر" */
  a: string;
  /** "السبّاكون", for "يقترح السبّاكون أثمنتهم" */
  the: string;
  /** after "إلى": "إلى 12 سبّاكًا" */
  counted: Counted;
}

const WORKERS: Record<string, Worker> = {
  plumber: {
    a: 'سبّاك',
    the: 'السبّاكون',
    counted: { one: 'سبّاك واحد', two: 'سبّاكَين', few: 'سبّاكين', many: 'سبّاكًا', other: 'سبّاك' },
  },
  electrician: {
    a: 'كهربائي',
    the: 'الكهربائيون',
    counted: {
      one: 'كهربائي واحد',
      two: 'كهربائيَّين',
      few: 'كهربائيين',
      many: 'كهربائيًّا',
      other: 'كهربائي',
    },
  },
  carpenter: {
    a: 'نجّار',
    the: 'النجّارون',
    counted: { one: 'نجّار واحد', two: 'نجّارَين', few: 'نجّارين', many: 'نجّارًا', other: 'نجّار' },
  },
  mechanic: {
    a: 'ميكانيكي',
    the: 'الميكانيكيون',
    counted: {
      one: 'ميكانيكي واحد',
      two: 'ميكانيكيَّين',
      few: 'ميكانيكيين',
      many: 'ميكانيكيًّا',
      other: 'ميكانيكي',
    },
  },
};

const MAALEM: Worker = {
  a: 'معلّم',
  the: 'المعلّمون',
  counted: { one: 'معلّم واحد', two: 'معلّمَين', few: 'معلّمين', many: 'معلّمًا', other: 'معلّم' },
};

const worker = (tradeId: string) => WORKERS[tradeId] ?? MAALEM;

/** "for a leak": "الثمن المعتاد لتسرّب الماء", "3 عروض لتسرّب الماء". */
const PROBLEM_FOR: Record<string, string> = {
  leak: 'لتسرّب الماء',
  drain: 'لقناة صرف مسدودة',
  tap_toilet: 'لصنبور أو مرحاض',
  water_heater: 'لسخّان الماء',
  no_power: 'لانقطاع الكهرباء',
  breaker: 'للقاطع الكهربائي',
  socket_switch: 'لمقبس أو مفتاح',
  lamp: 'لمصباح',
  door: 'لباب',
  window: 'لنافذة',
  cupboard: 'لخزانة',
  broken_furniture: 'لأثاث مكسور',
};

export const arWords: Words = {
  workers: (tradeId, n) => (n === 1 ? worker(tradeId).a : worker(tradeId).counted.few),
  problemA: (problemId) => PROBLEM_FOR[problemId] ?? null,
  problemYour: (problemId) => PROBLEM_FOR[problemId] ?? 'لطلبك',
};

export const ar: Texts = {
  brand: 'maalem',
  homeLabel: 'maalem، الصفحة الرئيسية',
  comma: '، ',

  header: {
    home: 'الرئيسية',
    myJobs: 'طلباتي',
    account: 'حسابي',
    signIn: 'تسجيل الدخول',
    becomeMaalem: 'انضمّ كمعلّم',
    maalemMode: 'الانتقال إلى وضع المعلّم',
    back: 'رجوع',
    offersBadge: (n) => count(n, OFFERS),
  },

  home: {
    tagline: 'المعلّم المناسب، بالثمن الذي تقبله.',
    taglineOther: 'Le bon maalem, au prix que vous acceptez.',
    title: 'عن أيّ معلّم تبحث؟',
    subtitle: 'اقترح ثمنك. يجيبك المعلّمون القريبون منك، وأنت تختار.',
    available: (n) => count(n, AVAILABLE),
    noneAvailable: 'لا أحد متاح حاليًا',
    soon: 'متاح قريبًا',
    youAreMaalem: 'هل أنت معلّم؟',
    getJobs: 'احصل على أشغال قريبة منك',
    how: 'كيف يعمل الموقع؟',
    language: 'اختر لغتك',
    languageOther: 'Votre langue',
    activeOpen: (n) => (n ? `${count(n, OFFERS)} لطلبك` : 'تم إرسال طلبك'),
    activeAssigned: (name) => `${keep(name)} في الطريق إليك`,
    activeArrived: (name) => `${keep(name)} في منزلك`,
    activeWorking: (name) => `${keep(name)} يعمل في منزلك`,
    activeFinished: 'انتهى العمل: أكّد الثمن الذي دفعته',
    activePrice: 'ثمن ينتظر ردّك',
    seeJob: 'افتح',
  },

  newJob: {
    step: (n) => `الخطوة ${n} من 2`,
    whatProblem: 'ما هي المشكلة؟',
    otherProblem: 'مشكلة أخرى',
    describe: 'صِف المشكلة',
    describeHint: (left) => `الأحرف المتبقية: ${left}`,
    describeNeeded: 'صِف المشكلة ببضع كلمات.',
    show: 'صوّر المشكلة أو اشرحها',
    photo: 'صورة',
    addPhoto: 'إضافة صورة',
    removePhoto: (n) => `حذف الصورة ${n}`,
    photoAlt: (n) => `صورة المشكلة ${n}`,
    photosMax: (n) => `${count(n, PHOTOS)} على الأكثر.`,
    photoFailed: 'تعذّرت قراءة هذه الصورة. جرّب صورة أخرى.',
    voice: 'رسالة صوتية',
    record: 'تسجيل رسالة صوتية',
    stop: 'إيقاف',
    recording: 'جارٍ التسجيل…',
    listen: 'استماع',
    pause: 'إيقاف مؤقت',
    deleteVoice: 'حذف الرسالة الصوتية',
    voiceMax: 'دقيقة واحدة على الأكثر.',
    micRefused: 'اسمح باستعمال الميكروفون للتسجيل.',
    micMissing: 'متصفّحك لا يستطيع التسجيل.',
    noGas: 'لا نقبل أشغال الغاز.',
    continue: 'متابعة',
    choose: 'اختر المشكلة',
    where: 'أين؟',
    change: 'تغيير',
    placeTitle: 'أين يوجد المنزل؟',
    pickOnMap: 'حدّد المكان على الخريطة',
    placeFirst: 'حدّد أولًا مكان المنزل على الخريطة.',
    useMyPosition: 'استعمال موقعي',
    locating: 'نبحث عن موقعك…',
    positionRefused: 'لم يُسمح بالوصول إلى موقعك. حدّد مكان المنزل على الخريطة.',
    positionFar: 'يبدو أنك خارج المغرب. حدّد مكان المنزل على الخريطة.',
    movePin: 'المس الخريطة لتحديد مكان المنزل.',
    tapTown: 'المس مدينتك على الخريطة، ثم المنزل.',
    mapLabel: 'خريطة موقعك',
    addressNote: 'الشارع، العمارة، الطابق',
    addressNoteHint: 'لا يراه المعلّم إلا بعد أن تختاره.',
    howMuch: 'كم تريد أن تدفع؟',
    unknownPrice: 'لا أعرف الثمن',
    unknownInfo1: (tradeId) => `يقترح ${worker(tradeId).the} أثمنتهم.`,
    unknownInfo2: 'تقارن بين العروض ثم تختار.',
    sendTo: (tradeId, n) => `إرسال إلى ${count(n, worker(tradeId).counted)}`,
    sendPlain: 'إرسال طلبي',
    sending: 'جارٍ الإرسال…',
    nobodyNow: (tradeId) =>
      `لا يوجد ${worker(tradeId).a} متاح قربك حاليًا. سيبقى طلبك مفتوحًا 30 دقيقة.`,
    tradeUnknown: 'هذه الحرفة غير موجودة.',
    draftKept: 'طلبك محفوظ. سجّل الدخول لإرساله.',
  },

  price: {
    minus: 'إنقاص 10 دراهم',
    plus: 'زيادة 10 دراهم',
    label: 'ثمنك بالدرهم',
    valueText: (n) => `${n} درهم`,
    usual: (phrase, low, high) =>
      phrase
        ? `الثمن المعتاد ${phrase}: من ${low} إلى ${high} درهم`
        : `الثمن المعتاد: من ${low} إلى ${high} درهم`,
    dh: 'درهم',
  },

  sent: {
    title: 'تم إرسال طلبك',
    told: (tradeId, n) =>
      `وصل طلبك إلى ${count(n, worker(tradeId).counted)} قربك. ستظهر العروض هنا تلقائيًا.`,
    toldNobody: 'لا يوجد معلّم متاح قربك حاليًا. يبقى طلبك مفتوحًا: سيراه أول معلّم يتفرّغ.',
    yourPrice: 'ثمنك',
    noPrice: 'ثمن مفتوح',
    waiting: 'في انتظار أول عرض',
    timeLeft: 'الوقت المتبقي للاختيار',
    /** Next to an icon or alone in big: the number always stays. */
    minutes: (n) => `${n} ${n >= 3 && n <= 10 ? 'دقائق' : 'دقيقة'}`,
    minutesLong: (n) => count(n, MINUTES),
    edit: 'تعديل',
    cancel: 'إلغاء طلبي',
    offersArrived: (n) => `${wordFor(n, OFFERS)} لطلبك`,
    offersFor: (n, problem) => `${wordFor(n, OFFERS)} ${problem}`,
    compare: 'قارن بينها واختر معلّمك',
    seeOffers: 'شاهد العروض',
    photoOf: 'صورة المشكلة',
    sentAgain: (name) => `${keep(name)} لن يأتي. أعدنا إرسال طلبك بنفس الصورة ونفس الثمن.`,
    maalemCancelled: (name) => `ألغى ${keep(name)} العمل. طلبك مفتوح من جديد. لا يلزمك دفع أي شيء.`,
  },

  noOffer: {
    title: 'لا توجد عروض بعد',
    text: (tradeId, n, minutes) =>
      `وصل طلبك إلى ${count(n, worker(tradeId).counted)} منذ ${count(minutes, MINUTES)}.`,
    below: 'ثمنك أقل من الثمن المعتاد.',
    sendPrice: (n) => `إرسال هذا الثمن: ${n} درهم`,
    alsoCan: 'يمكنك أيضًا',
    addPhoto: 'إضافة صورة',
    addPhotoWhy: 'يردّ المعلّم بسرعة أكبر عندما يرى المشكلة.',
    photoAdded: 'تمت إضافة الصورة.',
  },

  offers: {
    count: (n) => count(n, OFFERS),
    title: (n, problem) => `${count(n, OFFERS)} ${problem}`,
    yourPrice: 'ثمنك:',
    noPrice: 'ثمنك: مفتوح',
    edit: 'تعديل',
    sortBy: 'الترتيب حسب',
    sortPrice: 'الثمن',
    sortEta: 'الوصول',
    sortRating: 'التقييم',
    reviews: (n) => count(n, REVIEWS),
    new: 'جديد',
    visit: 'للزيارة',
    arrivesIn: (n) => `يصل خلال ${count(n, MINUTES)}`,
    fixedWithParts: 'ثمن ثابت، مع قطع الغيار',
    fixedWithoutParts: 'ثمن ثابت، بدون قطع الغيار',
    visitThen: 'ثم ثمن نهائي توافق عليه أو ترفضه',
    accept: 'قبول',
    refuse: 'رفض',
    refuseSure: (name) => `هل ترفض عرض ${keep(name)}؟`,
    refuseText: 'سيختفي من قائمتك، ولن تستطيع قبوله بعد ذلك.',
    refuseYes: 'نعم، رفض',
    refuseNo: 'الاحتفاظ بهذا العرض',
    acceptVisit: (n) => `قبول الزيارة، ${n} درهم`,
    acceptFixed: (n) => `قبول، ${n} درهم`,
    liveNote: 'تظهر العروض الجديدة هنا تلقائيًا.',
    none: 'لا توجد عروض بعد. ستظهر هنا تلقائيًا.',
    cancel: 'إلغاء طلبي',
    timeLeft: 'الوقت المتبقي للاختيار',
    profileOf: (name) => `ملف ${keep(name)}`,
    tradeAt: (trade, area) => `${trade} في ${keep(area)}`,
    ratingOf: 'من',
    jobsDone: 'أشغال منجزة',
    toArrive: 'للوصول',
    clientReviews: 'آراء الزبناء',
    noReviews: 'لا توجد تعليقات بعد.',
    stars: (n) => `${n} من 5`,
    choose: 'اختر عرضًا لترى المعلّم.',
    taken: (name) => `أخذ ${keep(name)} عملًا آخر للتوّ.`,
    takenWhat: 'اختر عرضًا آخر. لا يلزمك دفع أي شيء.',
    priceChanged: 'تغيّر الثمن. انظر إلى الثمن الجديد قبل القبول.',
  },

  priceEdit: {
    title: 'تغيير ثمنك',
    left: (n) => `ما زال بإمكانك تغييره ${count(n, TIMES)}.`,
    save: (n) => `إرسال هذا الثمن: ${n} درهم`,
    close: 'إغلاق',
  },

  job: {
    arrivesIn: (name) => `يصل ${keep(name)} خلال`,
    arrivingNow: (name) => `${keep(name)} على وشك الوصول`,
    call: (name) => `اتصل بـ${keep(name)}`,
    steps: ['في الطريق', 'وصل', 'العمل', 'انتهى'],
    stepsLabel: 'مراحل العمل',
    visitAccepted: (n) => `الزيارة مقبولة: ${n} درهم`,
    visitExplain: (name) =>
      `يعاين ${keep(name)} المشكلة، ثم يرسل الثمن النهائي. أنت تقبله أو ترفضه.`,
    fixedAccepted: (n) => `الثمن مقبول: ${n} درهم`,
    fixedExplain: (name, parts) =>
      parts
        ? `يُحضر ${keep(name)} قطع الغيار. لا يتغيّر الثمن دون موافقتك.`
        : 'قطع الغيار غير محتسبة. لا يتغيّر الثمن دون موافقتك.',
    share: 'مشاركة',
    shareText: (name, trade, time) =>
      `${name}، ${trade}، يصل إلى منزلي حوالي الساعة ${time}. (maalem)`,
    shared: 'تم نسخ الرابط.',
    problem: 'مشكلة',
    cancelWork: 'إلغاء هذا العمل',
    markArrived: (name) => `وصل ${keep(name)}`,
    markFinished: 'انتهى العمل',
    finishSure: (name) => `هل أنهى ${keep(name)} العمل؟`,
    finishSureText: 'بعد ذلك تكتب المبلغ الذي دفعته وتعطي تقييمًا.',
    finishYes: 'نعم، انتهى',
    finishNo: 'ليس بعد',
    hereTitle: (name) => `${keep(name)} في منزلك`,
    hereText: (name) => `يعاين ${keep(name)} المشكلة. سيظهر ثمنه النهائي هنا.`,
    hereAgreedText: (name) => `اتفقتما على الثمن. يستطيع ${keep(name)} أن يبدأ العمل.`,
    workingTitle: (name) => `${keep(name)} يعمل`,
    workingText: (n) => `الثمن مقبول: ${n} درهم. لا يتغيّر الثمن دون موافقتك.`,
    late: (name, n) => `تأخّر ${keep(name)} ${count(n, MINUTES)}`,
    lateText: (time, trade) =>
      `كان عليه أن يصل على الساعة ${time}. يمكنك الانتظار أو البحث عن ${trade} آخر. لا يلزمك دفع أي شيء.`,
    searchOther: (trade) => `البحث عن ${trade} آخر`,
    searchOtherNote: (name) =>
      `سيُعاد إرسال طلبك بنفس الصورة ونفس الثمن. لن يستطيع ${keep(name)} الردّ عليه.`,
    mapLabel: 'الخريطة: منزلك والمعلّم',
  },

  finalPrice: {
    title: 'هل تقبل الثمن النهائي؟',
    changeTitle: 'هل تقبل الثمن الجديد؟',
    withParts: 'مع قطع الغيار',
    withoutParts: 'بدون قطع الغيار',
    visitIncluded: (n) => `يشمل ثمن الزيارة (${n} درهم)`,
    oldPrice: (n) => `قبل: ${n} درهم`,
    noWorkWithout: 'لا عمل دون موافقتك.',
    accept: (n) => `قبول ${n} درهم`,
    refuseVisit: (n) => `الرفض ودفع الزيارة، ${n} درهم`,
    refuseKeep: (n) => `الرفض والإبقاء على ${n} درهم`,
    refused: 'لقد رفضت. ادفع ثمن الزيارة للمعلّم.',
  },

  finish: {
    header: 'انتهى العمل',
    howMuch: 'كم دفعت؟',
    amountLabel: 'المبلغ المدفوع بالدرهم',
    same: 'هذا هو الثمن الذي قبلته.',
    more: (n) => `هذا أكثر من الثمن المقبول (${n} درهم).`,
    less: (n) => `هذا أقل من الثمن المقبول (${n} درهم).`,
    how: (name) => `كيف كان عمل ${keep(name)}؟`,
    starsLabel: 'تقييمك',
    star: (n) => count(n, STARS),
    comment: 'كلمة للزبناء الآخرين',
    confirm: 'تأكيد وإنهاء',
    rate: 'إرسال تقييمي',
    amountNeeded: 'اكتب المبلغ الذي دفعته.',
  },

  closed: {
    title: 'انتهى العمل',
    titleVisit: 'انتهت الزيارة',
    visitOnly: 'الزيارة المدفوعة',
    paid: 'المبلغ المدفوع',
    by: (name) => `مع ${keep(name)}`,
    rateTitle: (name) => `قيّم ${keep(name)}`,
    rateUntil: 'يمكنك التقييم خلال 3 أيام.',
    yourRating: 'تقييمك',
    thanks: 'شكرًا على تقييمك.',
    newJob: 'طلب جديد',
  },

  ended: {
    cancelled: 'لقد ألغيت هذا الطلب.',
    cancelledByMaalem: 'ألغى المعلّم هذا العمل. لا يلزمك دفع أي شيء.',
    expired: 'لم يتم اختيار أي معلّم خلال 30 دقيقة. أُغلق طلبك.',
    sendAgain: 'إرسال من جديد',
    home: 'العودة إلى الرئيسية',
  },

  cancel: {
    title: 'إلغاء هذا العمل؟',
    titleOpen: 'إلغاء طلبك؟',
    why: 'لماذا؟',
    reasons: ['المعلّم متأخّر', 'وجدت شخصًا آخر', 'لم أعد بحاجة إليه', 'الثمن لا يناسبني'],
    other: 'سبب آخر',
    otherLabel: 'سببك',
    reasonNeeded: 'اختر سببًا.',
    confirm: 'نعم، ألغِه',
    keep: 'لا، احتفظ به',
    openText: 'لن يرى المعلّمون طلبك بعد الآن.',
  },

  problem: {
    title: 'مشكلة؟',
    late: 'المعلّم متأخّر',
    lateNotYet: (n) => `يمكنك البحث عن معلّم آخر بعد تأخّر ${count(n, MINUTES)}.`,
    call: 'اتصل بالمعلّم',
    cancel: 'إلغاء هذا العمل',
    close: 'إغلاق',
  },

  errors: {
    job_already_open: 'لديك طلب مفتوح بالفعل.',
    trade_closed: 'هذه الحرفة غير متاحة بعد.',
    outside_area: 'نعمل حاليًا في المغرب فقط.',
    offer_gone: 'هذا العرض لم يعد متاحًا. اختر عرضًا آخر.',
    price_changed: 'تغيّر الثمن. انظر إلى الثمن الجديد قبل القبول.',
    job_gone: 'طلبك لم يعد مفتوحًا.',
    price_limit: 'لقد غيّرت ثمنك 3 مرّات بالفعل.',
    too_late: 'لم يعد بإمكانك إلغاء هذا العمل.',
    not_late: 'لم يتأخّر المعلّم 20 دقيقة بعد.',
    price_gone: 'هذا الثمن لم يعد صالحًا.',
    price_waiting: 'أجب أولًا على الثمن النهائي للمعلّم.',
    already_rated: 'لقد قيّمت هذا العمل بالفعل.',
    rating_closed: 'انتهت مدّة التقييم.',
    cannot_rate: 'لا يمكنك تقييم هذا العمل.',
    reason_needed: 'اختر سببًا.',
    bad_price: 'يجب أن يكون الثمن بين 20 و1000 درهم.',
    description_needed: 'صِف المشكلة ببضع كلمات.',
    file_too_big: 'هذا الملف كبير جدًا.',
    bad_file: 'تعذّرت قراءة هذا الملف.',
    too_many_media: '3 صور ورسالة صوتية واحدة على الأكثر.',
    not_signed_in: 'سجّل الدخول للمتابعة.',
    not_found: 'هذه الصفحة غير موجودة.',
    too_many: 'أنت تسرع كثيرًا. انتظر قليلًا ثم أعد المحاولة.',
    too_many_jobs: 'أرسلت طلبات كثيرة. أعد المحاولة بعد ساعة.',
    too_many_uploads: 'أرسلت ملفات كثيرة. أعد المحاولة بعد ساعة.',
    network: 'انقطع الاتصال. نعيد المحاولة.',
    generic: 'حدث خطأ. أعد المحاولة.',
    seeMyJob: 'شاهد طلبي',
  },

  page: {
    loading: 'جارٍ التحميل…',
    error: 'تعذّر عرض الصفحة.',
    retry: 'إعادة المحاولة',
    offline: 'انقطع الاتصال. نعيد المحاولة.',
    notFound: 'هذه الصفحة غير موجودة.',
    home: 'العودة إلى الرئيسية',
  },

  soon: {
    title: 'قريبًا',
    text: 'هذه الصفحة ستتوفّر قريبًا.',
  },

  login: {
    title: 'سجّل الدخول',
    intro: 'حساب واحد لطلب معلّم ومتابعة أعمالك.',
    google: 'المتابعة بحساب غوغل',
    or: 'أو',
    registerTitle: 'أنشئ حسابك',
    email: 'البريد الإلكتروني',
    emailError: 'اكتب بريدًا إلكترونيًا صحيحًا.',
    password: 'كلمة المرور',
    passwordError: 'اكتب كلمة المرور.',
    passwordRule: '8 أحرف على الأقل.',
    signIn: 'تسجيل الدخول',
    register: 'إنشاء حساب',
    noAccount: 'ليس لديك حساب؟',
    haveAccount: 'لديك حساب؟',
    wrong: 'البريد الإلكتروني أو كلمة المرور غير صحيحة.',
    taken: 'لهذا البريد حساب من قبل. سجّل الدخول، أو تابع بحساب غوغل.',
    refused: 'تحقّق من بريدك وكلمة مرورك.',
    tooMany: 'محاولات كثيرة. أعد المحاولة بعد 15 دقيقة.',
    failed: 'لم يكتمل تسجيل الدخول. أعد المحاولة.',
    draft: 'طلبك',
    draftPhotos: (n) => count(n, PHOTOS),
    draftVoice: 'رسالة صوتية',
    noPrice: 'ثمن مفتوح',
    afterLogin: 'سيُرسَل مباشرة بعد تسجيل الدخول.',
    errors: {
      email_conflict: 'لعنوان غوغل هذا حساب من قبل. سجّل الدخول بكلمة المرور.',
      identity: 'لم يتمكّن غوغل من التحقّق من حسابك. أعد المحاولة.',
      oauth: 'لم يكتمل الدخول بحساب غوغل. أعد المحاولة.',
    },
  },

  welcome: {
    step: 'الخطوة الأخيرة',
    title: 'كيف نتواصل معك؟',
    intro: 'سيحتاج المعلّم الذي تختاره إلى اسمك ورقم هاتفك.',
    connectedAs: 'أنت متّصل بـ',
    name: 'الاسم الكامل',
    nameError: 'اكتب اسمك.',
    phone: 'رقم الهاتف',
    phoneError: 'اكتب رقمًا مغربيًا، مثل \u20666\u00a012\u00a034\u00a056\u00a078\u2069.',
    language: 'لغتك',
    save: 'حفظ ومتابعة',
    saving: 'جارٍ الحفظ…',
    refused: 'تحقّق من اسمك ورقم هاتفك.',
    failed: 'لم يُحفظ ملفّك. أعد المحاولة.',
  },

  account: {
    now: 'جارٍ الآن',
    cancelled: 'مُلغى',
    expired: 'انتهت مدّته',
    noJobs: 'ليس لديك أعمال بعد.',
    findMaalem: 'ابحث عن معلّم',
    seeAll: 'عرض كل طلباتي',
    job: 'العمل',
    maalem: 'المعلّم',
    date: 'التاريخ',
    paid: 'الثمن المدفوع',
    settings: 'الإعدادات',
    edit: 'تعديل معلوماتي',
    save: 'حفظ',
    close: 'إغلاق',
    language: 'اللغة',
    signOut: 'تسجيل الخروج',
    signOutFailed: 'تعذّر تسجيل الخروج. أعد المحاولة.',
  },

  map: {
    credit: '© OpenStreetMap',
    home: 'منزلك',
    maalem: 'المعلّم',
    zoomIn: 'تكبير الخريطة',
    zoomOut: 'تصغير الخريطة',
    keys: 'الأسهم: تحريك الخريطة. + و −: التكبير والتصغير. مفتاح الإدخال: وضع المنزل في الوسط.',
  },

  titles: {
    home: 'maalem',
    newJob: 'طلب جديد · maalem',
    offers: 'العروض · maalem',
    job: 'طلبي · maalem',
    login: 'تسجيل الدخول · maalem',
    register: 'إنشاء حساب · maalem',
    welcome: 'ملفّك · maalem',
    account: 'حسابي · maalem',
    maalemProfile: 'معلّم · maalem',
    maalemSpace: 'فضاء المعلّم · maalem',
  },
};

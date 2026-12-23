// Every French text of the user part. texts/ar.ts has the same keys in Arabic.
// Pages read them through texts/texts.ts, in the language the user chose.

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

/** "plombier" → "plombiers", for "Envoyer à 12 plombiers". */
const tradeWorkers: Record<string, [string, string]> = {
  plumber: ['plombier', 'plombiers'],
  electrician: ['électricien', 'électriciens'],
  carpenter: ['menuisier', 'menuisiers'],
  mechanic: ['mécanicien', 'mécaniciens'],
};

export function workers(tradeId: string, n: number): string {
  const [one, many] = tradeWorkers[tradeId] ?? ['maalem', 'maalems'];
  return plural(n, one, many);
}

/** Short words for each problem: "Prix habituel pour une fuite", "3 offres pour votre fuite d’eau". */
const problemWords: Record<string, { a: string; your: string }> = {
  leak: { a: 'une fuite', your: 'votre fuite d’eau' },
  drain: { a: 'une évacuation bouchée', your: 'votre évacuation bouchée' },
  tap_toilet: { a: 'un robinet ou des toilettes', your: 'votre robinet ou vos toilettes' },
  water_heater: { a: 'un chauffe-eau', your: 'votre chauffe-eau' },
  no_power: { a: 'une coupure de courant', your: 'votre coupure de courant' },
  breaker: { a: 'un disjoncteur qui saute', your: 'votre disjoncteur' },
  socket_switch: { a: 'une prise ou un interrupteur', your: 'votre prise ou votre interrupteur' },
  lamp: { a: 'une lampe', your: 'votre lampe' },
  door: { a: 'une porte', your: 'votre porte' },
  window: { a: 'une fenêtre', your: 'votre fenêtre' },
  cupboard: { a: 'un placard', your: 'votre placard' },
  broken_furniture: { a: 'un meuble cassé', your: 'votre meuble cassé' },
};

export function problemA(problemId: string): string | null {
  return problemWords[problemId]?.a ?? null;
}

export function problemYour(problemId: string): string {
  return problemWords[problemId]?.your ?? 'votre demande';
}

export const fr = {
  brand: 'maalem',
  homeLabel: 'maalem, accueil',
  /** Between two names: "Fuite d’eau, Dakhla". */
  comma: ', ',

  header: {
    home: 'Accueil',
    myJobs: 'Mes travaux',
    account: 'Mon compte',
    signIn: 'Se connecter',
    becomeMaalem: 'Devenir maalem',
    maalemMode: 'Passer en mode maalem',
    back: 'Retour',
    offersBadge: (n: number) => `${n} ${plural(n, 'offre', 'offres')}`,
  },

  home: {
    tagline: 'Le bon maalem, au prix que vous acceptez.',
    /** The same sentence in the other language, shown under it on a computer. */
    taglineOther: 'المعلّم المناسب، بالثمن الذي تقبله.',
    title: 'Quel maalem cherchez-vous\u00a0?',
    subtitle: 'Dites votre prix. Les maalems proches répondent, et vous choisissez.',
    available: (n: number) => `${n} ${plural(n, 'disponible', 'disponibles')}`,
    noneAvailable: 'Personne pour le moment',
    soon: 'Bientôt disponible',
    youAreMaalem: 'Vous êtes maalem\u00a0?',
    getJobs: 'Recevez des travaux près de vous',
    how: 'Comment ça marche\u00a0?',
    language: 'Votre langue',
    languageOther: 'اختر لغتك',
    activeOpen: (n: number) =>
      n ? `${n} ${plural(n, 'offre', 'offres')} pour votre demande` : 'Votre demande est envoyée',
    activeAssigned: (name: string) => `${name} arrive`,
    activeArrived: (name: string) => `${name} est chez vous`,
    activeWorking: (name: string) => `${name} travaille chez vous`,
    activeFinished: 'Travail terminé\u00a0: confirmez le prix payé',
    activePrice: 'Un prix vous attend',
    seeJob: 'Voir',
  },

  newJob: {
    step: (n: number) => `Étape ${n} sur 2`,
    whatProblem: 'Quel est le problème\u00a0?',
    otherProblem: 'Autre problème',
    describe: 'Décrivez le problème',
    describeHint: (left: number) => `${left} ${plural(left, 'caractère', 'caractères')} restants`,
    describeNeeded: 'Décrivez le problème en quelques mots.',
    show: 'Montrez ou expliquez',
    photo: 'Photo',
    addPhoto: 'Ajouter une photo',
    removePhoto: (n: number) => `Retirer la photo ${n}`,
    photoAlt: (n: number) => `Photo ${n} du problème`,
    photosMax: (n: number) => `${n} photos au plus.`,
    photoFailed: 'Cette photo ne peut pas être lue. Essayez une autre.',
    voice: 'Message vocal',
    record: 'Enregistrer un message vocal',
    stop: 'Arrêter',
    recording: 'Enregistrement…',
    listen: 'Écouter',
    pause: 'Pause',
    deleteVoice: 'Supprimer le message vocal',
    voiceMax: 'Une minute au plus.',
    micRefused: 'Autorisez le micro pour enregistrer.',
    micMissing: 'Votre navigateur ne peut pas enregistrer.',
    noGas: 'Nous ne prenons pas les travaux de gaz.',
    continue: 'Continuer',
    choose: 'Choisissez le problème',
    where: 'Où\u00a0?',
    change: 'Changer',
    placeTitle: 'Où est la maison\u00a0?',
    pickOnMap: 'Choisir sur la carte',
    placeFirst: 'Placez d’abord la maison sur la carte.',
    useMyPosition: 'Utiliser ma position',
    locating: 'On cherche votre position…',
    positionRefused: 'Position refusée. Placez la maison sur la carte.',
    positionFar: 'Vous semblez hors du Maroc. Placez la maison sur la carte.',
    movePin: 'Touchez la carte pour placer la maison.',
    tapTown: 'Touchez votre ville sur la carte, puis la maison.',
    mapLabel: 'Carte de votre position',
    addressNote: 'Rue, immeuble, étage',
    addressNoteHint: 'Le maalem le voit seulement quand vous l’avez choisi.',
    howMuch: 'Combien voulez-vous payer\u00a0?',
    unknownPrice: 'Je ne connais pas le prix',
    unknownInfo1: (tradeId: string) => `Les ${workers(tradeId, 2)} proposent leur prix.`,
    unknownInfo2: 'Vous comparez les offres et vous choisissez.',
    sendTo: (tradeId: string, n: number) => `Envoyer à ${n} ${workers(tradeId, n)}`,
    sendPlain: 'Envoyer ma demande',
    sending: 'Envoi…',
    nobodyNow: (tradeId: string) =>
      `Aucun ${workers(tradeId, 1)} libre près de vous pour le moment. Votre demande attendra 30 minutes.`,
    tradeUnknown: 'Ce métier n’existe pas.',
    draftKept: 'Votre demande est gardée. Connectez-vous pour l’envoyer.',
  },

  price: {
    minus: 'Baisser de 10 dirhams',
    plus: 'Monter de 10 dirhams',
    label: 'Votre prix en dirhams',
    valueText: (n: number) => `${n} dirhams`,
    usual: (phrase: string | null, low: number, high: number) =>
      phrase
        ? `Prix habituel pour ${phrase}\u00a0: ${low} à ${high} DH`
        : `Prix habituel\u00a0: ${low} à ${high} DH`,
    dh: 'DH',
  },

  sent: {
    title: 'Votre demande est envoyée',
    told: (tradeId: string, n: number) =>
      `${n} ${workers(tradeId, n)} près de vous la ${plural(n, 'reçoit', 'reçoivent')}. Leurs offres s’affichent ici toutes seules.`,
    toldNobody:
      'Aucun maalem n’est libre près de vous pour le moment. Votre demande reste ouverte\u00a0: un maalem qui se libère la verra.',
    yourPrice: 'Votre prix',
    noPrice: 'Prix libre',
    waiting: 'On attend la première offre',
    timeLeft: 'Temps pour choisir',
    /** Short, next to a big number or a timer. */
    minutes: (n: number) => `${n} min`,
    /** Whole, for screen readers. */
    minutesLong: (n: number) => `${n} ${plural(n, 'minute', 'minutes')}`,
    edit: 'Modifier',
    cancel: 'Annuler ma demande',
    offersArrived: (n: number) => `${plural(n, 'offre', 'offres')} pour votre demande`,
    offersFor: (n: number, problem: string) => `${plural(n, 'offre', 'offres')} pour ${problem}`,
    compare: 'Comparez-les et choisissez votre maalem',
    seeOffers: 'Voir les offres',
    photoOf: 'Photo du problème',
    sentAgain: (name: string) =>
      `${name} ne vient plus. Votre demande repart avec la même photo et le même prix.`,
    maalemCancelled: (name: string) =>
      `${name} a annulé. Votre demande est de nouveau ouverte. Vous n’avez rien à payer.`,
  },

  noOffer: {
    title: 'Pas encore d’offre',
    text: (tradeId: string, n: number, minutes: number) =>
      `${n} ${workers(tradeId, n)} ont reçu votre demande il y a ${minutes} minutes.`,
    below: 'Votre prix est sous le prix habituel.',
    sendPrice: (n: number) => `Envoyer ce prix\u00a0: ${n} DH`,
    alsoCan: 'Vous pouvez aussi',
    addPhoto: 'Ajouter une photo',
    addPhotoWhy: 'Un maalem répond plus vite s’il voit le problème.',
    photoAdded: 'Photo ajoutée.',
  },

  offers: {
    count: (n: number) => `${n} ${plural(n, 'offre', 'offres')}`,
    title: (n: number, problem: string) => `${n} ${plural(n, 'offre', 'offres')} pour ${problem}`,
    yourPrice: 'Votre prix\u00a0:',
    noPrice: 'Votre prix\u00a0: libre',
    edit: 'Modifier',
    sortBy: 'Trier par',
    sortPrice: 'Prix',
    sortEta: 'Arrivée',
    sortRating: 'Note',
    reviews: (n: number) => `${n} avis`,
    new: 'Nouveau',
    visit: 'la visite',
    arrivesIn: (n: number) => `Arrive en ${n} min`,
    fixedWithParts: 'Prix fixe, avec les pièces',
    fixedWithoutParts: 'Prix fixe, sans les pièces',
    visitThen: 'Puis un prix final à accepter',
    accept: 'Accepter',
    refuse: 'Refuser',
    refuseSure: (name: string) => `Refuser l’offre de ${name}\u00a0?`,
    refuseText: 'Elle disparaît de votre liste, et vous ne pourrez plus l’accepter.',
    refuseYes: 'Oui, refuser',
    refuseNo: 'Garder cette offre',
    acceptVisit: (n: number) => `Accepter la visite, ${n} DH`,
    acceptFixed: (n: number) => `Accepter, ${n} DH`,
    liveNote: 'Les nouvelles offres s’affichent ici toutes seules.',
    none: 'Pas encore d’offre. Elles s’affichent ici toutes seules.',
    cancel: 'Annuler ma demande',
    timeLeft: 'Temps pour choisir',
    profileOf: (name: string) => `Profil de ${name}`,
    tradeAt: (trade: string, area: string) => `${trade} à ${area}`,
    ratingOf: 'sur',
    jobsDone: 'travaux faits',
    toArrive: 'pour arriver',
    clientReviews: 'Avis des clients',
    noReviews: 'Pas encore de commentaires.',
    stars: (n: number) => `${n} sur 5`,
    choose: 'Choisissez une offre pour voir le maalem.',
    taken: (name: string) => `${name} vient de prendre un autre travail.`,
    takenWhat: 'Choisissez une autre offre. Vous n’avez rien à payer.',
    priceChanged: 'Le prix a changé. Regardez le nouveau prix avant d’accepter.',
  },

  priceEdit: {
    title: 'Changer votre prix',
    left: (n: number) => `Vous pouvez encore changer ${n} ${plural(n, 'fois', 'fois')}.`,
    save: (n: number) => `Envoyer ce prix\u00a0: ${n} DH`,
    close: 'Fermer',
  },

  job: {
    arrivesIn: (name: string) => `${name} arrive dans`,
    arrivingNow: (name: string) => `${name} arrive`,
    call: (name: string) => `Appeler ${name}`,
    steps: ['En route', 'Sur place', 'Travail', 'Terminé'],
    stepsLabel: 'Où en est le travail',
    visitAccepted: (n: number) => `Visite acceptée\u00a0: ${n} DH`,
    visitExplain: (name: string) =>
      `${name} regarde le problème, puis il envoie le prix final. Vous acceptez ou vous refusez.`,
    fixedAccepted: (n: number) => `Prix accepté\u00a0: ${n} DH`,
    fixedExplain: (name: string, parts: boolean) =>
      parts
        ? `${name} apporte les pièces. Le prix ne change pas sans votre accord.`
        : `Les pièces ne sont pas comprises. Le prix ne change pas sans votre accord.`,
    share: 'Partager',
    shareText: (name: string, trade: string, time: string) =>
      `${name}, ${trade}, arrive chez moi vers ${time}. (maalem)`,
    shared: 'Lien copié.',
    problem: 'Problème',
    cancelWork: 'Annuler ce travail',
    markArrived: (name: string) => `${name} est arrivé`,
    markFinished: 'Le travail est terminé',
    finishSure: (name: string) => `${name} a fini le travail\u00a0?`,
    finishSureText: 'Ensuite, vous dites combien vous avez payé et vous donnez une note.',
    finishYes: 'Oui, c’est terminé',
    finishNo: 'Pas encore',
    hereTitle: (name: string) => `${name} est chez vous`,
    hereText: (name: string) => `${name} regarde le problème. Son prix final s’affiche ici.`,
    hereAgreedText: (name: string) =>
      `Vous êtes d’accord sur le prix. ${name} peut commencer le travail.`,
    workingTitle: (name: string) => `${name} travaille`,
    workingText: (n: number) =>
      `Prix accepté\u00a0: ${n} DH. Le prix ne change pas sans votre accord.`,
    late: (name: string, n: number) => `${name} a ${n} minutes de retard`,
    lateText: (time: string, trade: string) =>
      `Il devait arriver à ${time}. Vous pouvez attendre ou chercher un autre ${trade}. Vous n’avez rien à payer.`,
    searchOther: (trade: string) => `Chercher un autre ${trade}`,
    searchOtherNote: (name: string) =>
      `Votre demande repart avec la même photo et le même prix. ${name} ne peut plus y répondre.`,
    mapLabel: 'Carte\u00a0: votre maison et le maalem',
  },

  finalPrice: {
    title: 'Acceptez-vous le prix final\u00a0?',
    changeTitle: 'Acceptez-vous le nouveau prix\u00a0?',
    withParts: 'Avec les pièces',
    withoutParts: 'Sans les pièces',
    visitIncluded: (n: number) => `La visite de ${n} DH est comprise`,
    oldPrice: (n: number) => `Avant\u00a0: ${n} DH`,
    noWorkWithout: 'Pas de travail sans votre accord.',
    accept: (n: number) => `Accepter ${n} DH`,
    refuseVisit: (n: number) => `Refuser et payer la visite, ${n} DH`,
    refuseKeep: (n: number) => `Refuser et garder ${n} DH`,
    refused: 'Vous avez refusé. Payez la visite au maalem.',
  },

  finish: {
    header: 'Travail terminé',
    howMuch: 'Combien avez-vous payé\u00a0?',
    amountLabel: 'Montant payé en dirhams',
    same: 'C’est le prix que vous avez accepté.',
    more: (n: number) => `C’est plus que le prix accepté (${n} DH).`,
    less: (n: number) => `C’est moins que le prix accepté (${n} DH).`,
    how: (name: string) => `Comment était le travail de ${name}\u00a0?`,
    starsLabel: 'Votre note',
    star: (n: number) => `${n} ${plural(n, 'étoile', 'étoiles')}`,
    comment: 'Un mot pour les autres clients',
    confirm: 'Confirmer et terminer',
    rate: 'Envoyer ma note',
    amountNeeded: 'Écrivez le montant payé.',
  },

  closed: {
    title: 'Travail terminé',
    titleVisit: 'Visite terminée',
    visitOnly: 'Visite payée',
    paid: 'Payé',
    by: (name: string) => `Avec ${name}`,
    rateTitle: (name: string) => `Notez ${name}`,
    rateUntil: 'Vous pouvez noter pendant 3 jours.',
    yourRating: 'Votre note',
    thanks: 'Merci pour votre note.',
    newJob: 'Nouvelle demande',
  },

  ended: {
    cancelled: 'Vous avez annulé cette demande.',
    cancelledByMaalem: 'Le maalem a annulé ce travail. Vous n’avez rien à payer.',
    expired: 'Personne n’a été choisi en 30 minutes. Votre demande est fermée.',
    sendAgain: 'Envoyer à nouveau',
    home: 'Retour à l’accueil',
  },

  cancel: {
    title: 'Annuler ce travail\u00a0?',
    titleOpen: 'Annuler votre demande\u00a0?',
    why: 'Pourquoi\u00a0?',
    reasons: [
      'Le maalem est en retard',
      'J’ai trouvé quelqu’un d’autre',
      'Je n’ai plus besoin',
      'Le prix ne me va pas',
    ],
    other: 'Autre raison',
    otherLabel: 'Votre raison',
    reasonNeeded: 'Choisissez une raison.',
    confirm: 'Oui, annuler',
    keep: 'Non, garder',
    openText: 'Les maalems ne verront plus votre demande.',
  },

  problem: {
    title: 'Un problème\u00a0?',
    late: 'Le maalem est en retard',
    lateNotYet: (n: number) =>
      `Vous pourrez chercher un autre maalem après ${n} minutes de retard.`,
    call: 'Appelez le maalem',
    cancel: 'Annuler ce travail',
    close: 'Fermer',
  },

  errors: {
    job_already_open: 'Vous avez déjà une demande ouverte.',
    trade_closed: 'Ce métier n’est pas encore ouvert.',
    outside_area: 'Pour le moment, nous travaillons seulement au Maroc.',
    offer_gone: 'Cette offre n’est plus disponible. Choisissez-en une autre.',
    price_changed: 'Le prix a changé. Regardez le nouveau prix avant d’accepter.',
    job_gone: 'Votre demande n’est plus ouverte.',
    price_limit: 'Vous avez déjà changé votre prix 3 fois.',
    too_late: 'Vous ne pouvez plus annuler ce travail.',
    not_late: 'Le maalem n’a pas encore 20 minutes de retard.',
    price_gone: 'Ce prix n’est plus valable.',
    price_waiting: 'Répondez d’abord au prix final du maalem.',
    already_rated: 'Vous avez déjà noté ce travail.',
    rating_closed: 'Le temps pour noter est passé.',
    cannot_rate: 'Vous ne pouvez pas noter ce travail.',
    reason_needed: 'Choisissez une raison.',
    bad_price: 'Le prix doit être entre 20 et 1 000 DH.',
    description_needed: 'Décrivez le problème en quelques mots.',
    file_too_big: 'Ce fichier est trop gros.',
    bad_file: 'Ce fichier ne peut pas être lu.',
    too_many_media: '3 photos et un message vocal au plus.',
    not_signed_in: 'Connectez-vous pour continuer.',
    not_found: 'Cette page n’existe pas.',
    too_many: 'Vous allez trop vite. Attendez un peu, puis réessayez.',
    too_many_jobs: 'Vous avez envoyé trop de demandes. Réessayez dans une heure.',
    too_many_uploads: 'Vous avez envoyé trop de fichiers. Réessayez dans une heure.',
    network: 'Connexion perdue. On réessaie.',
    generic: 'Un problème est arrivé. Réessayez.',
    seeMyJob: 'Voir ma demande',
  },

  page: {
    loading: 'Chargement…',
    error: 'La page ne peut pas s’afficher.',
    retry: 'Réessayer',
    offline: 'Connexion perdue. On réessaie.',
    notFound: 'Cette page n’existe pas.',
    home: 'Retour à l’accueil',
  },

  soon: {
    title: 'Bientôt',
    text: 'Cette page arrive bientôt.',
  },

  login: {
    title: 'Connectez-vous',
    intro: 'Un seul compte pour demander un maalem et suivre vos travaux.',
    google: 'Continuer avec Google',
    or: 'ou',
    registerTitle: 'Créez votre compte',
    email: 'Adresse e-mail',
    emailError: 'Écrivez une adresse e-mail, par exemple nom@exemple.com.',
    password: 'Mot de passe',
    passwordError: 'Écrivez votre mot de passe.',
    passwordRule: 'Au moins 8 caractères.',
    signIn: 'Se connecter',
    register: 'Créer un compte',
    noAccount: 'Pas encore de compte\u00a0?',
    haveAccount: 'Déjà un compte\u00a0?',
    wrong: 'E-mail ou mot de passe incorrect.',
    taken: 'Cette adresse a déjà un compte. Connectez-vous, ou continuez avec Google.',
    refused: 'Vérifiez votre adresse et votre mot de passe.',
    tooMany: 'Trop d’essais. Réessayez dans 15 minutes.',
    failed: 'La connexion n’a pas abouti. Réessayez.',
    draft: 'Votre demande',
    draftPhotos: (n: number) => `${n} ${plural(n, 'photo', 'photos')}`,
    draftVoice: 'message vocal',
    noPrice: 'prix libre',
    afterLogin: 'Elle part juste après la connexion.',
    errors: {
      email_conflict:
        'Cette adresse Google a déjà un compte. Connectez-vous avec votre mot de passe.',
      identity: 'Google n’a pas pu vérifier votre compte. Réessayez.',
      oauth: 'La connexion avec Google n’a pas abouti. Réessayez.',
    },
  },

  welcome: {
    step: 'Dernière étape',
    title: 'Comment vous joindre\u00a0?',
    intro: 'Le maalem que vous choisissez aura besoin de votre nom et de votre numéro.',
    connectedAs: 'Vous êtes connecté avec',
    name: 'Nom complet',
    nameError: 'Écrivez votre nom.',
    phone: 'Numéro de téléphone',
    phoneError:
      'Écrivez un numéro marocain, par exemple \u20666\u00a012\u00a034\u00a056\u00a078\u2069.',
    language: 'Votre langue',
    save: 'Enregistrer et continuer',
    saving: 'Enregistrement…',
    refused: 'Vérifiez votre nom et votre numéro.',
    failed: 'Votre profil n’a pas été enregistré. Réessayez.',
  },

  account: {
    now: 'En cours',
    cancelled: 'Annulée',
    expired: 'Expirée',
    noJobs: 'Vous n’avez pas encore de travaux.',
    findMaalem: 'Trouver un maalem',
    seeAll: 'Voir tous mes travaux',
    job: 'Travail',
    maalem: 'Maalem',
    date: 'Date',
    paid: 'Prix payé',
    settings: 'Réglages',
    edit: 'Modifier mes informations',
    save: 'Enregistrer',
    close: 'Fermer',
    language: 'Langue',
    signOut: 'Se déconnecter',
    signOutFailed: 'La déconnexion a échoué. Réessayez.',
  },

  map: {
    credit: '© OpenStreetMap',
    home: 'Votre maison',
    maalem: 'Le maalem',
    zoomIn: 'Agrandir la carte',
    zoomOut: 'Réduire la carte',
    keys: 'Flèches\u00a0: bouger la carte. + et −\u00a0: zoomer. Entrée\u00a0: placer la maison au centre.',
  },

  /** Titles of the browser tab, by the `title` of each route (app.routes.ts). */
  titles: {
    home: 'maalem',
    newJob: 'Nouvelle demande · maalem',
    offers: 'Offres · maalem',
    job: 'Ma demande · maalem',
    login: 'Se connecter · maalem',
    register: 'Créer un compte · maalem',
    welcome: 'Votre profil · maalem',
    account: 'Mon compte · maalem',
    maalemProfile: 'Maalem · maalem',
    maalemSpace: 'Espace maalem · maalem',
  },
} as const;

/** Words that change with a number or a problem (see `Words` in texts.ts). */
export const frWords = { workers, problemA, problemYour };

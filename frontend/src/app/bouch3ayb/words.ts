import { Language, language } from '../texts/texts';

interface Words {
  name: string;
  role: string;
  open: string;
  hint: string;
  tape: string;
  close: string;
  log: string;
  welcome: string;
  /** The four first buttons: [name, question it sends]. */
  water: [string, string];
  power: [string, string];
  wood: [string, string];
  price: [string, string];
  first: string[];
  source: string;
  thinking: string;
  message: string;
  write: string;
  send: string;
  failed: string;
  tooMany: string;
}

const WORDS: Record<Language, Words> = {
  fr: {
    name: 'Bouch3ayb',
    role: 'Assistant automatique',
    open: 'Parler avec Bouch3ayb',
    hint: 'Cliquez pour parler, glissez pour déplacer',
    tape: 'Parlez-moi',
    close: 'Fermer',
    log: 'Conversation avec Bouch3ayb',
    welcome: 'Salam, moi c’est Bouch3ayb.\nQu’est-ce qui ne va pas ?',
    water: ['Eau', 'J’ai une fuite d’eau'],
    power: ['Électricité', 'J’ai une panne d’électricité'],
    wood: ['Bois', 'Ma porte ferme mal'],
    price: ['Prix', 'Je ne connais pas le prix'],
    first: ['Lma kaysil mn ta7t lavabo', 'Comment ça marche ?'],
    source: 'Source',
    thinking: 'Bouch3ayb prépare sa réponse',
    message: 'Votre message',
    write: 'Écrivez ici',
    send: 'Envoyer',
    failed: 'Je n’ai pas pu répondre. Envoyez votre message encore une fois.',
    tooMany: 'Vous posez beaucoup de questions. Attendez une minute, puis réessayez.',
  },
  ar: {
    name: 'بوشعيب',
    role: 'مساعد آلي',
    open: 'هضر مع بوشعيب',
    hint: 'وركو باش تهضرو، وجرّو باش تحركوه',
    tape: 'هضر معايا',
    close: 'إغلاق',
    log: 'المحادثة مع بوشعيب',
    welcome: 'السلام، أنا بوشعيب.\nشنو المشكل اللي عندكم؟',
    water: ['الما', 'عندي تسرب ديال الما'],
    power: ['الضو', 'الضو مقطوع فالدار'],
    wood: ['الخشب', 'الباب ديال الخشب ما كيتسدش'],
    price: ['الثمن', 'ما عرفتش شحال نقترح ديال الثمن'],
    first: ['الما كيسيل تحت اللافابو', 'كيفاش خدام التطبيق؟'],
    source: 'المصدر',
    thinking: 'بوشعيب كيوجد الجواب',
    message: 'الرسالة ديالكم',
    write: 'كتبو هنا',
    send: 'إرسال',
    failed: 'ما قدرتش نجاوب. عاودو صيفطو الرسالة.',
    tooMany: 'سولتو بزاف ديال الأسئلة. تسناو دقيقة وعاودو.',
  },
};

/** The words of Bouch3ayb in the language of the site. */
export const words = () => WORDS[language()];

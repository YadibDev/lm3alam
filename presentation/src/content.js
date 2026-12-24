/*
  EVERY TEXT OF THE PRESENTATION IS HERE.
  You can change the names, the words, the notes and the planned time of each page (in seconds).
  In the finished file maalem.html this block is at the top: change it there and reload the page.
  In the notes, a line that starts with [→] is what you say after pressing the right arrow.
*/
window.CONTENT = {
  // The address of the website. After a change, make the QR code again: tools/qr.py
  site: 'https://maalem-app.onrender.com/',

  // The talk: these pages, in this order. Their planned times must stay under the limit (in seconds).
  limit: 300,
  talk: ['cover', 'leak', 'price', 'phones', 'yes', 'helper', 'team'],
  // Not in the talk: they open from the page "Questions", if the jury asks.
  extra: ['steps', 'arabic', 'doors', 'tests', 'next'],

  // To check before the talk: the names and the parts of the team (page 7).
  team: [
    { name: 'mohos',              parts: ['Google sign-in', 'Account', 'Maalem profiles'] },
    { name: 'Yassine Adib',       parts: ['Docker and Nginx', 'Maalem offers', 'Notifications'] },
    { name: 'Mohamed Idbellaali', parts: ['Requests and offers', 'Job tracking', 'Arabic version'] },
    { name: 'aayad',              parts: ['Bouch3ayb', 'Live updates', 'Maalem space'] },
  ],

  gate: {
    title: 'Pull the tape',
    keys: 'or press the right arrow.   P: speaker notes.   F: full screen.   H: all the keys',
  },

  pages: {
    cover: {
      tab: 'Welcome', seconds: 25,
      scan: 'Scan and try it',
      title: ['The right maalem,', 'at the price', 'you accept'],
      text: 'A plumber, an electrician or a carpenter, anywhere in Morocco',
      notes: [
        'Pull the tape with the mouse, or press the right arrow.',
        'Hello. We are four people, and this is maalem: a website to find a plumber, an electrician or a carpenter in Morocco, at the price you accept.',
        'The site is online: scan the code with your phone. (Key Q, or a click on the code, shows it very big.)',
      ],
    },
    leak: {
      tab: 'A leak', seconds: 25,
      title: 'A water leak, and three questions with no answer',
      questions: [
        ['Who do I call?', 'A neighbour? A cousin?'],
        ['What price?', 'You find out at the end'],
        ['What time?', '“On my way”… but when?'],
      ],
      notes: [
        'This is Mohamed. There is water under his sink, and it is rising.',
        '[→] Who does he call? He asks a neighbour.',
        '[→] What price? He finds out at the end.',
        '[→] What time does the maalem come? He waits.',
      ],
    },
    price: {
      tab: 'The price', seconds: 40,
      title: 'You name your price, the maalems answer',
      slider: 'Your price in dirhams',
      below: 'Below the usual price for a leak: 100 to 200 DH',
      inside: 'Inside the usual price for a leak: 100 to 200 DH',
      above: 'Above the usual price for a leak: 100 to 200 DH',
      accepts: 'I accept your price',
      offers: [
        { face: 'said',    name: 'Said',    price: 50,  text: 'A visit first, then a final price', visit: true },
        { face: 'hassan',  name: 'Hassan',  price: 150, text: 'My price, without parts' },
        { face: 'youssef', name: 'Youssef', price: 180, text: 'My price, with parts' },
      ],
      notes: [
        'With us, the customer speaks first. Mohamed says 150 dirhams.',
        '[→] The maalems answer. Hassan accepts 150. Youssef asks for 180, with the parts. Said wants to look first: 50 dirhams for the visit.',
        'TRICK, one time only: “And you, how much?” Ask one person of the jury and drag the tape. The answers change live.',
      ],
    },
    steps: {
      tab: 'Four steps', seconds: 55,
      steps: [
        { screen: 'fr-problem', title: 'Show the problem',         text: 'With a photo or a voice message, if you like.' },
        { screen: 'fr-price',   title: 'Name your price',          text: 'And your address, on a map.' },
        { screen: 'fr-offers',  title: 'Choose your maalem',       text: 'The price, the arrival time and the stars, side by side.' },
        { screen: 'fr-pay',     title: 'Pay at the end, then rate', text: 'In cash, when the work is done.' },
      ],
      notes: [
        'These are real screens. The site speaks French and Arabic, so the screens are in French here. Mohamed shows the problem, with a photo or a voice message if he likes.',
        '[→] He names his price and his address.',
        '[→] He compares: the price, the arrival time and the stars.',
        '[→] At the end he pays in cash and gives stars.',
        '[→] The four screens together. Tip: click on a phone to go back to it.',
      ],
    },
    phones: {
      tab: 'Two phones', seconds: 55,
      title: 'One job, two phones',
      customer: ['Mohamed', 'customer'], worker: ['Said', 'plumber'],
      // from: who taps, and where on the screen (540 x 1170). sends: the word on the tape. side: whose turn it is after.
      moments: [
        { side: 'customer', text: 'Mohamed names his price' },
        { side: 'worker',   text: 'Said gets the job at once',           from: 'customer', tap: [230, 1103], sends: 'New job' },
        { side: 'customer', text: 'Mohamed sees the offer: 50 DH for a visit', from: 'worker',   tap: [270, 640],  sends: 'Offer: 50 DH' },
        { side: 'worker',   text: 'He accepts, Said is on his way',      from: 'customer', tap: [418, 453],  sends: 'Accepted' },
        { side: 'customer', text: 'Said looks, then sends the final price', from: 'worker', tap: [270, 936],  sends: 'Final price' },
        { side: 'worker',   text: 'Mohamed says yes: the work starts',   from: 'customer', tap: [230, 1024], sends: 'Accepted' },
        { side: 'both',     text: 'Paid, rated, done',                   from: 'worker',   tap: [270, 885],  sends: 'Work done' },
      ],
      notes: [
        'Real screens of the site, in French. Mohamed is on the left, Said the plumber on the right. Mohamed names his price.',
        '[→] He sends it. Said gets the job at once, on his own phone.',
        '[→] Said offers a visit for 50 dirhams. Mohamed sees the offer without reloading the page.',
        '[→] Mohamed accepts. Said is on his way.',
        '[→] Said looks at the leak and sends the final price: 200 dirhams.',
        '[→] Mohamed says yes, and only then the work starts.',
        '[→] At the end he pays in cash and gives stars.',
      ],
    },
    yes: {
      tab: 'His yes', seconds: 40,
      title: 'No work without the customer’s yes',
      screen: 'Mohamed’s screen: accept or refuse the final price of 200 DH',
      button: 'Start the work',
      code: 'Real code from our server, work.py',
      waiting:  ['Final price: 200 DH', 'Mohamed has not answered yet.'],
      trying:   ['Said tries anyway…'],
      cheated:  ['Refused by the server', 'Said reads: “The customer has not answered your price yet.”'],
      accepting:['Mohamed accepts 200 DH'],
      accepted: ['Mohamed accepts 200 DH', 'No price is waiting any more: the server says yes.'],
      started: 'The work starts',
      refusing: ['Mohamed refuses'],
      refused:  ['Mohamed refuses', 'He pays only for the visit.'],
      stopped: 'No work',
      acceptLabel: 'Mohamed accepts 200 DH', refuseLabel: 'Mohamed refuses',
      notes: [
        'This is our most important rule: no work without the customer’s yes. Said sent a final price, 200 dirhams. Mohamed has not answered yet.',
        '[→] TRICK: we cheat. Said presses “Start the work” anyway. The server says no: this is the real code of the project.',
        '[→] Mohamed accepts: now the work can start.',
      ],
    },
    helper: {
      tab: 'Bouch3ayb', seconds: 45,
      presses: 2, // 3: also shows the question about gas
      title: 'Bouch3ayb speaks like you',
      hello: { text: 'Salam ! Dites-moi ce qui ne va pas : eau, électricité ou bois.', english: 'Salam! Tell me what is wrong: water, electricity or wood.' },
      helloWhy: 'Write to him in French, Darija or Arabic, even with mistakes.',
      darija: 'Bch7al taman dyal plombier?', darijaEnglish: 'How much is a plumber?', darijaFact: 'plomberie',
      darijaWhy: 'facts written by the team. Gemini, the AI, picks the right one and words the answer.',
      madeUp: {
        question: 'Combien pour une fuite d’eau ?', questionEnglish: 'How much for a water leak?', fact: 'fuite',
        before: 'Pour une fuite d’eau, comptez ', number: '450', after: ' DH.', english: 'For a water leak, expect 450 DH.',
        ask: 'And if the AI makes up a price?', played: 'An example, played to show you the check.',
        caught: 'The server compares every number with the fact. 450 is not in it: answer thrown away.',
        instead: 'Instead, he sends the answer written by the team.',
      },
      gas: { question: 'Ça sent le gaz chez moi', questionEnglish: 'It smells of gas at my place', fact: 'gaz', why: 'For gas, the AI writes nothing: the safety advice leaves at once, word for word.' },
      ask: {
        label: 'Ask him yourself', placeholder: 'Your question, in French, Darija or Arabic', send: 'Ask',
        ideas: ['Lma kaysil mn ta7t lavabo', 'Les maalems sont-ils vérifiés ?', 'كيفاش نخلص؟'],
        found: 'Best of the 19 facts for these words', none: 'Not about maalem: he says so, he does not guess.',
        danger: 'Danger word found: the safety advice comes first.', chat: 'A greeting: no fact needed.',
        offline: 'Offline here: the word search the site uses when Gemini does not answer.',
      },
      // English meaning of the 19 prepared answers, shown under each answer.
      english: {
        fuite: 'First close the water at the meter. You need a plumber. The usual price for a leak is 100 to 200 DH.',
        plomberie: 'This is a job for a plumber: leak, blocked drain, tap, toilet or electric water heater. Choose Plumber, then your problem.',
        electricite: 'You need an electrician. Cut the power at the breaker and do not touch the wires.',
        bois: 'You need a carpenter, for example for a door that closes badly. Choose Carpenter and show the problem in a photo.',
        gaz: 'We do not take gas work. If you smell gas: touch no switch, open the windows, go out and call the emergency number, 15.',
        metiers: 'In Agadir you find plumbers, electricians and carpenters. Mechanics are coming soon.',
        marche: 'You say your problem and your price. Maalems nearby send their offers. You compare, then you choose.',
        demande: 'Choose the trade and the problem, then add a photo or a voice message. Give the address and your price, and send. It is always you who sends the request.',
        prix: 'You propose a price, and the maalems answer with theirs. If you do not know it, choose “I don’t know the price”. For a leak it is usually 100 to 200 DH.',
        visite: 'Some maalems first propose a visit, for example at 50 DH. Then they send a final price. You accept, or you refuse and pay only for the visit. No work without your yes.',
        offres: 'Look at the price, the arrival time and the stars. Also check if the parts are included, and if the price is fixed or only for the visit.',
        delai: 'You have 30 minutes to choose an offer. Each maalem gives his arrival time: 10, 15, 30 or 45 minutes.',
        annuler: 'In My jobs, open your request. You can change it or choose “Cancel my request”.',
        confiance: 'Yes. Our team meets each maalem and checks his identity card. You also see his stars, his reviews and his past jobs.',
        paiement: 'At the end of the work, you pay the maalem in cash, at the price you accepted. Then you confirm the price and give stars.',
        devenir: 'Choose “Become a maalem”, then your trade, your place and your first name. We meet you and look at your identity card, without keeping it. You get jobs less than 10 km away.',
        connexion: 'Enter your first name and your number. You get a 6-digit code on WhatsApp, or by SMS if you do not have WhatsApp.',
        aide: 'During a job, choose “Problem” on the job page. You can also call the team from your account. If something is broken at home, tell me what: water, electricity or wood.',
        bouch3ayb: 'I am Bouch3ayb, the automatic assistant of maalem. I help you find the right maalem and understand the prices and the offers.',
        hello: 'Salam! Tell me what is wrong: water, electricity or wood.',
        welcome: 'With pleasure!',
        refusal: 'I cannot answer that. I only talk about maalem: your repairs, the prices, the offers and the maalems.',
      },
      notes: [
        'And if you do not know what to do, ask Bouch3ayb, our assistant.',
        '[→] A question in Darija, our spoken Arabic. The team wrote 19 facts; Gemini, the AI, picks the right one and words the answer.',
        '[→] TRICK: the AI makes up a price, 450 dirhams. The server compares it with our fact, throws the answer away and sends ours. (This example is played, the rule is real.)',
      ],
    },
    arabic: {
      tab: 'Arabic', seconds: 40,
      title: 'The whole site speaks French and Arabic', titleArabic: 'بالعربية، تنقلب الصفحة كلها',
      text: 'Left to right in French. And in Arabic?',
      textArabic: 'القائمة والمراحل والأزرار: كل شيء من اليمين إلى اليسار', textArabicEnglish: 'Menu, steps, buttons: everything goes from right to left',
      alts: ['Said is on his way', 'The offers'],
      notes: [
        'The whole site exists in French and in Arabic.',
        '[→] TRICK: the whole presentation turns around, like the site: the menu, the steps, the buttons, and even our tape.',
        '[→] Back to the questions.',
      ],
    },
    doors: {
      tab: 'How it works', seconds: 65,
      title: 'One single way in', network: 'Private Docker network',
      customer: 'Mohamed', worker: 'Said', sends: 'I accept', gets: 'Accepted!',
      boxes: [['Nginx', 'HTTPS and the Angular pages'], ['FastAPI', 'The rules and the prices'], ['PostgreSQL', 'All the data']],
      rest: 'The browser talks only to Nginx.',
      go: 'Mohamed accepts. His request goes through the door, then the rules, then the database.',
      back: 'The database tells the server at once. Said’s phone changes without a reload.',
      attack: 'What if someone aims at the database directly? There is no door on that side: nobody outside can see it.',
      safe: 'Only one container has a door to the outside: Nginx. The server and the database stay hidden.',
      outside: 'Outside: Google for sign-in, Gemini for Bouch3ayb, OpenStreetMap for the maps',
      notes: [
        'Three containers, one door: Nginx, in HTTPS. One command starts everything: make up.',
        '[→] TRICK: we follow a request. Mohamed accepts, the request crosses Nginx, FastAPI and PostgreSQL. PostgreSQL tells FastAPI, which tells Said’s page.',
        '[→] TRICK: a direct attack on the database. It bounces: only Nginx has an open port. Let the jury attack too: click anywhere outside the dotted line.',
        'Security, if they ask: a session cookie that scripts cannot read, limits per hour, unknown scripts blocked.',
      ],
    },
    tests: {
      tab: 'The tests', seconds: 60,
      title: 'tests pass',
      groups: ['for the server', 'for the site', 'in a real browser'],
      heavy: 1140, light: 190, unit: 'KB',
      before: 'First load of the home page, before', after: 'Now: 6 times lighter',
      notes: [
        'Each square is a real test of the project, with its real name: tests for the server, for the site, and tests that open a real browser.',
        'TRICK: move the mouse over a square to read the name of the test, or over a colour to see its group.',
        '[→] Before, the home page weighed 1,140 kilobytes.',
        '[→] Now 190: the 3D character loads only when we need him.',
        'Measured on 23 December 2026.',
      ],
    },
    team: {
      tab: 'The team', seconds: 40,
      title: 'Four people, one product',
      notes: [
        'Behind it: Angular, FastAPI and PostgreSQL, in Docker, and 552 tests that pass.',
        '[→] First person: your name and your part, in one short sentence.',
        '[→] Second person.',
        '[→] Third person.',
        '[→] Fourth person.',
        '[→] LAST TRICK: the tape rewinds, and the whole talk goes by again. “Chokran!”',
      ],
    },
    next: {
      tab: 'Next', seconds: 40,
      title: 'What comes next',
      items: [
        ['Approve the maalems', 'A page to check every new sign-up'],
        ['Real usual prices', 'For every problem, not only the water leak'],
        ['Alerts, even when the site is closed', 'Phone notifications at any time'],
      ],
      notes: [
        'Three things to do before a real opening: approve the maalems, real usual prices for each problem, and alerts even when the site is closed.',
      ],
    },
    end: {
      tab: 'Questions', seconds: 0,
      title: 'Chokran!', text: 'Your questions?', scan: 'Scan and try it', hint: 'To go back to a page, click its name on the tape.', more: 'And also',
      notes: [
        'Thank you (“chokran”). Scan the code to try the site. We are ready for your questions.',
        'Key Q: the code very big, for the people at the back.',
        'Click a button to open one more page: the four steps, Arabic, how it works, the tests, what comes next. The right arrow comes back here.',
        'Bouch3ayb can answer the jury: 6 then Enter, then A, and type the question (French, Darija or Arabic).',
        'Click a name on the tape to go back to a page. Key M: draw a measuring tape with the mouse to point at something.',
        'Why cash? It is the habit today; online payment can come later.',
        'And if the AI does not answer? The word search sends the prepared answer.',
        'And if the maalem is late? After 20 minutes, the customer can look for someone else.',
      ],
    },
  },

  help: {
    title: 'The keys',
    keys: [
      ['→ or Space', 'Next (a presenter remote works too)'], ['←', 'Back'],
      ['P', 'Speaker window: notes, time, next page'], ['F', 'Full screen'],
      ['M', 'Measuring tape: drag with the mouse to point at something'],
      ['Q', 'The QR code of the site, very big'], ['B', 'Black screen, and back'], ['S', 'Sound off or on'],
      ['↑ ↓', 'Change the price, page 3'], ['A', 'Ask Bouch3ayb a question, page 6'],
      ['6 then Enter', 'Go to page 6 (9 to 13: the extra pages)'], ['Home, End', 'First page, questions'],
    ],
  },

  speaker: {
    window: 'Speaker notes', back: '← Back', next: 'Next →', zero: 'Restart the clock', after: 'After this:',
    onTime: 'On time', late: (s) => `${s} s late`, early: (s) => `${s} s early`, questions: 'Questions',
    blocked: 'The browser blocked the notes window. Allow pop-up windows for this file.',
  },
};

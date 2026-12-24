"""Take Bouch3ayb's facts and word lists from the project, for the live question of page 7.

    python3 tools/bouch3ayb.py > assets/bouch3ayb.json

It also writes what the real Python search answers to many questions ("checks"):
test.mjs verifies that the presentation answers exactly the same.
"""
import ast
import json
import sys
from pathlib import Path

HELPER = Path(__file__).resolve().parents[3] / "backend/app/bouch3ayb"
sys.dont_write_bytecode = True
sys.path.insert(0, str(HELPER))
import search as real  # noqa: E402

# chat.py needs the server's libraries, so only its word lists are read.
chat = {}
for node in ast.parse((HELPER / "chat.py").read_text(encoding="utf-8")).body:
    if isinstance(node, ast.Assign) and node.targets[0].id in {"DARIJA", "GREETINGS", "THANKS", "HELLO", "WELCOME", "REFUSAL"}:
        value = eval(compile(ast.Expression(node.value), "chat.py", "eval"))  # our own code: lists of words only
        chat[node.targets[0].id.lower()] = sorted(value) if isinstance(value, set) else value

QUESTIONS = """lma kaysil mn ta7t lavabo | Combien pour une fuite d’eau ? | Ça sent le gaz chez moi | bonjour | merci
Bch7al taman dyal plombier? | الما كيسيل تحت اللافابو | كيفاش نخلص؟ | Les maalems sont-ils vérifiés ? | c'est combien ?
Quel temps fait-il à Paris ? | electricen | ma porte ne ferme plus | lbab makaytsedch | ri7t lgaz f lkouzina | شكون نتا
Kifach nkhtar offre? | je veux annuler | Comment devenir maalem | qui est le président | dow t9te3 | robini khasser
toilettes bouchees | chauffe eau en panne | واش الثمن كيتبدل؟ | ريحة البوطة | paiement par carte | how much is a plumber
bola | plombié | Wach lmaalems mverifyin? | la visite coute combien | urgent fuite | recette de tajine | السلام | chokran bezzaf
ch7al dyal lwe9t bach ywsel | voiture en panne | صيفط ليا بلومبي | ثمن | prix | نتسجل معلم | code whatsapp | œuf | 3afak 3awnouni""".replace("\n", " | ").split("|")
checks = [[q.strip(), [f["id"] for f in real.search(q.strip())]] for q in QUESTIONS]

print(json.dumps({
    "facts": real.FACTS, "stop": sorted(real.STOP_WORDS), "weak": real.WEAK_WORDS, "same": real.SAME_WORD,
    **chat, "checks": checks,
}, ensure_ascii=False))

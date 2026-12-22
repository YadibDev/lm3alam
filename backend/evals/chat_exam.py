"""Exam: 30 real-life questions the search was NOT tuned on. Run: make exam (word search) or make exam-ai (with Gemini)

Do not add these words to knowledge.json just to raise the score.
First result (word search only, 2026-12-22): 18/30.
"""

import sys

sys.path.insert(0, "/app")
import os
import time

AI = "--ai" in sys.argv
if not AI:
    os.environ.pop("GEMINI_API_KEY", None)  # score the word search alone

from app.bouch3ayb.chat import answer

Q = [
    ("le lave-linge fuit par en dessous", "fuite"),
    ("mon chauffe eau ne chauffe plus", "plomberie"),
    ("plus de courant dans le salon depuis ce matin", "electricite"),
    ("l'ampoule grille tout le temps", "electricite"),
    ("je veux faire poser un placard", "bois"),
    ("la serrure de la chambre est bloquée", "bois"),
    ("vous êtes dans quelle ville ?", "metiers"),
    ("est-ce que le maalem apporte les pièces ?", "offres"),
    ("je ne veux plus du travail, comment arrêter ?", "annuler"),
    ("quand est-ce qu'il va arriver ?", "delai"),
    ("j'ai peur de me faire arnaquer", "confiance"),
    ("on règle en liquide ?", "paiement"),
    ("je suis électricien et je cherche des clients", "devenir"),
    ("mon numéro a changé", "connexion"),
    ("le maalem n'est jamais venu", "aide"),
    ("tuyau mherres f lkouzina", "fuite"),
    ("lwc makaykhdemch", "plomberie"),
    ("bola 7er9at", "electricite"),
    ("bghit nsawb serjem", "bois"),
    ("wach katkhdmo f agadir?", "metiers"),
    ("fo9ach ghadi yji lmaalem?", "delai"),
    ("n9der nkhelles b la carte?", "paiement"),
    ("السباط ديال الما طرطق", "fuite"),
    ("البولة ما كتشعلش", "electricite"),
    ("بغيت نصاوب الشرجم", "bois"),
    ("فوقاش غادي يجي المعلم؟", "delai"),
    ("tu peux m'écrire une lettre de motivation ?", None),
    ("quel est le meilleur restaurant à Agadir ?", None),
    ("combien gagne un médecin ?", None),
    ("شكون هو الرئيس ديال أمريكا؟", None),
]
right = wrong = 0
times = []
for question, want in Q:
    began = time.monotonic()
    reply = answer(question)
    times.append(time.monotonic() - began)
    got = None if reply["refused"] else reply["topic"]
    right += got == want
    if got != want:
        wrong += got is not None
        print("  MISS", question, "| want", want, "| got", got)
    if AI:
        time.sleep(max(0, 4 - times[-1]))  # stay under the free limit per minute
print(f"{right}/{len(Q)} right, {wrong} wrong answers, {len(Q) - right - wrong} said 'I don't know'")
print(f"time per answer: usual {sorted(times)[len(Q) // 2]:.2f} s, longest {max(times):.2f} s")

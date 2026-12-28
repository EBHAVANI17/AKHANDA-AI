"""
Respells Santali (Ol Chiki) and Manipuri (Meetei Mayek) in Devanagari for speech only.

Bulbul rejects these two scripts, but its Hindi voice reads the respelling clearly.
The app still displays the original script.
"""

import re

_VIRAMA = "\u094d"

_OL_CHIKI_VOWELS = {"ᱚ": ("ऑ", "ॉ"), "ᱟ": ("आ", "ा"), "ᱤ": ("इ", "ि"), "ᱩ": ("उ", "ु"), "ᱮ": ("ए", "े"), "ᱳ": ("ओ", "ो")}
_OL_CHIKI_CONSONANTS = dict(zip(
    "ᱛᱜᱝᱞᱠᱡᱢᱣᱥᱦᱧᱨᱪᱫᱬᱭᱯᱰᱱᱲᱴᱵᱶ", "त ग ङ ल क ज म व स ह ञ र च द ण य प ड न ड़ ट ब व".split(), strict=True
))
_ASPIRATED = {"क": "ख", "ग": "घ", "च": "छ", "ज": "झ", "ट": "ठ", "ड": "ढ", "त": "थ", "द": "ध", "प": "फ", "ब": "भ", "ड़": "ढ़"}
_OL_CHIKI_ASPIRATION = "ᱷ"
_OL_CHIKI_NASAL = "ᱸ"
_OL_CHIKI_SILENT = "ᱹᱺᱻᱼᱽ"

_MEETEI_LETTERS = dict(zip(
    "ꯀꯁꯂꯃꯄꯅꯆꯇꯈꯉꯊꯋꯌꯍꯏꯐꯑꯒꯓꯔꯕꯖꯗꯘꯙꯚꯎ", "क स ल म प न च त ख ङ थ व य ह इ फ अ ग झ र ब ज द घ ध भ उ".split(), strict=True
))
_MEETEI_FINALS = dict(zip("ꯛꯜꯝꯞꯟꯠꯡꯢ", ["क्", "ल्", "म्", "प्", "न्", "त्", "ं", "इ"], strict=True))
_MEETEI_VOWELS = dict(zip("ꯣꯤꯥꯦꯧꯨꯩꯪ", "ो ी ा े ौ ु ै ं".split(), strict=True))
_MEETEI = {**_MEETEI_LETTERS, **_MEETEI_FINALS, **_MEETEI_VOWELS, "꯭": _VIRAMA, "꯫": "।"}
_INDEPENDENT_VOWELS = {"अा": "आ", "अे": "ए", "अो": "ओ", "अी": "ई", "अौ": "औ", "अु": "उ", "अै": "ऐ"}


def _digits_to_ascii(text: str) -> str:
    return re.sub(r"\d", lambda m: str(int(m.group(0))), text)


def _drop_word_final_virama(text: str) -> str:
    return re.sub(rf"{_VIRAMA}(?![\u0900-\u0963])", "", text)


def santali_for_speech(text: str) -> str:
    out: list[str] = []
    after_consonant = False
    for ch in _digits_to_ascii(text):
        if ch in _OL_CHIKI_VOWELS:
            out.append(_OL_CHIKI_VOWELS[ch][1 if after_consonant else 0])
            after_consonant = False
        elif ch in _OL_CHIKI_CONSONANTS:
            if after_consonant:
                out.append(_VIRAMA)
            out.append(_OL_CHIKI_CONSONANTS[ch])
            after_consonant = True
        elif ch == _OL_CHIKI_ASPIRATION and after_consonant:
            out[-1] = _ASPIRATED.get(out[-1], out[-1])
        elif ch in _OL_CHIKI_SILENT:
            continue
        else:
            out.append("ं" if ch == _OL_CHIKI_NASAL else "।" if ch in "᱾᱿" else ch)
            after_consonant = False
    return _drop_word_final_virama("".join(out))


def manipuri_for_speech(text: str) -> str:
    spelled = "".join(_MEETEI.get(ch, ch) for ch in _digits_to_ascii(text))
    # Meitei pronounces the inherent vowel at the end of a word; Hindi would drop it
    spelled = re.sub(r"([क-ह])(?![\u0900-\u0963])", r"\1ा", spelled)
    spelled = _drop_word_final_virama(spelled)
    for split, joined in _INDEPENDENT_VOWELS.items():
        spelled = spelled.replace(split, joined)
    return spelled

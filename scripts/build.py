"""בניית mishna.json מתוך הקובץ שהורד ע"י dl.py.  שימוש: python3 build.py raw.json ../mishna.json"""
import html, json, re, sys
raw = json.load(open(sys.argv[1])); out = sys.argv[2]

def clean(m):
    m = re.sub(r'<small>[א-ת]+</small>', '', m)        # מספרי משניות שמוטמעים בטקסט (קופמן)
    m = re.sub(r'<br\s*/?>', '\n', m)
    m = re.sub(r'<[^>]*>', '', m)
    m = html.unescape(m)
    m = re.sub(r'<[^>]*>', '', m)                      # <נוסח חלופי> במהדורת קופמן
    m = re.sub(r'\n\s*סדר מועד\s*$', '', m)            # כותרת הסדר הבא שנדבקה לסוף ביכורים
    m = re.sub(r'\n\s*סְלִיק[^\n]*$', '', m.rstrip())
    m = re.sub(r'\s+', ' ', m).strip()
    assert '<' not in m and '>' not in m and '&' not in m, m
    return re.sub(r'\(([^()]*)\)', r'<span class="cite">(\1)</span>', m)   # מראי מקומות

sedarim, tractates = [], []
for t in raw:
    if t["seder"] not in sedarim: sedarim.append(t["seder"])
    k = re.sub(r'[^a-z]+', '-', t["title"].removeprefix("Mishnah ").lower()).strip('-')
    tractates.append({"k": k, "name": t["he"].removeprefix("משנה ").strip(), "seder": sedarim.index(t["seder"]),
                      "ch": [[clean(m) for m in c] for c in t["text"]]})
n = sum(len(t["ch"]) for t in tractates)
assert (len(sedarim), len(tractates), n) == (6, 63, 525), (len(sedarim), len(tractates), n)
assert all(m for t in tractates for c in t["ch"] for m in c)
assert len({t["k"] for t in tractates}) == 63
json.dump({"sedarim": sedarim, "tractates": tractates}, open(out, "w"), ensure_ascii=False, separators=(',', ':'))
print(sedarim, n, "פרקים", sum(len(c) for t in tractates for c in t["ch"]), "משניות")

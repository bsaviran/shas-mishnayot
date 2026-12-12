"""הורדת ששת סדרי המשנה מספריא.  שימוש: python3 dl.py raw.json ["שם גרסה"]"""
import json, subprocess, sys, time, urllib.parse
out = sys.argv[1]
VERSION = sys.argv[2] if len(sys.argv) > 2 else "Torat Emet 357"

def get(url):
    for attempt in range(4):
        r = subprocess.run(["curl", "-sfL", "--max-time", "60", url], capture_output=True)
        if r.returncode == 0:
            return json.loads(r.stdout)
        time.sleep(2 * (attempt + 1))
    raise SystemExit("download failed: " + url)

index = get("https://www.sefaria.org/api/index")
mishnah = next(c for c in index if c.get("category") == "Mishnah")
res = []
for seder in mishnah["contents"]:
    if not seder.get("category", "").startswith("Seder "):
        continue
    books = sorted((b for b in seder["contents"] if "title" in b), key=lambda b: b["order"])
    for b in books:
        q = urllib.parse.quote(b["title"].replace(" ", "_"))
        d = get(f"https://www.sefaria.org/api/v3/texts/{q}?version=hebrew|{urllib.parse.quote(VERSION)}")
        v = d["versions"][0] if d["versions"] else {"text": [], "versionTitle": None, "license": None}
        res.append({"seder": seder["heCategory"], "title": b["title"], "he": b["heTitle"],
                    "version": v["versionTitle"], "license": v["license"], "text": v["text"]})
        print(b["heTitle"], v["versionTitle"], v["license"], [len(c) for c in v["text"]], flush=True)
# ביכורים פרק ד (פרק אנדרוגינוס) חסר במהדורת תורת אמת — נלקח ממהדורת קופמן (נחלת הכלל)
KAUFMANN = "Mishnah based on the Kaufmann manuscript, edited by Dan Be'eri"
bik = next(r for r in res if r["title"] == "Mishnah Bikkurim")
if len(bik["text"]) == 3:
    d = get(f"https://www.sefaria.org/api/v3/texts/Mishnah_Bikkurim.4?version=hebrew|{urllib.parse.quote(KAUFMANN)}")
    bik["text"].append(d["versions"][0]["text"])

json.dump(res, open(out, "w"), ensure_ascii=False)
print("tractates", len(res), "chapters", sum(len(r["text"]) for r in res))

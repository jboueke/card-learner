"""Download the raw sources into cache/. MTGJSON (cards, printings, prices, decks), Commander Spellbook (combos), Scryfall (deck roles)."""
import json,sys,time,os,urllib.request,urllib.parse,urllib.error
C=sys.argv[1] if len(sys.argv)>1 else "cache"; os.makedirs(C,exist_ok=True)
MAX_COMBOS=int(os.environ.get("MAX_COMBOS","40000"))
UA={"User-Agent":"mtg-card-learner/1.0","Accept":"application/json"}
def get(u,tries=5):
    for t in range(tries):
        try: return json.load(urllib.request.urlopen(urllib.request.Request(u,headers=UA),timeout=90))
        except urllib.error.HTTPError as e:
            if e.code==404: return {"data":[],"results":[]}
            if t==tries-1: raise
            time.sleep(35 if e.code==429 else 5*(t+1))
        except Exception:
            if t==tries-1: raise
            time.sleep(5*(t+1))
def dl(name):
    p=f"{C}/{name}"
    if os.path.exists(p): return
    with urllib.request.urlopen(urllib.request.Request("https://mtgjson.com/api/v5/"+name,headers=UA),timeout=300) as r,open(p+".part","wb") as f:
        while b:=r.read(1<<20): f.write(b)
    os.replace(p+".part",p)
def store(name,x): json.dump(x,open(f"{C}/{name}.part","w")); os.replace(f"{C}/{name}.part",f"{C}/{name}")
for n in("AllPrintings.json.gz","AllPricesToday.json.gz","AllDeckFiles.tar.gz","DeckList.json"): dl(n)
if not os.path.exists(f"{C}/combos.json"):
    out=[];u="https://backend.commanderspellbook.com/variants/?"+urllib.parse.urlencode({"limit":100,"ordering":"-popularity","q":"legal:commander"})
    while u and len(out)<MAX_COMBOS:
        r=get(u);u=r.get("next")
        for v in r["results"]:
            out.append([v["id"],[[x["card"]["oracleId"],x["card"]["name"]] for x in v["uses"]],[x["template"]["name"] for x in v["requires"]],[p["feature"]["name"] for p in v["produces"]],v["description"],(v["easyPrerequisites"]+"\n"+v["notablePrerequisites"]).strip(),v["popularity"] or 0])
        if len(out)%5000<100: print("combos",len(out),flush=True)
        time.sleep(.3)
    store("combos.json",out)
# Scryfall allows two searches per second
if not os.path.exists(f"{C}/roles.json"):
    R={}
    for role in("ramp","draw","removal","sweeper","counterspell","tutor","protection","recursion"):
        ids=[];u="https://api.scryfall.com/cards/search?"+urllib.parse.urlencode({"q":f"otag:{role}","unique":"cards"})
        while u:
            r=get(u);ids+=[c["oracle_id"] for c in r["data"] if "oracle_id" in c];u=r.get("next_page");time.sleep(.6)
        if not ids: raise SystemExit(f"no cards for {role}")
        R[role]=ids;print(role,len(ids),flush=True)
    store("roles.json",R)
if not os.path.exists(f"{C}/lands.json"):
    q=" or ".join("is:"+x for x in("fetchland","shockland","triome","dual","checkland","fastland","surveilland","painland","slowland"))
    store("lands.json",[c["oracle_id"] for c in get("https://api.scryfall.com/cards/search?"+urllib.parse.urlencode({"q":q}))["data"]])

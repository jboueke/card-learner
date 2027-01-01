"""Download the raw sources into cache/. MTGJSON (cards, printings, prices, decks), Commander Spellbook (combos), Scryfall (deck roles)."""
import json,gzip,sys,time,os,urllib.request,urllib.parse,urllib.error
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
def dl(name,base="https://mtgjson.com/api/v5/"):
    p=f"{C}/{name}"
    if os.path.exists(p): return
    with urllib.request.urlopen(urllib.request.Request(base+name,headers=UA),timeout=300) as r,open(p+".part","wb") as f:
        while b:=r.read(1<<20): f.write(b)
    os.replace(p+".part",p)
def store(name,x): json.dump(x,open(f"{C}/{name}.part","w")); os.replace(f"{C}/{name}.part",f"{C}/{name}")
for n in("AllPrintings.json.gz","AllPricesToday.json.gz","AllDeckFiles.tar.gz","DeckList.json","Keywords.json"): dl(n)
# Commander Spellbook asks for its bulk file instead of paging through the API
if not os.path.exists(f"{C}/combos.json"):
    dl("variants.json.gz","https://json.commanderspellbook.com/")
    V=[v for v in json.load(gzip.open(f"{C}/variants.json.gz"))["variants"] if v["legalities"]["commander"]]
    V.sort(key=lambda v:-(v["popularity"] or 0)); print("combos",len(V),flush=True)
    store("combos.json",[[v["id"],[[x["card"]["oracleId"],x["card"]["name"]] for x in v["uses"]],[x["template"]["name"] for x in v["requires"]],[p["feature"]["name"] for p in v["produces"]],v["description"],(v["easyPrerequisites"]+"\n"+v["notablePrerequisites"]).strip(),v["popularity"] or 0] for v in V[:MAX_COMBOS]])
# Scryfall allows two searches per second
if not os.path.exists(f"{C}/roles.json"):
    R={}
    for role in("ramp","draw","removal","sweeper","counterspell","tutor","protection","recursion"):
        ids=[];u="https://api.scryfall.com/cards/search?"+urllib.parse.urlencode({"q":f"otag:{role}","unique":"cards"})
        while u:
            r=get(u);ids+=[c["oracle_id"] for c in r["data"] if "oracle_id" in c];u=r.get("next_page");assert not u or u.startswith("https://api.scryfall.com/"),u
            time.sleep(.6)
        if not ids: raise SystemExit(f"no cards for {role}")
        R[role]=ids;print(role,len(ids),flush=True)
    store("roles.json",R)
if not os.path.exists(f"{C}/lands.json"):
    q=" or ".join("is:"+x for x in("fetchland","shockland","triome","dual","checkland","fastland","surveilland","painland","slowland"))
    store("lands.json",[c["oracle_id"] for c in get("https://api.scryfall.com/cards/search?"+urllib.parse.urlencode({"q":q}))["data"]])
# deck types: one search each, most played cards first, see content/decktypes.json
if not os.path.exists(f"{C}/decktypes.json"):
    R={}
    def cards(q):
        r=get("https://api.scryfall.com/cards/search?"+urllib.parse.urlencode({"q":f"({q}) legal:commander -t:basic","order":"edhrec"})); time.sleep(.6)
        for x in r.get("warnings",[]): print("warning",x,flush=True)
        return [c for c in r["data"] if "oracle_id" in c]
    for t in (t for g in json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),"..","content","decktypes.json")))["groups"] for t in g["types"]):
        a=t.get("add",[]); L=cards(t["find"])
        for i in range(0,len(a),20): L+=cards(" or ".join(f'!"{n}"' for n in a[i:i+20]))
        no=set(t.get("not",[])); nm=lambda c:{c["name"],c["name"].split(" // ")[0]}; miss=(set(a)|no)-set().union(*map(nm,L))
        if miss: print("not found for",t["id"],sorted(miss),flush=True)
        R[t["id"]]=[c["oracle_id"] for c in sorted({c["oracle_id"]:c for c in L if not nm(c)&no}.values(),key=lambda c:c.get("edhrec_rank") or 10**9)]
        if not R[t["id"]]: print("no cards for",t["id"],flush=True)
    store("decktypes.json",R)

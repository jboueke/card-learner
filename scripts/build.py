"""Turn cache/ into the static data the app reads: site/data/version.json and site/data/<version>/..."""
import json,gzip,tarfile,sys,os,re,shutil,collections,datetime
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import words
C=sys.argv[1] if len(sys.argv)>1 else "cache"; SITE=sys.argv[2] if len(sys.argv)>2 else "site"
SHARDS=int(os.environ.get("SHARDS","128")); COMBOS_PER_CARD=6; DECKFILES=16; TYPE_CARDS=50
FM=("commander","modern","standard","pauper","pioneer","legacy","vintage")
ROLES=("ramp","draw","removal","sweeper","counterspell","tutor","protection","recursion","lands")
KW=("Flying","First strike","Double strike","Deathtouch","Haste","Hexproof","Indestructible","Lifelink","Menace","Reach","Trample","Vigilance","Ward","Flash","Prowess","Cascade","Convoke","Cycling","Flashback","Landfall","Equip","Mill","Scry","Surveil")
DECKTYPES={"Commander Deck","Challenger Deck","Pioneer Challenger Deck","World Championship Deck","Pro Tour Deck","Event Deck","Modern Event Deck","Brawl Deck","Duel Deck","Planeswalker Deck","Theme Deck","Intro Pack","Starter Deck","Premium Deck","Guild Kit","Challenge Deck","Planechase Deck","Archenemy Deck","Starter Kit","Game Night Deck","Clash Pack"}
AP=json.load(gzip.open(f"{C}/AllPrintings.json.gz")); DATE=AP["meta"]["date"]; D=AP["data"]
PR=json.load(gzip.open(f"{C}/AllPricesToday.json.gz"))["data"]
roles={r:set(v) for r,v in json.load(open(f"{C}/roles.json")).items()}; roles["lands"]=set(json.load(open(f"{C}/lands.json")))
UUID=re.compile(r"[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}").fullmatch  # ids become part of addresses, so check them
def price(uuid):
    p=PR.get(uuid,{}).get("paper",{}); o=[]
    for shop in("cardmarket","tcgplayer"):
        r=p.get(shop,{}).get("retail",{})
        for fin in("normal","foil"):
            v=r.get(fin) or (r.get("etched") if fin=="foil" else None) or {}
            o.append(v[max(v)] if v else None)
    return o  # eur, eur foil, usd, usd foil
def kind(c):
    fx=c.get("frameEffects",[])
    if c["borderColor"]=="borderless": return 1
    if c.get("isFullArt") or {"showcase","extendedart","inverted"}&set(fx): return 2
    return 3 if c["frameVersion"] in("1993","1997") else 0
# --- collect printings (one per Scryfall id) grouped by oracle card
G={}
for code,S in D.items():
    assert re.fullmatch(r"[A-Z0-9_]{2,10}",code) and re.fullmatch(r"\d{4}-\d\d-\d\d",S["releaseDate"]),code
    for c in S["cards"]:
        i=c["identifiers"]; o=i.get("scryfallOracleId"); sid=i.get("scryfallId")
        if not o or not sid or c.get("isRebalanced"): continue
        G.setdefault(o,{}).setdefault(sid,[]).append(c)
TWO={"transform","modal_dfc","reversible_card","double_faced_token"}
cards=[];shards=[{} for _ in range(SHARDS)];setc={};usedkeys={}
today=datetime.date.today().isoformat()
def pdate(c): return c.get("originalReleaseDate") or D[c["setCode"]]["releaseDate"]
def better(c):  # smallest = best default printing
    t=D[c["setCode"]]["type"]; d=pdate(c)
    return (c["language"]!="English","paper" not in c["availability"],bool(c.get("flavorName") or c.get("faceFlavorName")),c.get("isOversized",False),d>today,bool(c.get("isPromo") or c.get("promoTypes")) or t in("promo","box","memorabilia","masterpiece","funny"),c["layout"]=="reversible_card",kind(c)!=0,-int(d.replace("-","")))
for o,P in G.items():
    eng={s:f for s,f in P.items() if f[0]["language"]=="English"}; P=eng or P
    for f in P.values(): f.sort(key=lambda c:c.get("side") or "a")
    sid,F=min(P.items(),key=lambda x:better(x[1][0])); c=F[0]
    faces=[];names=set()
    for f in F:
        n=f.get("faceName") or f["name"]
        if n in names: continue
        names.add(n); pt=f["power"]+"/"+f["toughness"] if "power" in f else f.get("loyalty") or f.get("defense") or ""
        faces.append([n,f.get("manaCost",""),f["type"],f.get("text",""),pt])
    if c["layout"]=="meld" : name=faces[0][0]
    else: name=" // ".join(f[0] for f in faces)
    L=collections.defaultdict(str)
    for f in P.values(): L.update(f[0]["legalities"])
    leg=sum(1<<i for i,f in enumerate(FM) if L[f] in("Legal","Restricted")); ban=sum(1<<i for i,f in enumerate(FM) if L[f]=="Banned")
    paper=any("paper" in f[0]["availability"] for f in P.values())
    odd=not paper or c["layout"] in("planar","scheme","vanguard") or any(f[0].get("isOversized") for f in P.values()) and not leg|ban or c["type"].startswith(("Card","Token","Dungeon","Emblem"))
    assert UUID(o) and all(map(UUID,P)),name
    k=o[:8]; assert k not in usedkeys,(name,usedkeys.get(k)); usedkeys[k]=name
    gc=next((f[0].get("gameChangerCategory") or "yes" for f in P.values() if f[0].get("isGameChanger")),"")
    kws=sorted({x.capitalize() for f in F for x in f.get("keywords",[])})
    ci=sum(1<<"WUBRG".index(x) for x in c["colorIdentity"])
    cmdr=any(f[0].get("leadershipSkills",{}).get("commander") for f in P.values())
    rank=min((f[0]["edhrecRank"] for f in P.values() if f[0].get("edhrecRank")),default=0)
    cards.append(dict(k=k,o=o,n=name,f=faces,r=rank,l=leg,b=ban,ci=ci,i=sid,bk=int(c["layout"] in TWO and len(F)>1),
        fl=(1 if odd else 0)|(2 if c.get("isReserved") else 0)|(4 if cmdr and leg&1 else 0)|(8 if c["layout"] in("split","aftermath") else 0),gc=gc,
        ks=kws,ro=sum(1<<i for i,r in enumerate(ROLES) if o in roles[r]),kw=sum(1<<i for i,x in enumerate(KW) if x in kws)))
    ill={};pr=[]
    for s,f in sorted(P.items(),key=lambda x:(pdate(x[1][0]),x[1][0]["number"]),reverse=True):
        x=f[0];g=ill.setdefault(x["identifiers"].get("scryfallIllustrationId") or s,len(ill))
        e=price(x["uuid"])
        if e==[None]*4 and len(f)>1: e=price(f[1]["uuid"])
        pr.append([x["setCode"],x["number"],pdate(x),x["rarity"][0] if x["rarity"]!="special" else "s",x.get("artist",""),s,kind(x),g,e,int(x["layout"] in TWO and len(f)>1),x.get("flavorName") or x.get("faceFlavorName") or ""])
        if not x["type"].startswith("Basic"): setc.setdefault(x["setCode"],{}).setdefault(k,[]).append([x["number"],x["rarity"][0],s,kind(x)])
    ru=[];[ru.append([r["date"],r["text"]]) for f in F for r in f.get("rulings",[]) if [r["date"],r["text"]] not in ru]
    shards[int(k[:4],16)%SHARDS][k]={"p":pr,"r":ru}
cards.sort(key=lambda c:(c["r"] or 10**9,c["n"])); by={c["o"]:c for c in cards}
name2={}
for c in cards: name2.setdefault(c["n"],c);name2.setdefault(c["f"][0][0],c)
sh=lambda k:shards[int(k[:4],16)%SHARDS][k]
# --- combos, most played first
n=collections.Counter();kept=0
for cid,uses,req,out,steps,pre,pop in sorted(json.load(open(f"{C}/combos.json")),key=lambda x:-x[6]):
    ks=[by[u[0]]["k"] if u[0] in by else None for u in uses]
    if None in ks: continue
    full=[cid,ks,req,out,steps,pre,pop];kept+=1
    for k in set(ks):
        n[k]+=1
        if n[k]<=COMBOS_PER_CARD: sh(k).setdefault("c",[]).append(full)
# --- official decks: one index for all, the card lists in DECKFILES files
dk=collections.defaultdict(list);DK=[];same=set()
with tarfile.open(f"{C}/AllDeckFiles.tar.gz") as t:
    for m in t:
        if not m.isfile(): continue
        d=json.load(t.extractfile(m)).get("data",{})
        if d.get("type") not in DECKTYPES: continue
        L={}
        for z,q in(("commander","c"),("mainBoard","m"),("sideBoard","s")):
            n2=collections.Counter()
            for x in d.get(z,[]):
                o=x["identifiers"].get("scryfallOracleId")
                if o in by: n2[by[o]["k"]]+=x["count"]
            if n2: L[q]=sorted(n2.items())
        src=d.get("source") or ""
        DK.append([re.sub(r"[^A-Za-z0-9]+","-",os.path.basename(m.name)[:-5]).strip("-"),d["name"],d["releaseDate"] or "",d["type"]," & ".join(x["name"] for x in d.get("commander",[])),src if src.startswith(("https://magic.wizards.com/","https://mtg.wiki/")) else "",L])
DK.sort(key=lambda d:(len(d[1]),d[1],d[0])); u=[]
for d in DK:  # a collector's edition with the same cards is the same deck
    f=json.dumps([d[2],d[6]])
    if d[6] and f not in same: same.add(f); u.append(d)
DK=sorted(u,key=lambda d:(d[2],d[0]),reverse=True);nd=len(DK);assert len({d[0] for d in DK})==nd
for i,d in enumerate(DK):
    for k in {k for z in d[6].values() for k,_ in z}: sh(k).setdefault("d",[]).append(i)
for c in cards: c["nc"]=n[c["k"]]
# --- sets
def numkey(x): m=re.match(r"\D*(\d+)",x); return (int(m[1]) if m else 10**6,x)
sets=[];members={};years={}
for code,S in D.items():
    m=setc.get(code)
    if not m: continue
    rows=[]
    for k,v in m.items():
        v.sort(key=lambda p:(p[3]!=0,numkey(p[0]))); rows.append([k,*v[0][:3]])
    rows.sort(key=lambda r:numkey(r[1])); y=S["releaseDate"][:4]
    sets.append([code,S["name"],S["releaseDate"],len(rows),S["type"],S.get("parentCode") or "",int(bool(S.get("isOnlineOnly")))])
    members[code]=[r[0] for r in rows]; years.setdefault(y,{})[code]=rows
sets.sort(key=lambda s:(s[2],s[0]),reverse=True)
idx={c["k"]:i for i,c in enumerate(cards)}
# --- keywords and slang, see content/
WORDS,KC=words.build(os.path.join(os.path.dirname(os.path.abspath(__file__)),"..","content"),json.load(open(f"{C}/Keywords.json"))["data"],cards,name2)
for i,c in enumerate(cards):
    if c["w"]: sh(c["k"])["w"]=c["w"]
# --- deck types: our rules decide what fits, popularity decides the order
TT=json.load(open(f"{C}/decktypes.json"));TY=[]
for g in json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),"..","content","decktypes.json")))["groups"]:
    l=[[t["id"],t["name"],t.get("text",""),sorted(idx[by[o]["k"]] for o in TT.get(t["id"],[]) if o in by and by[o]["r"] and not by[o]["fl"]&1)[:TYPE_CARDS]] for t in g["types"]]
    TY.append([g["name"],g.get("note",""),[t for t in l if t[3]]])
# --- write
ver=DATE.replace("-","")+"-"+datetime.datetime.now(datetime.timezone.utc).strftime("%H%M%S")
out=f"{SITE}/data/{ver}"; shutil.rmtree(f"{SITE}/data",ignore_errors=True); os.makedirs(out)
def w(p,x): json.dump(x,open(f"{out}/{p}.json","w"),ensure_ascii=False,separators=(",",":"))
F=["k","n","f","r","l","b","ci","i","bk","fl","gc","ro","kw","nc"]
w("cards",{"fields":F,"cards":[[c[f] for f in F] for c in cards]}); w("sets",sets); w("members",{s:[idx[k] for k in v] for s,v in members.items()})
for y,v in years.items(): w("y"+y,v)
for i,s in enumerate(shards): w(f"d{i}",s)
w("words",WORDS); w("kwcards",KC)
w("decktypes",TY)
w("decks",[d[:6] for d in DK])
for i in range(DECKFILES): w(f"l{i}",{d[0]:d[6] for d in DK[i::DECKFILES]})
json.dump({"v":ver,"date":DATE,"cards":len(cards),"shards":SHARDS,"deckfiles":DECKFILES,"decks":nd,"kw":KW},open(f"{SITE}/data/version.json","w"))
assert len(cards)>30000 and len(sets)>600 and kept>5000 and nd>500 and sum(len(g[2]) for g in TY)>20,"data looks incomplete"
print(ver,"cards",len(cards),"regular",sum(not c["fl"]&1 for c in cards),"prints",sum(len(x["p"]) for s in shards for x in s.values()),"words",len(WORDS["k"]),len(WORDS["s"]),"combos",kept,"decks",nd,"sets",len(sets),"gc",sum(bool(c["gc"]) for c in cards))

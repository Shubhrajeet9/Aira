"""Generate ARIA's offline indexes from the ChoCo 1.0.0 release ZIP (no dependencies)."""
import json
import re
import sys
import zipfile
from pathlib import Path

NOTES = "C Db D Eb E F F# G Ab A Bb B".split()
SCALES = dict(zip("CDEFGAB", [0,2,4,5,7,9,11]))
QUALITIES = {"":"", "maj":"", "min":"m", "maj6":"6","min6":"m6",
             "min7":"m7","min9":"m9","min11":"m11","min13":"m13",
             "minmaj7":"mMaj7","hdim7":"m7b5","maj(9)":"add9",
             "sus4(b7)":"7sus4","maj(*3)":"5","7(*3,4)":"7sus4",
             **{s:s for s in "maj7 maj9 maj13 5 7 9 11 13 sus2 sus4 dim7 dim aug".split()}}

def symbol(value):
    if value == "N":
        return "N"
    m = re.fullmatch(r"([A-G])([b#]?):?([^/]*)(?:/([b#]?)([1-7]))?",value)
    if not m or m[3] not in QUALITIES:
        return None
    chord = m[1]+m[2]+QUALITIES[m[3]]
    if m[5]:
        root = SCALES[m[1]] + {"":0,"#":1,"b":-1}[m[2]]
        bass = [0,2,4,5,7,9,11][int(m[5])-1] + {"":0,"#":1,"b":-1}[m[4]]
        if bass:
            chord += "/" + NOTES[(root+bass)%12]
    return chord

def convert(key, doc):
    meta=doc["file_metadata"]
    artist=", ".join(doc["sandbox"]["performers"])
    if not artist or not meta["title"]:
        return
    annotations=doc["annotations"]
    timed=key.startswith("casd_")
    charts=[a for a in annotations if a["namespace"] in ("chord","chord_harte")]
    if timed:
        charts=[a for a in charts if a["annotation_metadata"]["annotator"].get("id")=="A1"]
    if len(charts)!=1:
        return
    data=charts[0]["data"]
    entry=dict(id=key,artist=artist,title=meta["title"],album=meta["release"],
               duration=meta["duration"])
    if timed:
        url=meta["identifiers"].get("youtube","")
        vid=re.search(r"(?:v=|youtu\.be/)([\w-]{11})(?:&|$)",url)
        if not vid:
            return
        entry["video"]=vid[1]
        rows=[]
        for event in data:
            start=round(event["time"],6)
            end=round(event["time"]+event["duration"],6)
            chord=symbol(event["value"])
            if end<=start or start<0 or end>meta["duration"]+.1 or (rows and start<rows[-1][1]):
                return
            if rows and rows[-1][1]==start and rows[-1][2]==chord:
                rows[-1][1]=end
            else:
                rows.append([start,end,chord])
        if not any(row[2] not in (None,"N") for row in rows):
            return
        entry["intervals"]=rows
        return entry
    # Source section boundaries are for ordering only, never for lyric timing.
    sections=next((a["data"] for a in annotations if a["namespace"]=="segment_open"),[])
    groups=[]
    for event in data:
        chord=symbol(event["value"])
        section=next((i for i,s in enumerate(sections)
                      if s["time"]<=event["time"]<s["time"]+s["duration"]),-1)
        if not groups or section!=groups[-1][0]:
            groups.append((section,[]))
        seq=groups[-1][1]
        if not seq or seq[-1]!=chord:
            seq.append(chord)
    entry["groups"]=[[sections[i]["value"].replace("_"," ") if i>=0 else "",seq]
                     for i,seq in groups if any(c not in (None,"N") for c in seq)]
    if entry["groups"]:
        return entry

if __name__=="__main__":
    library,casd=[],[]
    with zipfile.ZipFile(sys.argv[1]) as archive:
        for file in sorted(archive.namelist()):
            if not re.fullmatch(r"v1\.0\.0/jams/(isophonics|billboard|robbie-williams|rwc-pop|uspop2002|rock-corpus|casd)_\d+\.jams",file):
                continue
            entry=convert(Path(file).stem,json.loads(archive.read(file)))
            if entry:
                (casd if "video" in entry else library).append(entry)
    for name,records,license_id in [("choco",library,"by"),("casd",casd,"by-nc-sa")]:
        payload={"source":"https://github.com/smashub/choco/releases/tag/v1.0.0",
                 "license":f"https://creativecommons.org/licenses/{license_id}/4.0/",
                 "changes":"Selected annotations, converted chord names, collapsed repeated symbols. See CHORDS.md.",
                 "records":records}
        Path(f"public/{name}.json").write_text(json.dumps(payload,ensure_ascii=False,separators=(",",":")),encoding="utf8")
        print(name,len(records))

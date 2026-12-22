// Standard tuning, low E to high E. All frets relative to the capo.
const grips = {
  C:"x32010", D:"xx0232", E:"022100", F:"133211", G:"320003", A:"x02220", B:"x24442",
  Db:"x46664", Eb:"x68886", "F#":"244322", Ab:"466544", Bb:"x13331",
  Cm:"x35543", Dm:"xx0231", Em:"022000", Fm:"133111", Gm:"355333", Am:"x02210", Bm:"x24432",
  Dbm:"x46654", Ebm:"x68876","F#m":"244222", Abm:"466444", Bbm:"x13321",
  C7:"x32313", D7:"xx0212", E7:"020100", F7:"131211", G7:"320001", A7:"x02020", B7:"x21202",
  Cmaj7:"x32000", Dmaj7:"xx0222", Emaj7:"021100", Fmaj7:"xx3210", Gmaj7:"320002",
  Amaj7:"x02120", Bmaj7:"x24342", Bbmaj7:"x13231", Abmaj7:"4x554x",
  Am7:"x02010", Bm7:"x24232", Cm7:"x35343", Dm7:"xx0211", Em7:"022033", Fm7:"131111",
  "F#m7":"242222", Gm7:"353333", Dsus4:"xx0233", Asus4:"x02230", Esus4:"022200",
  Ebsus4:"x68896", Dsus2:"xx0230", Asus2:"x02200", A7sus4:"x02033", B7sus4:"x24252",
  Cadd9:"x32033", "G/B":"x20033", "D/F#":"2x0232", "C/E":"032010",
  "F/E":"033211", "Dm/C":"x30231", "Em/D":"xx0000", "Am/C":"x32210",F5:"133xxx"
};
export const fingerings=Object.fromEntries(Object.entries(grips).map(([k,v])=>[k,v]));
for(const [flat,sharp] of [["Db","C#"],["Eb","D#"],["F#","Gb"],["Ab","G#"],["Bb","A#"]]){
  for(const [key,grip] of Object.entries(grips)){
    if(key.startsWith(flat)) fingerings[sharp+key.slice(flat.length)]=grip;
  }
}

export function rhythmFor({guide,sheet,custom,chart}) {
  if (custom || chart) return null;
  if (guide?.title==="perfect" && guide.artist==="ed sheeran") return {
    source:"Fender · Perfect",url:"https://www.fender.com/articles/songs/learn-perfect-ed-sheeran-guitar",
    label:"Verse · 12/8 · Fender lesson, capo 1",
    bars:["DDD DDD DDD DDD"], accents:true,
    note:"Down on each eighth note. Accent 1, 4, 7 and 10. Fender uses Em7 and Cadd9 in its version."
  };
  if (sheet?.id==="uspop2002_6") return {
    source:"Lauren Bateman · Wonderwall",url:"https://www.laurenbateman.com/wonderwall-chord-chart/",
    label:"Verse · Two bars · Capo 2",
    bars:["DD D UDU D D U","DU D D DU U UDUDU"],
    note:"Stroke order only. See the lesson for spacing and chord changes."
  };
  return null;
}

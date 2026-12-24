import assert from "node:assert/strict";
import * as L from "./library.mjs";
const yt = (n, title, artist, more = {}) => ({ id: "embed:" + n, src: "embed:" + n, audioId: "embed:" + n, video: n, embedded: true, title, artist, duration: 200, cover: "", ...more });
const file = (id, title, artist, more = {}) => ({ id, src: "blob:" + id, title, artist, duration: 200, quality: "Local", cover: "8.jpg", ...more });
const v = (n) => String(n).padStart(11, "v");

// Albums: files and streaming together, without mixing up different "Greatest Hits".
const film = [yt(v(1), "Kesariya", "Arijit Singh", { album: "Brahmāstra", cover: "b" }), yt(v(2), "Deva Deva", "Jonita Gandhi", { album: "Brahmastra", cover: "b" }),
  file("f1", "Kesariya", "Arijit Singh", { album: "Brahmastra", duration: 201 }), file("f2", "Rasiya", "Tushar Joshi", { album: "Brahmastra" })];
let albums = L.albumsOf(film);
assert.equal(albums.length, 1);
assert.deepEqual([albums[0].local, albums[0].online, albums[0].songs.map((a) => a.id).sort()], [true, true, ["embed:" + v(2), "f1", "f2"].sort()]);
albums = L.albumsOf([yt(v(3), "A", "Queen", { album: "Greatest Hits", cover: "q" }), yt(v(4), "B", "ABBA", { album: "Greatest Hits", cover: "a" }), yt(v(5), "Video", "X")]);
assert.deepEqual(albums.map((a) => a.artist), ["Queen", "ABBA"]);
assert.deepEqual(L.sortedAlbums(albums, "artist").map((a) => a.artist), ["ABBA", "Queen"]);

// Searching, in Hindi too: different vowels are different words.
const songs = [file("1", "Tum Hi Ho", "Arijit Singh"), file("2", "दिल", "A"), file("3", "दाल", "B"), file("4", "Déjà vu", "C")];
assert.deepEqual(L.matching(songs, "arijit tum").map((a) => a.id), ["1"]);
assert.deepEqual(L.matching(songs, "दिल").map((a) => a.id), ["2"]);
assert.deepEqual(L.matching(songs, "deja").map((a) => a.id), ["4"]);
assert.deepEqual(L.sorted([file("a", "Song 10", "x"), file("b", "song 2", "x"), file("c", "", "x")], "title").map((a) => a.id), ["b", "a", "c"]);
assert.deepEqual(L.sorted(songs, "most", { 3: { n: 5 }, 1: { n: 2 } }).slice(0, 2).map((a) => a.id), ["3", "1"]);

// Duplicates: same recording only, best copy first.
const dup = L.duplicatesOf([file("m", "Tum Hi Ho", "Arijit Singh", { size: 4 }), file("fl", "Tum Hi Ho!", "Arijit Singh", { size: 30, quality: "Lossless", duration: 201 }),
  file("live", "Tum Hi Ho (Live)", "Arijit Singh"), file("long", "Tum Hi Ho", "Arijit Singh", { duration: 320 }), file("cover", "Tum Hi Ho", "Someone Else"), yt(v(6), "Tum Hi Ho", "Arijit Singh")]);
assert.deepEqual(dup.map((g) => g.map((a) => a.id)), [["fl", "m"]]);

// Smart playlists.
const now = 1e12, day = 86400000, plays = { 1: { n: 4, at: now - day }, 2: { n: 1, at: now - 40 * day } };
const smart = (rules, more) => L.smartSongs({ rules, ...more }, songs, { likes: ["1", "2"], plays, now, moods: { Chill: [yt(v(7), "Chill song", "Z"), songs[2]] } }).map((a) => a.id);
assert.deepEqual(smart([{ field: "liked", value: "yes" }, { field: "notWithin", value: "30" }]), ["2"]);
assert.deepEqual(smart([{ field: "within", value: 30 }]), ["1"]);
assert.deepEqual(smart([{ field: "mood", value: "Chill" }]).sort(), ["3", "embed:" + v(7)]);
assert.deepEqual(smart([{ field: "mood", value: "Chill" }, { field: "liked", value: "yes" }]), []);
assert.deepEqual(smart([{ field: "times", value: 3 }, { field: "artist", value: "b" }], { match: "any" }).sort(), ["1", "3"]);
assert.deepEqual(smart([{ field: "artist", value: "" }]), [], "an unfinished rule doesn't match everything");
assert.equal(smart([{ field: "liked", value: "no" }], { limit: 1 }).length, 1);

// What ARIA learned.
const taste = { 1: 5, "1h2": 3, 2: -2, 9: 4 }, find = (i) => songs.find((a) => a.id === i);
assert.deepEqual(L.learned(taste, find).songs.map((s) => [s.id, s.value]), [["1", 5], ["2", -2]]);
assert.deepEqual(L.forget(taste, ["1"]), { 2: -2, 9: 4 });

// Backups: survive a round trip, add without removing, refuse strange files.
const state = { likes: ["embed:" + v(1)], lists: { Gym: ["embed:" + v(2)] }, smart: {}, history: [], taste: { a: 1 }, radioFeedback: [], followedArtists: ["X"], plays: { a: { n: 3, at: 5 } }, edits: {},
  catalog: { ["embed:" + v(1)]: film[0], ["embed:" + v(2)]: film[1], ["embed:" + v(9)]: yt(v(9), "unused", "x") } };
const back = L.readBackup(L.makeBackup(state)).data;
assert.deepEqual(Object.keys(back.catalog).length, 2);
const merged = L.mergeBackup({ ...state, likes: ["mine"], lists: { Gym: ["z"], Mine: ["y"] }, plays: { a: { n: 1, at: 9 } } }, back);
assert.deepEqual([merged.likes, merged.lists, merged.plays.a], [["mine", "embed:" + v(1)], { Gym: ["z", "embed:" + v(2)], Mine: ["y"] }, { n: 3, at: 9 }]);
assert.throws(() => L.readBackup("hello"), /isn't an ARIA backup/);
assert.throws(() => L.readBackup('{"app":"Other","data":{}}'), /isn't an ARIA backup/);
const odd = L.readBackup(JSON.stringify({ app: "ARIA", version: 1, data: { likes: "x", lists: { a: 5 }, catalog: { q: { id: "q", src: "https://elsewhere/x.mp3" } } } })).data;
assert.deepEqual([odd.likes, odd.lists, odd.catalog], [[], {}, {}]);

// Links.
const link = L.listLink("https://a", "Gym, रात & more", [...film]);
assert.deepEqual([link.count, link.left], [2, 2]);
assert.deepEqual(L.readLink(new URL(link.url).hash), { kind: "playlist", name: "Gym, रात & more", ids: [v(1), v(2)] });
assert.deepEqual(L.readLink(new URL(L.queueLink("https://a", film[0], 83.7, [film[1], film[2]]).url).hash), { kind: "queue", at: 83, ids: [v(1), v(2)] });
for (const bad of ["", "#queue=5", "#queue=5,<script>", "#playlist=x,short", "#other=1," + v(1)]) assert.equal(L.readLink(bad), null);
assert.equal(L.readLink("#playlist=%E0%A4%A," + v(1)).name, "Shared playlist");
console.log("Albums, sorting, duplicates, smart playlists, taste, backups and links passed");

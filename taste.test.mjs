// What ARIA learns by itself: node taste.test.mjs
import assert from "node:assert/strict";
import { discoveries, explore, profile, recommend, seedsFor, sortShelves } from "./taste.mjs";
import { mixes, stationFor } from "./radio.mjs";
const DAY = 86400000, now = Date.now();
const song = (id, artist, more = {}) => ({ id, src: id, video: id, title: "Song " + id, artist, ...more });
const all = new Map(), add = (...a) => { all.set(a[0], song(...a)); return all.get(a[0]); }, find = (i) => all.get(i);
add("a1", "Arijit"); add("a2", "Arijit"); add("k1", "Karan"); add("b1", "Badshah"); add("old", "Old Band"); add("yt", "Pritam");
const me = profile({ likes: ["a1"], plays: { a2: { n: 5, at: now }, k1: { n: 5, at: now }, old: { n: 5, at: now - 200 * DAY } }, taste: { a2: 5, b1: -3, "b1h2": -3, k1: 2 }, youtube: { likes: [find("yt")], lists: [] }, find, now });
const s = (i) => me.songs.get(i) || 0, artist = (n) => me.artists.get("@" + n) || 0;
assert.ok(s("a2") > s("k1") && s("k1") > s("old"), "finished and recent songs count most");
assert.ok(s("b1") < 0 && artist("badshah") < 0, "skips count against");
assert.ok(artist("arijit") > artist("karan"), "artists add up");
assert.ok(s("yt") > 0, "YouTube likes count");
assert.deepEqual(new Set(seedsFor(me, { find, hidden: ["@karan"], day: 3 }).map((a) => a.artist)), new Set(["Arijit", "Pritam"].concat(s("old") >= 0.7 ? ["Old Band"] : [])), "one song per artist, none that are hidden or skipped");

const radio = (n, artists) => artists.map((x, i) => song(n + i, x, { related: true, radioMatch: true }));
const shared = song("both", "New One", { radioMatch: true });
const radios = [{ seed: find("a1"), tracks: [...radio("r", Array(10).fill(0).map((_, i) => "New " + i)), shared] }, { seed: find("k1"), tracks: [...radio("q", ["Badshah", "Arijit", ...Array(8).fill("Loud")]), shared] }];
const picks = recommend(radios, me, { hidden: ["@new 3"], recent: [song("x", "y", { title: "Song r0" })] }), names = picks.map((x) => x.a.id);
assert.ok(!names.includes("r3") && !names.includes("r0"), "not what is hidden or was just played");
assert.ok(names.indexOf("both") < names.indexOf("r9"), "follows two favourites");
assert.ok(names.indexOf("q1") < names.indexOf("q0"), "a favourite artist before a skipped one");
assert.ok(picks.slice(0, 8).filter((x) => x.a.artist === "Loud").length < 5, "no artist takes over");
assert.ok(!discoveries(picks, me, ["r1"]).some((a) => a.id === "r1"));
assert.equal(sortShelves([{ title: "x", tracks: [song(1, "Nobody")] }, { title: "y", tracks: [song(2, "Arijit")] }], me)[0].title, "y");
assert.equal(explore(45, { fresh: true, delta: 2 }), 48); assert.equal(explore(16, { fresh: true, delta: -1 }), 15); assert.equal(explore(45, { fresh: false, delta: -1 }), 45);

const next = stationFor(find("a1"), radio("z", ["Badshah", "Someone", "Karan"]), { past: [], likes: [], find, dial: 45, score: s, hidden: [], artists: me.artists }).map((x) => x.a.artist);
assert.deepEqual(next, ["Karan", "Someone", "Badshah"], "autoplay leans to what the listener likes");
const list = mixes({ history: [find("a1"), find("k1"), find("old")], station: [], trending: [], seed: find("a1"), score: s, hidden: [], picks, radios, discover: discoveries(picks, me, []), plays: {} }).map((m) => m.title);
for (const title of ["Your daily mix", "Arijit mix", "Karan mix", "Discover weekly"]) assert.ok(list.includes(title), title + " in " + list);
console.log("Learning, seeds, recommendations, discoveries and mixes passed");

import {test} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
const html=fs.readFileSync("index.html","utf8");
const css=fs.readFileSync("css/home-sanare-hero.css","utf8");
const js=fs.readFileSync("js/home-sanare-hero.js","utf8");
test("Original map and standalone vector are local, homepage-only and present",()=>{
 for (const asset of ["assets/OldEdinburgh.jpg","assets/sanare-doctor-silhouette.svg"]) assert.ok(fs.statSync(asset).size>100);
 assert.match(css,/body\.home-page #header-placeholder \.hero/);
 assert.match(css,/url\("\/assets\/OldEdinburgh\.jpg"\)/);
 assert.doesNotMatch(css,/forest\.png/);
 assert.match(html,/home-sanare-hero\.css/);
 assert.match(html,/home-sanare-hero\.js/);
 assert.ok(fs.existsSync("pages/newsletter.html"));
 assert.ok(fs.existsSync("pages/start-here.html"));
 assert.equal((html.match(/<h1\b/g)||[]).length,1);
});
test("Existing public journeys remain present",()=>{
 for (const marker of ["home-indie-bookshops","home-dispatches","the-black-bothy","holdfast-home-feature","Direct Editions Desk","footer-placeholder"]) assert.ok(html.includes(marker),marker);
});
test("Motion is decorative, opt-out available, script syntax valid",()=>{
 assert.doesNotThrow(()=>new vm.Script(js));
 assert.match(html,/sanare-atmosphere" aria-hidden="true"/);
 assert.match(html,/sanare-motion-toggle" type="button" aria-pressed="true" hidden/);
 assert.match(css,/prefers-reduced-motion: reduce/);
 assert.match(css,/animation: none !important/);
 assert.match(js,/document\.hidden/);
 assert.match(js,/IntersectionObserver/);
 assert.match(js,/enabled = !enabled/);
 assert.doesNotMatch(html,/autoplay/);
});

import {test} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
const html=fs.readFileSync("index.html","utf8");
const css=fs.readFileSync("css/home-sanare-hero.css","utf8");
const js=fs.readFileSync("js/home-sanare-hero.js","utf8");
test("Original map and supplied plague doctor PNG are local, homepage-only and present",()=>{
 for (const asset of ["assets/OldEdinburgh.jpg","assets/PlagueDoctor.png"]) assert.ok(fs.statSync(asset).size>100);
 assert.match(css,/body\.home-page #header-placeholder \.hero/);
 assert.match(css,/url\("\/assets\/OldEdinburgh\.jpg"\)/);
 assert.match(css,/url\("\/assets\/PlagueDoctor\.png"\)/);
 assert.doesNotMatch(css,/sanare-doctor-silhouette\.svg/);
 assert.match(css,/mask-image:\s*radial-gradient/);
 assert.match(css,/filter:\s*grayscale\(1\) sepia/);
 const png = fs.readFileSync("assets/PlagueDoctor.png");
 assert.deepEqual([...png.subarray(0,8)],[137,80,78,71,13,10,26,10]);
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
 assert.match(html,/sanare-motion-toggle" type="button" aria-pressed="false" hidden/);
 assert.match(css,/prefers-reduced-motion: reduce/);
 assert.match(css,/animation: none !important/);
 assert.match(js,/document\.hidden/);
 assert.match(js,/IntersectionObserver/);
 assert.match(js,/enabled = !enabled/);
 assert.doesNotMatch(html,/autoplay/);
});

test("Apparition is restrained: synchronized 45-second cycle, dark grading and brief low-opacity peak",()=>{
 assert.match(css,/sanare-presence 45s linear infinite/);
 assert.match(css,/sanare-tear 45s linear infinite/);
 assert.match(css,/brightness\(\.34\) contrast\(1\.02\)/);
 assert.match(css,/29\.1%, 29\.5% \{ opacity: \.23;/);
 assert.match(css,/28%, 30\.8%, 100% \{ opacity: 0;/);
 assert.match(css,/29\.1% \{ opacity: \.08; transform: translateX\(-4px\)/);
 assert.match(html,/home-sanare-hero\.css\?v=20261211-composition/);
});

test("Composition keeps the control outside the hero, title balanced and apparition lower",()=>{
 const template=html.match(/<template id="sanare-hero-template">([\s\S]*?)<\/template>/)[1];
 assert.doesNotMatch(template,/sanare-motion-toggle/);
 assert.match(html,/<div class="sanare-motion-controls" hidden>/);
 assert.match(js,/button\?\.addEventListener\("click"/);
 assert.match(css,/inset: 30% 3% -9% 48%/);
 assert.match(css,/inset: 38% 0 -6%/);
 assert.match(css,/flex-wrap: nowrap; justify-content: center; align-items: baseline/);
 assert.match(css,/flex-direction: column; align-items: center/);
});

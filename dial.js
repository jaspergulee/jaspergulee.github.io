/* Every part of the page has a line beside its name. While the part is closed the line lies flat. A click makes it crackle, and it settles into a waveform of its own.
   The line of the first part settles into the dial: a wave that changes with the story under the needle. */
const { PI, sin, cos, exp, tanh, abs, min, max, round, floor, ceil, random } = Math;
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const between = (a, b, t) => a + (b - a) * t, smooth = t => { t = min(1, max(0, t)); return t * t * (3 - 2 * t); };
const bump = (p, place, width) => exp(-(((p - place) / width) ** 2));

/* the waveforms: how high the line is, about -1 to 1, at place t (0 to 1) of a line with room for n waves */
const WAVEFORMS = {
  sine: (t, n) => sin(2 * PI * t * round(n)),
  square: (t, n) => .85 * tanh(9 * sin(2 * PI * t * round(n))),
  saw: (t, n) => 2 * ((t * ceil(1.2 * n) + .5) % 1) - 1,
  chirp: (t, n) => sin(2 * PI * round(1.6 * n) * (.2 * t + .8 * t * t)),
  heart: (t, n) => { const p = t * round(n / 2) % 1; return .2 * bump(p, .2, .04) - .25 * bump(p, .36, .015) + 1.5 * bump(p, .4, .017) - .6 * bump(p, .44, .017) + .35 * bump(p, .64, .06); },
};

/* everything that moves: a movement calls step with a number that goes from 0 to 1 */
const moves = new Map(); let raf = 0;
function move(key, line, ms, step) {
  if (calm) { step(1); draw(line); return; }
  moves.set(key, { line, ms, step, t0: performance.now() }); raf ||= requestAnimationFrame(frame);
}
function frame(now) {
  const lines = new Set();
  for (const [key, m] of moves) { const t = min(1, max(0, (now - m.t0) / m.ms)); m.step(t); lines.add(m.line); if (t === 1) moves.delete(key); }
  for (const line of lines) { if (now - line.fresh > 42) { line.grain = grain(line.W); line.flicker = random(); line.fresh = now; } draw(line); }
  raf = moves.size ? requestAnimationFrame(frame) : 0;
}
function grain(width) {   // a piece of static with a point every 4 pixels: jagged, and louder in a few places
  const n = ceil(width / 4) + 2, loud = Array.from({ length: ceil(n / 36) }, () => [n * random(), 4 + 14 * random()]);
  return Array.from({ length: n }, (_, i) => (2 * random() - 1) * min(1, .16 + loud.reduce((sum, [place, size]) => sum + bump(i, place, size), 0)));
}

/* the lines */
const list = document.getElementById("stories"), HIGH = 17;
const lines = [...document.querySelectorAll("details")].map((part, i) => {
  const name = part.querySelector("summary"), slot = name.appendChild(document.createElement("i")), cv = name.appendChild(document.createElement("canvas"));
  cv.setAttribute("aria-hidden", "true");
  const line = { part, name, slot, cv, pen: cv.getContext("2d"), form: WAVEFORMS[part.dataset.wave] || WAVEFORMS.sine, on: +part.open, near: 0, noise: 0, grain: [], flicker: 0, fresh: 0 };
  part.addEventListener("toggle", () => turn(line, i));
  for (const [event, to] of [["pointerenter", 1], ["pointerleave", 0]]) name.addEventListener(event, e => { if (e.pointerType !== "mouse") return; const from = line.near; move("near" + i, line, 260, t => { line.near = between(from, to, smooth(t)); }); });
  return line;
});
const about = lines.find(line => line.part.contains(list));

function turn(line, i) {   // open: static, then the waveform. closed: a little static, then flat
  const from = line.on, to = +line.part.open;
  move("turn" + i, line, to ? 1000 : 480, t => {
    line.on = between(from, to, smooth(to ? (t - .34) / .5 : t / .7));
    line.noise = to ? smooth(t / .05) * (1 - smooth((t - .42) / .42)) : .5 * sin(PI * t);
  });
}
function fit(line) {   // measure the place of the line again
  const { name, slot, cv, pen } = line, d = min(2, devicePixelRatio || 1), all = name.getBoundingClientRect(), place = slot.getBoundingClientRect();
  const W = name.offsetWidth, row = name.offsetHeight, H = row + (line === about ? parseFloat(getComputedStyle(name).getPropertyValue("--dial")) : 0);   // the first line needs the room of the dial below it
  Object.assign(line, { W, H, row, left: place.left - all.left, right: place.right - all.left, y: round(place.top - all.top + place.height / 2) });
  cv.width = W * d; cv.height = H * d; cv.style.width = W + "px"; cv.style.height = H + "px"; pen.setTransform(d, 0, 0, d, 0, 0); draw(line);
}
function draw(line) {
  const { pen, W, H, on, near, noise, grain } = line, first = line === about, wide = first ? on : 0;   // the first line stretches and drops to the place of the dial
  const a = between(line.left, 0, wide), b = between(line.right, W, wide), mid = between(line.y, line.row + (H - line.row) / 2, wide), n = (line.right - line.left) / 100;
  const level = on * (1 - noise * line.flicker), hint = .22 * near * (1 - on);
  pen.clearRect(0, 0, W, H); pen.beginPath();
  for (let x = a; ; x = min(b, x + 1)) {
    const t = min(1, max(0, ((x - a) / (b - a) - .025) / .95)), k = floor((x - a) / 4);
    const wave = HIGH * (first ? hint : level + hint) * line.form(t, n) + (first ? level * swell(x) : 0);
    const rough = noise > .01 ? noise * HIGH * between(grain[k] || 0, grain[k + 1] || 0, (x - a) / 4 - k) : 0;
    pen.lineTo(x, mid - wave - rough);
    if (x >= b) break;
  }
  pen.globalAlpha = between(.32, 1, min(1, on + near + 3 * noise)); pen.strokeStyle = "#15181d"; pen.lineWidth = 2; pen.lineJoin = "round"; pen.stroke(); pen.globalAlpha = 1;
  if (first) { const tall = (H - line.row) * smooth(2 * on - 1); pen.fillStyle = "#e8401a"; pen.fillRect(round(v * W) - 1.5, mid - tall / 2, 3, tall); mark(); }
}

/* the dial */
const STORIES = [...list.children].map(li => {   // the name goes to the dial; the words and the photos become two blocks
  const b = li.querySelector("b"), words = document.createElement("p"), photos = document.createElement("div");
  b.remove(); photos.append(...li.querySelectorAll("figure")); words.append(...li.childNodes); li.append(words);
  if (photos.children.length) li.append(photos);
  return { name: b.textContent, waves: +li.dataset.waves || 6, li };
});
const N = STORIES.length, at = i => (i + .5) / N, dial = document.createElement("div");
dial.className = "dial"; list.className = "tuned"; list.setAttribute("aria-live", "polite");   // all stories share one place, so nothing below moves
dial.innerHTML = `<input type="range" min="0" max="1000" aria-label="Tune to one of ${N} stories about Jasper"><div class="names"></div>`;
list.before(dial);
const [tune, names] = dial.children;
STORIES.forEach((s, i) => { const b = names.appendChild(document.createElement("button")); b.textContent = s.name; b.style.left = at(i) * 100 + "%"; b.onclick = () => land(i); });

let v = at(0), shown = 0, clear = 1;   // where the needle is, which story, how clearly it is tuned (0 to 1)
const nearest = () => min(N - 1, floor(v * N)), hum = x => (sin(x * .011 + 1.3) + .7 * sin(x * .023 + 4.1) + .5 * sin(x * .041 + 2.2)) / 2.2;
const swell = x => (about.H - about.row) * .35 * (clear * cos((x / about.W - v) * STORIES[shown].waves * 2 * PI) + (1 - clear) * .1 * hum(x + v * about.W));
function show(i) { shown = i; STORIES.forEach((s, n) => s.li.classList.toggle("on", n === i)); tune.setAttribute("aria-valuetext", STORIES[i].name); }
function mark() { STORIES[shown].li.style.opacity = clear; [...names.children].forEach((b, i) => b.setAttribute("aria-pressed", i === shown && clear > .5)); }
function land(i) {   // glide to a story: the old wave settles, the new one rises
  const v0 = v, c0 = clear, from = shown;
  move("land", about, 420 + 480 * abs(at(i) - v), t => {
    const e = smooth(t); v = between(v0, at(i), e); tune.value = v * 1000;
    if (from === i) clear = between(c0, 1, e); else { show(e < .5 ? from : i); clear = e < .5 ? c0 * (1 - 2 * e) : 2 * e - 1; }
  });
}
tune.oninput = () => { moves.delete("land"); v = tune.value / 1000; show(nearest()); clear = smooth(1.2 - abs(v - at(shown)) * N * 2.9); draw(about); };
tune.onchange = () => land(nearest());
tune.onkeydown = e => { const s = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (s) { e.preventDefault(); land(max(0, min(N - 1, nearest() + s))); } };
show(0); tune.value = v * 1000;

/* start: lay the lines, and let each of them crackle softly once when it is first seen */
const resized = new ResizeObserver(all => all.forEach(e => fit(lines.find(line => line.name === e.target))));
const seen = new IntersectionObserver(all => all.forEach(e => {
  if (!e.isIntersecting) return;
  seen.unobserve(e.target); const i = lines.findIndex(line => line.name === e.target), line = lines[i];
  setTimeout(() => { if (!moves.has("turn" + i)) move("turn" + i, line, 600, t => { line.noise = .28 * sin(PI * t); }); }, 500 + 120 * i);
}), { threshold: 1 });
lines.forEach(line => { fit(line); resized.observe(line.name); seen.observe(line.name); });

/* "Email" and "Write to me.": a click shows the address below the word, with a button that copies it. No mail app opens. */
const card = document.getElementById("email"), address = document.createElement("span"), copy = document.createElement("button"); let word, back;
address.append(...card.childNodes); copy.textContent = "Copy"; copy.setAttribute("aria-live", "polite"); card.append(address, copy);
copy.onclick = async () => {
  try { await navigator.clipboard.writeText(address.textContent.trim()); }
  catch { getSelection().selectAllChildren(address); if (!document.execCommand("copy")) return; }   // a browser that does not allow it: mark the address and copy that
  copy.textContent = "Copied"; clearTimeout(back); back = setTimeout(() => { copy.textContent = "Copy"; }, 1800);
};
function place() {   // in line with the left or the right end of the word, whichever is nearer to the edge, so that it fits on every screen
  const r = word.getBoundingClientRect(), W = document.documentElement.clientWidth, right = r.left + r.right > W;
  Object.assign(card.style, { position: "absolute", margin: 0, top: r.bottom + scrollY + 8 + "px", bottom: "auto", left: right ? "auto" : r.left + "px", right: right ? W - r.right + "px" : "auto" });
}
document.querySelectorAll("[popovertarget]").forEach(b => b.addEventListener("click", () => { if (word !== b) card.togglePopover?.(false); word = b; place(); }));
addEventListener("resize", () => word && place());

/* a photo that is not there yet: show its name on this computer, leave no gap online */
const local = location.protocol === "file:" || location.hostname === "localhost";
[...document.images].forEach(img => {
  const miss = () => {
    const box = img.closest("figure, .photo, a"), gap = document.createElement("span");
    if (local) { gap.className = "empty"; gap.textContent = img.getAttribute("src"); img.replaceWith(gap); }
    else { img.remove(); if (!box.querySelector("img")) box.remove(); }
  };
  img.complete && !img.naturalWidth ? miss() : img.addEventListener("error", miss);
});

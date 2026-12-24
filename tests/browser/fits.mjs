// What a person would call broken on the screen in front of them, found from inside the page
export const looksBroken = (page) => page.evaluate(() => {
  const problems = [];
  const root = document.documentElement;
  const wide = root.clientWidth;
  const name = (el) => `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""}${typeof el.className === "string" && el.className ? `.${el.className.trim().split(/\s+/).join(".")}` : ""} "${(el.textContent || el.getAttribute("aria-label") || "").trim().replace(/\s+/g, " ").slice(0, 40)}"`;
  if (root.scrollWidth > wide) problems.push(`the page scrolls sideways: ${root.scrollWidth} in ${wide}`);
  const row = document.querySelector(".site-header .wrap");
  if (row.scrollWidth > row.clientWidth) problems.push(`the header overflows: ${row.scrollWidth} in ${row.clientWidth}`);
  // A list that scrolls down shouldn't slide sideways as well: something in it is too wide
  for (const el of document.querySelectorAll("body *")) {
    if (el.scrollWidth <= el.clientWidth + 1 || !el.checkVisibility({ visibilityProperty: true })) continue;
    const s = getComputedStyle(el);
    if (/auto|scroll/.test(s.overflowX) && /auto|scroll/.test(s.overflowY) && el.scrollHeight > el.clientHeight + 1) problems.push(`slides sideways, ${el.scrollWidth} in ${el.clientWidth}: ${name(el)}`);
  }
  // Inside something that scrolls, being out of its frame is how scrolling works
  const scrolls = (el) => {
    for (let up = el.parentElement; up && up !== document.body; up = up.parentElement) {
      const s = getComputedStyle(up);
      if (/auto|scroll/.test(s.overflowX) && up.scrollWidth > up.clientWidth) return true;
      if (/auto|scroll/.test(s.overflowY) && up.scrollHeight > up.clientHeight) return true;
    }
    return false;
  };
  const texts = new Set();
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const el = walk.currentNode.parentElement;
    if (walk.currentNode.data.trim() && !el.closest("script, style, noscript, svg, option, select, .honeypot, .visually-hidden, .skip") && getComputedStyle(el).textOverflow !== "ellipsis" && !(el.offsetWidth <= 1 && el.offsetHeight <= 1)) texts.add(el);
  }
  for (const el of texts) {
    if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && !el.closest(".reveal")) continue;
    const style = getComputedStyle(el);
    const range = document.createRange();
    range.selectNodeContents(el);
    const box = range.getBoundingClientRect();
    if (box.width < 2 || box.height < 2) continue;
    if ((box.left < -1 || box.right > wide + 1) && !scrolls(el)) problems.push(`off the edge (${Math.round(box.left)} to ${Math.round(box.right)} of ${wide}): ${name(el)}`);
    for (let up = el; up && up !== document.body; up = up.parentElement) {
      const s = getComputedStyle(up);
      if (!/hidden|clip/.test(s.overflowX + s.overflowY) || s.webkitLineClamp > 0) continue;
      const frame = up.getBoundingClientRect();
      if (box.right > frame.right + 2 || box.left < frame.left - 2 || box.bottom > frame.bottom + 3 || box.top < frame.top - 3) { if (!scrolls(el)) problems.push(`cut off by ${name(up)}: ${name(el)}`); break; }
    }
    if (parseFloat(style.fontSize) < 10) problems.push(`tiny text, ${style.fontSize}: ${name(el)}`);
  }
  for (const el of document.querySelectorAll("a[href], button, select, input:not([type=hidden]), textarea, summary, [role=tab], [role=slider]")) {
    if (!el.checkVisibility({ visibilityProperty: true }) || el.closest(".honeypot, .skip")) continue;
    const box = el.getBoundingClientRect();
    if (box.width < 1) continue;
    const inText = el.matches("a") && getComputedStyle(el).display === "inline";
    if (!inText && (box.width < 24 || box.height < 24)) problems.push(`too small to tap, ${Math.round(box.width)}x${Math.round(box.height)}: ${name(el)}`);
  }
  return [...new Set(problems)];
});

// Controls that something else sits on top of, or that can't be scrolled to
export const outOfReach = (page, within = "body") => page.evaluate(async (within) => {
  const problems = [];
  const frame = () => new Promise((r) => requestAnimationFrame(r));
  for (const el of document.querySelector(within).querySelectorAll("a[href], button, select, input:not([type=hidden]), textarea, summary, [role=slider], .hit")) {
    if (!el.checkVisibility({ visibilityProperty: true }) || el.closest(".honeypot, .skip") || el.disabled) continue;
    el.scrollIntoView({ block: "center", inline: "center", behavior: "instant" });
    await frame();
    const box = el.getClientRects()[0];
    if (!box || box.width < 1) continue;
    const at = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    const label = el.closest("label") ?? (el.id ? document.querySelector(`label[for="${el.id}"]`) : null);
    const mine = at && (el.contains(at) || at.contains(el) && at.matches("label, a, button, svg") || label?.contains(at));
    if (!mine) problems.push(`${el.tagName.toLowerCase()}#${el.id}.${el.getAttribute("class")} "${(el.textContent || el.getAttribute("aria-label") || el.dataset.target || "").trim().slice(0, 40)}" is under ${at ? `${at.tagName.toLowerCase()}#${at.id}.${at.getAttribute("class")}` : "nothing: off the screen"}`);
  }
  return problems;
}, within);

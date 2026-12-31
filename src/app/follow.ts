// A box in front of the page (a dialog, the search, the list under the bell) follows what is in it: when a row, a field or an error
// comes or goes, the box grows or shrinks to its new height in place of jumping there. It watches all of them, so a new one does it too.
// What is inside is laid out at its new height from the start (--to, on .inner), so nothing in it squeezes or shows a scrollbar on the way.
const BOX = 'dialog[open]:not(.menulist), .bellbox:not([inert])', height = new WeakMap<Element, number>(), last = new WeakMap<Element, Animation>();
const rest = new ResizeObserver((all) => { for (const { target } of all) if (!target.hasAttribute('data-grows')) height.set(target, (target as HTMLElement).offsetHeight); });
function follow(box: HTMLElement) {
  const was = box.hasAttribute('data-grows') ? box.offsetHeight : height.get(box)!;
  box.removeAttribute('data-grows'); box.style.height = '';
  const to = box.offsetHeight, done = () => { box.removeAttribute('data-grows'); box.style.height = ''; height.set(box, box.offsetHeight); };
  if (Math.abs(to - was) < 2) return done();
  box.style.setProperty('--to', `${to}px`); box.style.height = `${was}px`; box.setAttribute('data-grows', ''); void box.offsetHeight; box.style.height = `${to}px`;
  const run = box.getAnimations().find((a) => (a as CSSTransition).transitionProperty === 'height');
  if (!run) return done();
  last.set(box, run);
  // Typing on starts the next one from where this one is, and then only the newest tidies up.
  void run.finished.catch(() => undefined).then(() => { if (last.get(box) === run) done(); });
}
export function followSizes() {
  const less = matchMedia('(prefers-reduced-motion: reduce)');
  new MutationObserver((changes) => {
    if (less.matches) return;
    for (const box of document.querySelectorAll<HTMLElement>(BOX)) {
      const mine = changes.filter((c) => box.contains(c.target));
      // One that has just opened comes in by itself.
      if (!height.has(box) || mine.some((c) => c.target === box && c.type === 'attributes')) { height.set(box, box.offsetHeight); rest.observe(box); } else if (mine.length) follow(box);
    }
  }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['open'] });
}

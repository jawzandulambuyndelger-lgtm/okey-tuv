import { animate, scroll } from 'motion';

const preference = matchMedia('(prefers-reduced-motion: reduce)');
const easing = [0.22, 1, 0.36, 1];
const active = new Set();
let observer;
let releaseZoom;

function track(animation, cleanup = () => {}) {
  active.add(animation);
  animation.then(() => {
    active.delete(animation);
    cleanup();
  }, () => {
    active.delete(animation);
    cleanup();
  });
}

function reveal(element, { delay = 0, x = 0, y = 16, scale = 1 } = {}) {
  const animation = animate(element, {
    opacity: [0, 1],
    transform: [`translate3d(${x}px, ${y}px, 0) scale(${scale})`, 'none'],
  }, { duration: 0.64, delay, ease: easing });
  track(animation, () => {
    element.style.removeProperty('opacity');
    element.style.removeProperty('transform');
  });
}

function count(statistic) {
  const label = statistic.querySelector('dt');
  const exact = label?.textContent;
  if (!exact || !/\d/.test(exact)) return;
  const animated = document.createElement('span');
  animated.className = 'stat-count is-counting';
  animated.setAttribute('aria-hidden', 'true');
  animated.dataset.final = exact;
  const value = document.createElement('span');
  value.textContent = exact;
  animated.append(value);
  const accessible = document.createElement('span');
  accessible.className = 'sr-only';
  accessible.textContent = exact;
  label.replaceChildren(accessible, animated);
  const formatter = new Intl.NumberFormat('en-US');
  const animation = animate(0, 1, {
    duration: 0.75,
    ease: easing,
    onUpdate(progress) {
      value.textContent = exact.replace(/\d[\d,]*/g, match => {
        const final = Number(match.replaceAll(',', ''));
        const start = final === 2006 ? 1996 : Math.floor(final * 0.65);
        const number = Math.round(start + (final - start) * progress);
        return match.includes(',') ? formatter.format(number) : String(number);
      });
    },
  });
  track(animation, () => {
    value.textContent = exact;
    animated.classList.remove('is-counting');
  });
}

function enableMotion() {
  const options = new Map();
  const watch = (selector, offsets = {}) => {
    for (const element of document.querySelectorAll(selector)) {
      options.set(element, offsets);
      observer.observe(element);
    }
  };
  observer = new IntersectionObserver(entries => {
    const arriving = entries.filter(entry => entry.isIntersecting).map(entry => entry.target);
    arriving.forEach((element, index) => {
      observer.unobserve(element);
      if (preference.matches || element.contains(document.activeElement)) return;
      const { countUp, ...offsets } = options.get(element);
      reveal(element, { delay: Math.min(index, 4) * 0.048, ...offsets });
      if (countUp) count(element);
    });
  }, { threshold: 0.08 });

  const logo = document.querySelector('.header .logo');
  if (logo) reveal(logo, { y: 9 });
  const hero = document.querySelector('.hero');
  if (hero) {
    const sequence = [
      '.hero-label', '#hero-title span', '#hero-title em', '.hero-content > p:not(.eyebrow)', '.hero-content > .actions',
    ];
    sequence.forEach((selector, index) => {
      const element = hero.querySelector(selector);
      if (element && !element.contains(document.activeElement)) reveal(element, { delay: index * 0.067 });
    });
    const media = hero.querySelector('.hero-media');
    const image = media.querySelector('img');
    reveal(media, { y: 16, scale: 0.975, delay: 0.13 });
    if (matchMedia('(pointer: fine)').matches) {
      const zoom = animate(image, { scale: [1, 1.045] }, { ease: 'linear' });
      const detach = scroll(zoom, { target: hero, offset: ['start start', 'end start'] });
      releaseZoom = () => { detach(); zoom.cancel(); };
    }
  }

  watch('.hero-shortcuts > a, main .section-heading, main .page-title, main .card, .brand-card');
  watch('.about > div:first-child', { x: -18, y: 12 });
  watch('.about-brand', { x: 18, y: 12 });
  watch('.about-stats > div', { countUp: true });
  watch('.project-inner > div, .project-page-hero .actions, .project-steps > li, .detail-grid > div, .quote-layout > div');
  watch('.brand-section h2, .faq-inner h1, .accordion > details, .location-inner > div, .map-frame');
  watch('.footer-main > div, .footer-inner');
}

function stopMotion() {
  observer?.disconnect();
  releaseZoom?.();
  releaseZoom = undefined;
  for (const animation of active) {
    animation.complete();
    animation.cancel();
  }
  active.clear();
}

if (!preference.matches) enableMotion();
preference.addEventListener('change', () => {
  if (preference.matches) stopMotion();
});

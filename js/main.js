/* =========================================================
   Ar/Cut — interaction + motion
   Native browser scroll. GSAP ScrollTrigger only reveals content
   as it enters the viewport; it never drives or intercepts scroll.
   ========================================================= */
(function () {
  'use strict';

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hasGsap = typeof gsap !== 'undefined' && typeof ScrollTrigger !== 'undefined';
  if (hasGsap) gsap.registerPlugin(ScrollTrigger);

  const nav = document.getElementById('nav');
  const navToggle = document.getElementById('navToggle');

  /* ---------------------------------------------------------
     Nav
  --------------------------------------------------------- */
  navToggle.addEventListener('click', () => {
    const open = nav.classList.toggle('is-open');
    navToggle.setAttribute('aria-expanded', String(open));
  });

  const onScrollNav = () => nav.classList.toggle('is-stuck', window.scrollY > 40);
  window.addEventListener('scroll', onScrollNav, { passive: true });
  onScrollNav();

  /* Close the mobile menu when a link is followed */
  document.querySelectorAll('.nav__links a, .nav__cta').forEach((a) => {
    a.addEventListener('click', () => {
      nav.classList.remove('is-open');
      navToggle.setAttribute('aria-expanded', 'false');
    });
  });

  /* Active section highlighting */
  if (hasGsap) {
    document.querySelectorAll('.nav__links a').forEach((link) => {
      const section = document.querySelector(link.getAttribute('href'));
      if (!section) return;
      ScrollTrigger.create({
        trigger: section,
        start: 'top 45%',
        end: 'bottom 45%',
        onToggle: (self) => link.classList.toggle('is-active', self.isActive)
      });
    });
  }

  /* ---------------------------------------------------------
     Step 01 visual — build the waveform bars
  --------------------------------------------------------- */
  const wave = document.querySelector('.viz--wave .wave');
  if (wave) {
    const COUNT = 56;
    // Deterministic pseudo-random so the shape is stable between loads
    for (let i = 0; i < COUNT; i++) {
      const n = Math.abs(Math.sin(i * 1.7) * Math.cos(i * 0.41));
      const h = 12 + n * 76;
      const bar = document.createElement('span');
      bar.className = 'bar' + (h > 68 ? ' hot' : '');
      bar.style.height = h.toFixed(0) + 'px';
      wave.appendChild(bar);
    }
  }

  /* ---------------------------------------------------------
     Testimonial marquees — two rows, opposite directions
  --------------------------------------------------------- */
  const marquees = document.querySelectorAll('[data-marquee]');
  if (marquees.length && !reduced) {
    const style = document.createElement('style');
    style.textContent =
      '@keyframes marquee-left{from{transform:translate3d(0,0,0)}to{transform:translate3d(var(--marquee-distance),0,0)}}' +
      '@keyframes marquee-right{from{transform:translate3d(var(--marquee-distance),0,0)}to{transform:translate3d(0,0,0)}}';
    document.head.appendChild(style);

    marquees.forEach((marquee) => {
      const track = marquee.querySelector('.marquee__track');
      const reverse = marquee.classList.contains('marquee--reverse');
      const speed = parseFloat(marquee.dataset.speed) || 50;

      Array.from(track.children).forEach((node) => {
        const clone = node.cloneNode(true);
        clone.setAttribute('aria-hidden', 'true');
        track.appendChild(clone);
      });

      const setSpeed = () => {
        const half = track.scrollWidth / 2;
        track.style.setProperty('--marquee-distance', `-${half}px`);
        track.style.animation =
          `${reverse ? 'marquee-right' : 'marquee-left'} ${half / speed}s linear infinite`;
      };
      setSpeed();
      window.addEventListener('resize', setSpeed);
    });
  }

  /* ---------------------------------------------------------
     Feature slider — native scroll-snap, driven by arrows and dots.
     Stops are counted from the real layout (cards per view changes
     with the breakpoint), so every dot is a position the track can
     actually reach.
  --------------------------------------------------------- */
  const fslider = document.querySelector('[data-fslider]');
  if (fslider) {
    const track = fslider.querySelector('[data-fslider-track]');
    const dotsBox = fslider.querySelector('[data-fslider-dots]');
    const prevBtn = fslider.querySelector('[data-fslider-prev]');
    const nextBtn = fslider.querySelector('[data-fslider-next]');
    const cards = Array.from(track.children);

    const step = () =>
      cards.length > 1 ? cards[1].offsetLeft - cards[0].offsetLeft : cards[0].offsetWidth;
    const maxScroll = () => track.scrollWidth - track.clientWidth;
    const stopCount = () => Math.max(1, Math.round(maxScroll() / step()) + 1);
    const current = () => Math.min(stopCount() - 1, Math.round(track.scrollLeft / step()));

    const goTo = (i) => {
      const target = Math.min(Math.max(i, 0), stopCount() - 1) * step();
      track.scrollTo({ left: Math.min(target, maxScroll()), behavior: reduced ? 'auto' : 'smooth' });
    };

    let dots = [];
    const buildDots = () => {
      const n = stopCount();
      if (dots.length === n) return;
      dotsBox.innerHTML = '';
      dots = Array.from({ length: n }, (_, i) => {
        const dot = document.createElement('button');
        dot.type = 'button';
        dot.className = 'fdot';
        dot.setAttribute('aria-label', 'Go to slide ' + (i + 1) + ' of ' + n);
        dot.addEventListener('click', () => goTo(i));
        dotsBox.appendChild(dot);
        return dot;
      });
    };

    const sync = () => {
      const i = current();
      dots.forEach((dot, n) => {
        const on = n === i;
        dot.classList.toggle('is-active', on);
        dot.setAttribute('aria-current', on ? 'true' : 'false');
      });
      prevBtn.disabled = track.scrollLeft <= 2;
      nextBtn.disabled = track.scrollLeft >= maxScroll() - 2;
    };

    prevBtn.addEventListener('click', () => goTo(current() - 1));
    nextBtn.addEventListener('click', () => goTo(current() + 1));

    let raf = 0;
    track.addEventListener('scroll', () => {
      if (raf) return;
      raf = requestAnimationFrame(() => { raf = 0; sync(); });
    }, { passive: true });

    const layout = () => { buildDots(); sync(); };
    window.addEventListener('resize', layout);
    layout();
    if (document.fonts) document.fonts.ready.then(layout);
  }

  /* ---------------------------------------------------------
     FAQ accordion
  --------------------------------------------------------- */
  document.querySelectorAll('[data-faq] .faq__item').forEach((item) => {
    const btn = item.querySelector('.faq__q');
    btn.addEventListener('click', () => {
      const open = item.classList.contains('is-open');
      item.parentElement.querySelectorAll('.faq__item.is-open').forEach((other) => {
        other.classList.remove('is-open');
        other.querySelector('.faq__q').setAttribute('aria-expanded', 'false');
      });
      if (!open) {
        item.classList.add('is-open');
        btn.setAttribute('aria-expanded', 'true');
      }
      if (hasGsap) ScrollTrigger.refresh();
    });
  });

  /* ---------------------------------------------------------
     Motion
  --------------------------------------------------------- */
  if (hasGsap && !reduced) {
    /* Hero load sequence */
    gsap.timeline({ delay: 0.35, defaults: { ease: 'power3.out' } })
      .from('.nav', { opacity: 0, y: -18, duration: 0.9 })
      .from('.hero__device', { opacity: 0, x: 48, duration: 1.2 }, '-=0.55')
      .from('.hero__cta > *', { opacity: 0, y: 20, duration: 0.8, stagger: 0.1 }, '-=0.7')
      .from('.strip-band .wrap > *', { opacity: 0, y: 16, duration: 0.7, stagger: 0.08 }, '-=0.5');

    /* The cut — the blade draws across as the divider enters.
       Direction comes from the CSS transform-origin. */
    gsap.utils.toArray('.cut').forEach((cut) => {
      gsap.fromTo(
        cut.querySelector('.cut__line'),
        { scaleX: 0 },
        {
          scrollTrigger: { trigger: cut, start: 'top 92%', end: 'bottom 55%', scrub: 0.6 },
          scaleX: 1,
          ease: 'none'
        }
      );
      gsap.to(cut.querySelector('.cut__tag'), {
        scrollTrigger: { trigger: cut, start: 'top 62%' },
        opacity: 1,
        duration: 0.6,
        ease: 'power2.out'
      });
    });

    /* Section headings clip open, left to right — same gesture as the cut */
    gsap.utils.toArray('.reveal-clip').forEach((el) => {
      gsap.from(el, {
        scrollTrigger: { trigger: el, start: 'top 88%' },
        clipPath: 'inset(0 100% 0 0)',
        duration: 1.1,
        ease: 'power4.inOut'
      });
    });

    /* Eyebrows, marks and ledes */
    gsap.utils.toArray('.head').forEach((head) => {
      const bits = head.querySelectorAll('.eyebrow, .lede, .head__mark');
      if (!bits.length) return;
      gsap.from(bits, {
        scrollTrigger: { trigger: head, start: 'top 85%' },
        opacity: 0,
        y: 16,
        duration: 0.75,
        stagger: 0.1,
        ease: 'power2.out'
      });
    });

    /* Product shot rises and settles, then drifts gently on scroll */
    gsap.from('.shot', {
      scrollTrigger: { trigger: '.shot', start: 'top 88%' },
      opacity: 0,
      y: 70,
      scale: 0.97,
      duration: 1.2,
      ease: 'power3.out'
    });
    gsap.to('[data-parallax]', {
      scrollTrigger: { trigger: '.shot', start: 'top bottom', end: 'bottom top', scrub: true },
      y: -60,
      ease: 'none'
    });

    /* Steps sweep in from the side they sit on */
    gsap.utils.toArray('.step').forEach((step, i) => {
      gsap.from(step, {
        scrollTrigger: { trigger: step, start: 'top 88%' },
        opacity: 0,
        x: i % 2 === 0 ? -34 : 34,
        duration: 0.9,
        ease: 'power3.out'
      });
    });

    /* Feature cards stagger — clearProps hands the transform back to
       CSS afterwards, or the inline matrix kills the hover lift. */
    gsap.from('.fcard', {
      scrollTrigger: { trigger: '.fslider', start: 'top 82%' },
      opacity: 0,
      y: 54,
      duration: 0.8,
      stagger: 0.1,
      ease: 'power2.out',
      clearProps: 'transform'
    });

    /* Benefits fade through the grid */
    gsap.from('.benefits .benefit', {
      scrollTrigger: { trigger: '.benefits', start: 'top 82%' },
      opacity: 0,
      duration: 0.7,
      stagger: 0.07,
      ease: 'power1.out'
    });

    /* Pricing */
    gsap.from('.plans .plan', {
      scrollTrigger: { trigger: '.plans', start: 'top 80%' },
      opacity: 0,
      y: 46,
      duration: 0.9,
      stagger: 0.12,
      ease: 'power3.out'
    });

    /* FAQ rows */
    gsap.from('.faq__item', {
      scrollTrigger: { trigger: '.faq', start: 'top 84%' },
      opacity: 0,
      y: 20,
      duration: 0.6,
      stagger: 0.06,
      ease: 'power2.out'
    });

    /* Final CTA panel */
    gsap.from('.start', {
      scrollTrigger: { trigger: '.start', start: 'top 85%' },
      opacity: 0,
      y: 50,
      duration: 1,
      ease: 'power3.out'
    });
  }

  /* Counters — run with or without motion preferences */
  if (hasGsap) {
    gsap.utils.toArray('[data-count]').forEach((el) => {
      const target = parseFloat(el.dataset.count);
      const prefix = el.dataset.prefix || '';
      const suffix = el.dataset.suffix || '';
      if (reduced) {
        el.textContent = prefix + target + suffix;
        return;
      }
      const obj = { v: 0 };
      ScrollTrigger.create({
        trigger: el,
        start: 'top 88%',
        once: true,
        onEnter: () =>
          gsap.to(obj, {
            v: target,
            duration: 1.4,
            ease: 'power2.out',
            onUpdate: () => { el.textContent = prefix + Math.round(obj.v) + suffix; }
          })
      });
    });
  }

  /* Recalculate once webfonts land */
  if (hasGsap && document.fonts) {
    document.fonts.ready.then(() => ScrollTrigger.refresh());
  }
})();

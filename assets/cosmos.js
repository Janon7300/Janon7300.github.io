document.documentElement.classList.add('js');

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = window.matchMedia('(pointer: fine)').matches;

/* Mobile menu */
const menuButton = document.querySelector('.menu-button');
const navigation = document.querySelector('#site-nav');

menuButton?.addEventListener('click', () => {
  const isOpen = menuButton.getAttribute('aria-expanded') === 'true';
  menuButton.setAttribute('aria-expanded', String(!isOpen));
  navigation?.classList.toggle('is-open', !isOpen);
});

navigation?.querySelectorAll('a').forEach((link) => {
  link.addEventListener('click', () => {
    menuButton?.setAttribute('aria-expanded', 'false');
    navigation.classList.remove('is-open');
  });
});

/* Shared pointer state for canvas constellation, stardust, aura & continuous orbits */
const pointer = {
  x: window.innerWidth * 0.5,
  y: window.innerHeight * 0.5,
  vx: 0,
  vy: 0,
  active: false,
  nx: 0,
  ny: 0,
};

const auraPos = { x: pointer.x, y: pointer.y };
const ringPos = { x: pointer.x, y: pointer.y };

/* Ambient starfield + crystal shards + constellation lines + stardust trail + click ripple */
(function setupStarfield() {
  const canvas = document.getElementById('starfield');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  let width = 0;
  let height = 0;
  let stars = [];
  let shards = [];
  let glints = [];
  let trail = [];
  let ripples = [];
  let shooting = null;
  let nextShootAt = 0;
  let rafId = 0;
  let running = true;

  function makeShardPts(size) {
    const verts = 4 + Math.floor(Math.random() * 2);
    return Array.from({ length: verts }, (_, k) => {
      const a = (Math.PI * 2 * k) / verts + (Math.random() - 0.5) * 0.55;
      const r = size * (0.55 + Math.random() * 0.65);
      return [Math.cos(a) * r, Math.sin(a) * r];
    });
  }

  function buildScene() {
    const mobile = width < 700;
    const starCount = mobile ? 55 : 115;
    const shardCount = reduceMotion ? 0 : mobile ? 10 : 20;
    const glintCount = reduceMotion ? 0 : mobile ? 4 : 7;

    stars = Array.from({ length: starCount }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: 0.7 + Math.random() * 1.7,
      alpha: 0.25 + Math.random() * 0.65,
      speed: 0.0008 + Math.random() * 0.0022,
      phase: Math.random() * Math.PI * 2,
      color: Math.random() > 0.64 ? '#8ff3ff' : Math.random() > 0.36 ? '#ffd4f0' : '#ffffff',
    }));

    shards = Array.from({ length: shardCount }, () => {
      const size = 4 + Math.random() * 7.5;
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        size,
        pts: makeShardPts(size),
        vx: 0.14 + Math.random() * 0.25,
        vy: -(0.12 + Math.random() * 0.22),
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.012,
      };
    });

    glints = Array.from({ length: glintCount }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      size: 11 + Math.random() * 15,
      start: performance.now() - Math.random() * 3200,
      dur: 2800 + Math.random() * 2200,
    }));

    nextShootAt = performance.now() + 2800 + Math.random() * 2600;
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    buildScene();
    if (reduceMotion) render(0);
  }

  function drawFourPointGlint(x, y, size, alpha, tint = '#8ff3ff') {
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = Math.max(0, alpha);

    const gh = ctx.createLinearGradient(-size, 0, size, 0);
    gh.addColorStop(0, 'rgba(143, 243, 255, 0)');
    gh.addColorStop(0.5, '#ffffff');
    gh.addColorStop(1, 'rgba(255, 154, 213, 0)');
    ctx.fillStyle = gh;
    ctx.fillRect(-size, -0.85, size * 2, 1.7);

    const gv = ctx.createLinearGradient(0, -size * 0.85, 0, size * 0.85);
    gv.addColorStop(0, 'rgba(255, 154, 213, 0)');
    gv.addColorStop(0.5, '#ffffff');
    gv.addColorStop(1, 'rgba(143, 243, 255, 0)');
    ctx.fillStyle = gv;
    ctx.fillRect(-0.85, -size * 0.85, 1.7, size * 1.7);

    const core = ctx.createRadialGradient(0, 0, 0, 0, 0, size * 0.28);
    core.addColorStop(0, '#ffffff');
    core.addColorStop(1, tint);
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function spawnTrail(x, y, vx, vy) {
    if (trail.length > 90) trail.splice(0, trail.length - 90);
    const speed = Math.hypot(vx, vy);
    const count = speed > 18 ? 2 : 1;
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spread = Math.random() * 1.4;
      trail.push({
        x: x + (Math.random() - 0.5) * 6,
        y: y + (Math.random() - 0.5) * 6,
        vx: vx * 0.08 + Math.cos(angle) * spread,
        vy: vy * 0.08 + Math.sin(angle) * spread - 0.25,
        size: 3.5 + Math.random() * 6.5,
        life: 1,
        decay: 0.018 + Math.random() * 0.016,
        rot: Math.random() * Math.PI,
        vrot: (Math.random() - 0.5) * 0.06,
        kind: Math.random() > 0.45 ? 'star' : 'shard',
        color: Math.random() > 0.5 ? '#8ff3ff' : Math.random() > 0.3 ? '#ff9ad5' : '#ffe6a8',
      });
    }
  }

  function spawnRipple(x, y) {
    ripples.push({ x, y, r: 8, maxR: 130, alpha: 0.75 });
    for (let i = 0; i < 14; i++) {
      const a = (Math.PI * 2 * i) / 14 + (Math.random() - 0.5) * 0.25;
      const spd = 1.6 + Math.random() * 3.4;
      trail.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: 4 + Math.random() * 6,
        life: 1,
        decay: 0.02 + Math.random() * 0.014,
        rot: Math.random() * Math.PI,
        vrot: (Math.random() - 0.5) * 0.1,
        kind: i % 2 === 0 ? 'star' : 'shard',
        color: i % 3 === 0 ? '#8ff3ff' : i % 3 === 1 ? '#ff9ad5' : '#ffe6a8',
      });
    }
  }

  function render(now) {
    ctx.clearRect(0, 0, width, height);

    const nearStars = [];
    const linkRadius = 175;
    const linkRadiusSq = linkRadius * linkRadius;

    for (const s of stars) {
      const twinkle = reduceMotion ? s.alpha : s.alpha * (0.5 + 0.5 * Math.sin(now * s.speed + s.phase));
      let sx = s.x;
      let sy = s.y;
      let extraAlpha = 0;

      if (!reduceMotion && finePointer && pointer.active) {
        const dx = pointer.x - s.x;
        const dy = pointer.y - s.y;
        const dSq = dx * dx + dy * dy;
        if (dSq < linkRadiusSq) {
          const dist = Math.sqrt(dSq);
          const k = 1 - dist / linkRadius;
          sx += dx * k * 0.035;
          sy += dy * k * 0.035;
          extraAlpha = k * 0.45;
          nearStars.push({ x: sx, y: sy, k });
        }
      }

      ctx.globalAlpha = Math.min(1, twinkle + extraAlpha);
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(sx, sy, s.r + extraAlpha * 1.4, 0, Math.PI * 2);
      ctx.fill();
    }

    if (!reduceMotion && finePointer && nearStars.length > 0) {
      ctx.lineWidth = 0.85;
      for (let i = 0; i < nearStars.length; i++) {
        const a = nearStars[i];
        const grad = ctx.createLinearGradient(pointer.x, pointer.y, a.x, a.y);
        grad.addColorStop(0, `rgba(143, 243, 255, ${(a.k * 0.52).toFixed(3)})`);
        grad.addColorStop(1, `rgba(255, 154, 213, ${(a.k * 0.22).toFixed(3)})`);
        ctx.strokeStyle = grad;
        ctx.beginPath();
        ctx.moveTo(pointer.x, pointer.y);
        ctx.lineTo(a.x, a.y);
        ctx.stroke();

        for (let j = i + 1; j < nearStars.length; j++) {
          const b = nearStars[j];
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d < 92) {
            ctx.strokeStyle = `rgba(201, 167, 255, ${((1 - d / 92) * 0.22).toFixed(3)})`;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }
      }
    }

    for (const sh of shards) {
      sh.x += sh.vx;
      sh.y += sh.vy;
      sh.rot += sh.vrot;
      if (sh.x > width + 24) sh.x = -20;
      if (sh.y < -24) sh.y = height + 20;

      ctx.save();
      ctx.translate(sh.x, sh.y);
      ctx.rotate(sh.rot);
      const grad = ctx.createLinearGradient(-sh.size, -sh.size, sh.size, sh.size);
      grad.addColorStop(0, 'rgba(143, 243, 255, 0.42)');
      grad.addColorStop(0.5, 'rgba(201, 167, 255, 0.4)');
      grad.addColorStop(1, 'rgba(255, 154, 213, 0.42)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      sh.pts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
      ctx.restore();
    }

    for (const g of glints) {
      const u = (now - g.start) / g.dur;
      if (u >= 1) {
        g.x = Math.random() * width;
        g.y = Math.random() * height;
        g.start = now;
        continue;
      }
      if (u < 0) continue;
      const alpha = Math.sin(u * Math.PI) * 0.85;
      drawFourPointGlint(g.x, g.y, g.size * (0.65 + 0.45 * Math.sin(u * Math.PI)), alpha);
    }

    if (!reduceMotion) {
      if (!shooting && now >= nextShootAt) {
        shooting = {
          x0: -80 + Math.random() * width * 0.65,
          y0: Math.random() * height * 0.45,
          len: 170 + Math.random() * 140,
          dist: width * 0.6 + 240,
          start: now,
          dur: 620,
        };
      }
      if (shooting) {
        const sp = (now - shooting.start) / shooting.dur;
        if (sp >= 1) {
          shooting = null;
          nextShootAt = now + 3800 + Math.random() * 3200;
        } else {
          const angle = 0.56;
          const cos = Math.cos(angle);
          const sin = Math.sin(angle);
          const hx = shooting.x0 + cos * shooting.dist * sp;
          const hy = shooting.y0 + sin * shooting.dist * sp;
          const tx = hx - cos * shooting.len;
          const ty = hy - sin * shooting.len;
          const a = Math.sin(sp * Math.PI);

          ctx.lineCap = 'round';
          ctx.lineWidth = 1.8;
          ctx.strokeStyle = `rgba(255, 80, 170, ${(a * 0.5).toFixed(3)})`;
          ctx.beginPath();
          ctx.moveTo(tx - 2, ty);
          ctx.lineTo(hx - 2, hy);
          ctx.stroke();

          ctx.strokeStyle = `rgba(90, 230, 255, ${(a * 0.5).toFixed(3)})`;
          ctx.beginPath();
          ctx.moveTo(tx + 2, ty);
          ctx.lineTo(hx + 2, hy);
          ctx.stroke();

          const grad = ctx.createLinearGradient(tx, ty, hx, hy);
          grad.addColorStop(0, 'rgba(255, 255, 255, 0)');
          grad.addColorStop(1, `rgba(255, 255, 255, ${(a * 0.9).toFixed(3)})`);
          ctx.strokeStyle = grad;
          ctx.beginPath();
          ctx.moveTo(tx, ty);
          ctx.lineTo(hx, hy);
          ctx.stroke();
        }
      }
    }

    for (let i = trail.length - 1; i >= 0; i--) {
      const p = trail[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vx *= 0.96;
      p.vy *= 0.96;
      p.rot += p.vrot;
      p.life -= p.decay;
      if (p.life <= 0) {
        trail.splice(i, 1);
        continue;
      }
      if (p.kind === 'star') {
        drawFourPointGlint(p.x, p.y, p.size * (0.4 + p.life * 0.8), p.life * 0.9, p.color);
      } else {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = p.life * 0.75;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(0, -p.size * 0.65);
        ctx.lineTo(p.size * 0.45, 0);
        ctx.lineTo(0, p.size * 0.65);
        ctx.lineTo(-p.size * 0.45, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    for (let i = ripples.length - 1; i >= 0; i--) {
      const rp = ripples[i];
      rp.r += (rp.maxR - rp.r) * 0.1 + 1.4;
      rp.alpha *= 0.92;
      if (rp.alpha < 0.02 || rp.r >= rp.maxR) {
        ripples.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = `rgba(255, 80, 170, ${(rp.alpha * 0.55).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(rp.x - 1.5, rp.y, rp.r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = `rgba(143, 243, 255, ${(rp.alpha * 0.75).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(rp.x + 1.5, rp.y, rp.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.globalAlpha = 1;
    if (!reduceMotion && running) {
      rafId = requestAnimationFrame(render);
    }
  }

  window.__cosmosFX = { spawnTrail, spawnRipple };

  resize();
  window.addEventListener('resize', resize);

  if (!reduceMotion) {
    rafId = requestAnimationFrame(render);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        running = false;
        cancelAnimationFrame(rafId);
      } else {
        running = true;
        rafId = requestAnimationFrame(render);
      }
    });
  }
})();

/* Scroll reveal */
const revealItems = document.querySelectorAll('[data-reveal]');
if (reduceMotion || !('IntersectionObserver' in window)) {
  revealItems.forEach((item) => item.classList.add('is-visible'));
} else {
  const revealObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('is-visible');
      revealObserver.unobserve(entry.target);
    });
  }, { threshold: 0.14, rootMargin: '0px 0px -6% 0px' });
  revealItems.forEach((item) => revealObserver.observe(item));
}

/* Active nav highlight by section in view */
(function setupActiveNav() {
  const navLinks = Array.from(document.querySelectorAll('#site-nav a[href^="#"]'));
  if (!navLinks.length || !('IntersectionObserver' in window)) return;
  const linkById = new Map(navLinks.map((a) => [a.getAttribute('href').slice(1), a]));

  const sections = Array.from(linkById.keys())
    .map((id) => document.getElementById(id))
    .filter(Boolean);

  const navObserver = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      navLinks.forEach((l) => l.classList.remove('is-current'));
      const active = linkById.get(entry.target.id);
      if (active) active.classList.add('is-current');
    }
  }, { threshold: 0.35, rootMargin: '-20% 0px -45% 0px' });

  sections.forEach((sec) => navObserver.observe(sec));
})();

/* Seamless scroll-connected orbit gliding + cursor aura + parallax + card spotlight + magnetic buttons */
(function setupMotion() {
  const orbitEl = document.getElementById('orbit-system');
  const welcomeFxEl = document.querySelector('.stage-welcome-fx');
  const blooms = document.querySelectorAll('.bloom');
  const auraEl = document.querySelector('.cursor-aura');
  const ringEl = document.querySelector('.cursor-ring');

  const sectionEls = ['welcome', 'who', 'projects', 'skills', 'contact']
    .map((id) => document.getElementById(id))
    .filter(Boolean);

  function getOrbitTarget() {
    const mobile = window.innerWidth <= 900;
    const vh = window.innerHeight || 1;
    const vw = window.innerWidth || 1;
    const y = window.scrollY;

    // Keyframes mapped to actual section top offsets so orbits glide continuously with ZERO jump
    const stops = [
      { id: 'welcome',  x: 0.50, y: 0.50, s: 1.00, a: 1.00, fx: 1 },
      { id: 'who',      x: mobile ? 0.50 : -0.10, y: mobile ? 0.36 : 0.50, s: 1.02, a: 0.94, fx: 0 },
      { id: 'projects', x: mobile ? 0.50 : -0.16, y: mobile ? 0.36 : 0.48, s: 1.00, a: 0.90, fx: 0 },
      { id: 'skills',   x: mobile ? 0.50 : -0.26, y: 0.56, s: 1.15, a: 0.28, fx: 0 },
      { id: 'contact',  x: 0.50, y: 0.52, s: 1.24, a: 0.22, fx: 0 },
    ].map((k) => {
      const el = document.getElementById(k.id);
      return { ...k, top: el ? el.offsetTop : 0 };
    });

    if (y <= stops[0].top) return { ...stops[0], vw, vh };
    const last = stops[stops.length - 1];
    if (y >= last.top) return { ...last, vw, vh };

    for (let i = 0; i < stops.length - 1; i++) {
      const a = stops[i];
      const b = stops[i + 1];
      if (y >= a.top && y <= b.top) {
        const span = Math.max(1, b.top - a.top);
        const raw = (y - a.top) / span;
        const t = raw * raw * (3 - 2 * raw); // smoothstep
        return {
          x: a.x + (b.x - a.x) * t,
          y: a.y + (b.y - a.y) * t,
          s: a.s + (b.s - a.s) * t,
          a: a.a + (b.a - a.a) * t,
          fx: a.fx + (b.fx - a.fx) * Math.min(1, raw * 1.6),
          vw,
          vh,
        };
      }
    }
    return { ...stops[0], vw, vh };
  }

  const initial = getOrbitTarget();
  const curOrbit = { x: initial.x, y: initial.y, s: initial.s, a: initial.a, fx: initial.fx };
  const smoothP = { nx: 0, ny: 0 };

  function applyOrbit(state, vw, vh, px, py) {
    if (orbitEl) {
      orbitEl.style.setProperty('--orbit-x', `${(state.x * vw + px * 22).toFixed(1)}px`);
      orbitEl.style.setProperty('--orbit-y', `${(state.y * vh + py * 18).toFixed(1)}px`);
      orbitEl.style.setProperty('--orbit-scale', state.s.toFixed(4));
      orbitEl.style.setProperty('--orbit-alpha', state.a.toFixed(3));
    }
    if (welcomeFxEl) {
      welcomeFxEl.style.setProperty('--welcome-fx', Math.max(0, state.fx).toFixed(3));
      welcomeFxEl.style.setProperty('--fx-mx', `${(px * 14).toFixed(1)}px`);
      welcomeFxEl.style.setProperty('--fx-my', `${(py * 12).toFixed(1)}px`);
    }
  }

  applyOrbit(curOrbit, initial.vw, initial.vh, 0, 0);

  if (reduceMotion) {
    window.addEventListener('scroll', () => {
      const target = getOrbitTarget();
      applyOrbit(target, target.vw, target.vh, 0, 0);
    }, { passive: true });
    return;
  }

  if (finePointer) {
    document.body.classList.add('has-pointer');
    let lastTrailAt = 0;

    window.addEventListener('pointermove', (event) => {
      pointer.vx = event.clientX - pointer.x;
      pointer.vy = event.clientY - pointer.y;
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      pointer.active = true;
      pointer.nx = event.clientX / window.innerWidth - 0.5;
      pointer.ny = event.clientY / window.innerHeight - 0.5;
      document.body.classList.add('pointer-active');

      const hovered = event.target?.closest?.('a, button, .project-item, .tag-list li');
      document.body.classList.toggle('cursor-hover', Boolean(hovered));

      const now = performance.now();
      if (now - lastTrailAt > 26 && Math.hypot(pointer.vx, pointer.vy) > 1.5) {
        lastTrailAt = now;
        window.__cosmosFX?.spawnTrail(pointer.x, pointer.y, pointer.vx, pointer.vy);
      }
    }, { passive: true });

    window.addEventListener('pointerdown', (event) => {
      document.body.classList.add('cursor-down');
      window.__cosmosFX?.spawnRipple(event.clientX, event.clientY);
    }, { passive: true });

    window.addEventListener('pointerup', () => {
      document.body.classList.remove('cursor-down');
    }, { passive: true });

    document.addEventListener('pointerleave', () => {
      pointer.active = false;
      document.body.classList.remove('pointer-active', 'cursor-hover', 'cursor-down');
    });

    /* Interactive glass card spotlight + gentle 3D tilt */
    document.querySelectorAll('[data-spotlight]').forEach((card) => {
      card.addEventListener('pointermove', (event) => {
        const rect = card.getBoundingClientRect();
        const x = event.clientX - rect.left;
        const y = event.clientY - rect.top;
        const rx = ((y / rect.height) - 0.5) * -4;
        const ry = ((x / rect.width) - 0.5) * 4;
        card.style.setProperty('--gx', `${x.toFixed(1)}px`);
        card.style.setProperty('--gy', `${y.toFixed(1)}px`);
        card.style.setProperty('--spot-opacity', '1');
        card.style.setProperty('--rx', `${rx.toFixed(2)}deg`);
        card.style.setProperty('--ry', `${ry.toFixed(2)}deg`);
      });

      card.addEventListener('pointerleave', () => {
        card.style.setProperty('--spot-opacity', '0');
        card.style.setProperty('--rx', '0deg');
        card.style.setProperty('--ry', '0deg');
      });
    });

    /* Magnetic CTA buttons */
    document.querySelectorAll('[data-magnetic]').forEach((btn) => {
      btn.addEventListener('pointermove', (event) => {
        const rect = btn.getBoundingClientRect();
        const mx = (event.clientX - (rect.left + rect.width / 2)) * 0.22;
        const my = (event.clientY - (rect.top + rect.height / 2)) * 0.28;
        btn.style.setProperty('--mag-x', `${Math.max(-9, Math.min(9, mx)).toFixed(1)}px`);
        btn.style.setProperty('--mag-y', `${Math.max(-6, Math.min(6, my)).toFixed(1)}px`);
      });

      btn.addEventListener('pointerleave', () => {
        btn.style.setProperty('--mag-x', '0px');
        btn.style.setProperty('--mag-y', '0px');
      });
    });
  }

  /* Unified smooth animation loop: scroll-gliding orbits + cursor aura/ring + blooms */
  function loop() {
    const target = getOrbitTarget();
    curOrbit.x += (target.x - curOrbit.x) * 0.1;
    curOrbit.y += (target.y - curOrbit.y) * 0.1;
    curOrbit.s += (target.s - curOrbit.s) * 0.1;
    curOrbit.a += (target.a - curOrbit.a) * 0.1;
    curOrbit.fx += (target.fx - curOrbit.fx) * 0.12;

    smoothP.nx += (pointer.nx - smoothP.nx) * 0.08;
    smoothP.ny += (pointer.ny - smoothP.ny) * 0.08;

    applyOrbit(curOrbit, target.vw, target.vh, smoothP.nx, smoothP.ny);

    blooms.forEach((bloom, idx) => {
      const strength = (idx % 2 === 0 ? 1 : -1) * 28;
      bloom.style.setProperty('--mx', `${(smoothP.nx * strength).toFixed(1)}px`);
      bloom.style.setProperty('--my', `${(smoothP.ny * strength).toFixed(1)}px`);
    });

    if (finePointer) {
      auraPos.x += (pointer.x - auraPos.x) * 0.1;
      auraPos.y += (pointer.y - auraPos.y) * 0.1;
      ringPos.x += (pointer.x - ringPos.x) * 0.22;
      ringPos.y += (pointer.y - ringPos.y) * 0.22;

      if (auraEl) {
        auraEl.style.transform = `translate3d(${auraPos.x.toFixed(1)}px, ${auraPos.y.toFixed(1)}px, 0)`;
      }
      if (ringEl) {
        ringEl.style.transform = `translate3d(${ringPos.x.toFixed(1)}px, ${ringPos.y.toFixed(1)}px, 0)`;
      }
    }

    requestAnimationFrame(loop);
  }

  requestAnimationFrame(loop);
})();

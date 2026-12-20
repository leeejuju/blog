const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const colors = ['#ffc857', '#87b48b', '#ee9368', '#a4c9dc', '#f9e9b6', '#578970'];
const active = new Set<HTMLCanvasElement>();
const duration = 770;
const storageKey = 'juju-click-pixels';

function createBurst(x: number, y: number) {
  const pixels = Array.from({ length: 14 }, (_, i) => ({
    vx: (i % 2 ? 1 : -1) * (15 + Math.random() * 130),
    vy: Math.random() * 245 - 220,
    size: 3 + Math.floor(Math.random() * 5),
    color: colors[i % colors.length],
    lifetime: duration - Math.random() * 190,
  }));
  return { x, y, pixels, start: Date.now() };
}

type Burst = ReturnType<typeof createBurst>;

function scatter({ x, y, pixels, start }: Burst) {
  const age = Date.now() - start;
  if (age < 0 || age >= duration || reducedMotion.matches) return;

  // A small transparent patch around the click, with extra room for the fall.
  const canvas = document.createElement('canvas');
  canvas.width = 240;
  canvas.height = 340;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = `position:fixed;pointer-events:none;z-index:1000;left:${x - 120}px;top:${y - 40}px`;
  if (active.size >= 5) {
    const oldest = active.values().next().value!;
    oldest.remove();
    active.delete(oldest);
  }
  active.add(canvas);
  document.body.append(canvas);

  const origin = performance.now() - age;
  const draw = (now: number) => {
    const elapsed = Math.max(0, now - origin);
    if (elapsed >= duration || !canvas.isConnected || reducedMotion.matches) {
      active.delete(canvas);
      canvas.remove();
      return;
    }

    const t = elapsed / 1000;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const pixel of pixels) {
      if (elapsed >= pixel.lifetime) continue;
      const fade = Math.min(1, (pixel.lifetime - elapsed) / 200);
      const size = Math.ceil(pixel.size * fade);
      // Integer coordinates keep the edges sharp along the parabolic path.
      const left = Math.round(120 + pixel.vx * t - size / 2);
      const top = Math.round(40 + pixel.vy * t + 455 * t * t - size / 2);
      ctx.globalAlpha = fade;
      ctx.fillStyle = '#25271f';
      ctx.fillRect(left, top, size, size);
      if (size > 2) {
        ctx.fillStyle = pixel.color;
        ctx.fillRect(left + 1, top + 1, size - 2, size - 2);
      }
    }
    requestAnimationFrame(draw);
  };
  requestAnimationFrame(draw);
}

let pending: Burst | undefined;
document.addEventListener('click', event => {
  pending = undefined;
  if (event.button !== 0 || event.detail === 0 || reducedMotion.matches) return;
  const target = event.target;
  if (!(target instanceof Element) || target.closest('input, textarea, select, [contenteditable]')) return;

  const burst = createBurst(event.clientX, event.clientY);
  scatter(burst);
  const link = target.closest('a');
  if (link?.origin === location.origin && !link.target && link.pathname.endsWith('/') ||
      target.closest('[data-random]')) {
    pending = burst;
  }
}, { passive: true });

// Pass only the unfinished burst to the next document without delaying navigation.
window.addEventListener('pagehide', () => {
  if (pending && Date.now() - pending.start < duration) {
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(pending));
    } catch {
      // Storage is optional for this effect.
    }
  }
  pending = undefined;
  active.forEach(canvas => canvas.remove());
  active.clear();
});
window.addEventListener('pageshow', () => {
  try {
    const saved = sessionStorage.getItem(storageKey);
    if (!saved) return;
    sessionStorage.removeItem(storageKey);
    scatter(JSON.parse(saved));
  } catch {
    // A blocked or invalid entry should never affect the page.
  }
});

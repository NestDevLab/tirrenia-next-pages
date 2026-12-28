// Interactive map of the platform: Tirrenia Bot in the middle, six areas around it.
// Choosing an area moves the map into a dock and opens that area's scene in its place.

const TAU = Math.PI * 2;
const lerp = (from, to, amount) => from + (to - from) * amount;

function spring(value) {
  return { value, target: value, velocity: 0 };
}

function step(item, dt, stiffness = 120, damping = 17) {
  item.velocity += ((item.target - item.value) * stiffness - item.velocity * damping) * dt;
  item.value += item.velocity * dt;
}

function initMap(map) {
  const canvas = map.querySelector('canvas');
  const context = canvas?.getContext('2d');
  const bot = map.querySelector('[data-map-bot]');
  const buttons = [...map.querySelectorAll('[data-creator-ecosystem-node]')];
  const panels = [...map.querySelectorAll('[data-map-panel]')];
  const back = map.querySelector('[data-map-back]');
  if (!context || !bot || !back || buttons.length === 0 || panels.length !== buttons.length) return;

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const nodes = buttons.map((element, index) => ({
    element,
    index,
    x: spring(0),
    y: spring(0),
    scale: spring(0.2),
    phase: index * 1.7,
    releaseAt: 0,
  }));
  const hub = { x: spring(0), y: spring(0), size: spring(120) };
  const eye = { x: spring(0), y: spring(0), spread: spring(1) };
  const ripples = [];

  let width = 0;
  let height = 0;
  let active = -1;
  let started = false;
  let touched = false;
  let visible = false;
  let frame = 0;
  let last = 0;
  let clock = 0;
  let nextHint = 1.8;
  let hintIndex = 0;

  const offsetWithin = (element) => {
    let x = element.offsetWidth / 2;
    let y = element.offsetHeight / 2;
    for (let item = element; item && item !== map; item = item.offsetParent) {
      x += item.offsetLeft;
      y += item.offsetTop;
    }
    return { x, y };
  };

  const layout = () => {
    const narrow = width < 620;
    const centreX = width / 2;
    const centreY = height / 2 - (narrow ? 34 : 14);

    if (active < 0) {
      const radiusX = Math.min(narrow ? width * 0.36 : width * 0.34, 390);
      const radiusY = height * (narrow ? 0.325 : 0.33);
      const turn = narrow ? -Math.PI / 2 : (-Math.PI * 2) / 3;
      nodes.forEach((node) => {
        const angle = turn + (node.index * TAU) / nodes.length;
        node.x.target = started ? centreX + Math.cos(angle) * radiusX : centreX;
        node.y.target = started ? centreY + Math.sin(angle) * radiusY : centreY;
        node.scale.target = started ? 1 : 0.2;
      });
      hub.x.target = centreX;
      hub.y.target = centreY;
      hub.size.target = narrow ? 138 : 184;
      eye.x.target = centreX;
      eye.y.target = centreY;
      eye.spread.target = 1;
      return;
    }

    const dockWidth = Math.min(width - 68, 440);
    nodes.forEach((node) => {
      node.x.target = centreX - dockWidth / 2 + (node.index * dockWidth) / (nodes.length - 1);
      node.y.target = height - 46;
      node.scale.target = node.index === active ? 0.8 : 0.66;
    });
    const slot = offsetWithin(panels[active].querySelector('[data-map-bot-slot]'));
    hub.x.target = slot.x;
    hub.y.target = slot.y;
    hub.size.target = 54;
    const scene = offsetWithin(panels[active].querySelector('[data-map-scene]'));
    eye.x.target = scene.x;
    eye.y.target = scene.y;
    eye.spread.target = 1.25;
  };

  const springs = () => [
    ...nodes.flatMap((node) => [node.x, node.y, node.scale]),
    hub.x, hub.y, hub.size, eye.x, eye.y, eye.spread,
  ];

  const settle = () => {
    springs().forEach((item) => {
      item.value = item.target;
      item.velocity = 0;
    });
  };

  const place = () => {
    nodes.forEach((node) => {
      const drift = active < 0 && !reducedMotion.matches ? 1 : 0;
      node.drawX = node.x.value + Math.sin(clock * 0.6 + node.phase) * 4 * drift;
      node.drawY = node.y.value + Math.cos(clock * 0.5 + node.phase) * 5 * drift;
      node.element.style.transform =
        `translate(${node.drawX.toFixed(2)}px, ${node.drawY.toFixed(2)}px) translate(-50%, -50%) scale(${node.scale.value.toFixed(3)})`;
    });
    const size = Math.max(40, hub.size.value);
    bot.style.width = `${size.toFixed(1)}px`;
    bot.style.height = `${size.toFixed(1)}px`;
    bot.style.transform = `translate(${hub.x.value.toFixed(2)}px, ${hub.y.value.toFixed(2)}px) translate(-50%, -50%)`;
  };

  // Depth contours, like the ones on a chart of the Tyrrhenian Sea, drawn around the focus.
  const drawContours = () => {
    const reach = Math.hypot(width, height) * 0.62;
    const flatten = width > height ? 0.72 : 1.05;
    for (let ring = 1; ring <= 11; ring += 1) {
      const radius = (ring / 11) * reach * eye.spread.value;
      const rough = 0.05 + ring * 0.007;
      context.beginPath();
      for (let point = 0; point <= 90; point += 1) {
        const angle = (point / 90) * TAU;
        const wave =
          Math.sin(angle * 3 + ring * 0.55 + clock * 0.13) * 0.55 +
          Math.sin(angle * 5 - ring * 0.8 - clock * 0.1) * 0.3 +
          Math.sin(angle * 2 + ring * 0.3) * 0.6;
        const distance = radius * (1 + wave * rough);
        const x = eye.x.value + Math.cos(angle) * distance;
        const y = eye.y.value + Math.sin(angle) * distance * flatten;
        if (point === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      }
      context.closePath();
      context.strokeStyle = `rgba(142, 210, 231, ${ring % 4 === 0 ? 0.17 : 0.075})`;
      context.lineWidth = 1;
      context.stroke();
    }
  };

  const drawLinks = () => {
    nodes.forEach((node) => {
      const selected = node.index === active;
      if (active >= 0 && !selected) return;
      const strength = Math.max(0, Math.min(1, (node.scale.value - 0.2) / 0.6));
      const dx = hub.x.value - node.drawX;
      const dy = hub.y.value - node.drawY;
      // In the dock the link drops below the copy before turning towards its area.
      const controlX = active < 0 ? node.drawX + dx / 2 - dy * 0.16 : hub.x.value;
      const controlY = active < 0 ? node.drawY + dy / 2 + dx * 0.16 : node.drawY - 50;

      const line = context.createLinearGradient(node.drawX, node.drawY, hub.x.value, hub.y.value);
      line.addColorStop(0, `rgba(142, 210, 231, ${0.2 * strength})`);
      line.addColorStop(1, `rgba(142, 210, 231, ${0.65 * strength})`);
      context.beginPath();
      context.moveTo(node.drawX, node.drawY);
      context.quadraticCurveTo(controlX, controlY, hub.x.value, hub.y.value);
      context.strokeStyle = line;
      context.lineWidth = selected ? 2 : 1.3;
      context.stroke();

      const count = selected ? 4 : 3;
      for (let index = 0; index < count; index += 1) {
        const t = (clock * 0.2 + index / count + node.phase * 0.13) % 1;
        const x = lerp(lerp(node.drawX, controlX, t), lerp(controlX, hub.x.value, t), t);
        const y = lerp(lerp(node.drawY, controlY, t), lerp(controlY, hub.y.value, t), t);
        const glow = Math.sin(t * Math.PI) * strength;
        context.fillStyle = `rgba(142, 210, 231, ${0.2 * glow})`;
        context.beginPath();
        context.arc(x, y, 6, 0, TAU);
        context.fill();
        context.fillStyle = `rgba(226, 246, 252, ${0.95 * glow})`;
        context.beginPath();
        context.arc(x, y, 1.9, 0, TAU);
        context.fill();
      }
    });
  };

  const drawRipples = (dt) => {
    for (let index = ripples.length - 1; index >= 0; index -= 1) {
      const ripple = ripples[index];
      ripple.age += dt / ripple.life;
      if (ripple.age >= 1) {
        ripples.splice(index, 1);
        continue;
      }
      const eased = 1 - (1 - ripple.age) ** 3;
      context.beginPath();
      context.arc(ripple.x, ripple.y, 30 + eased * ripple.reach, 0, TAU);
      context.strokeStyle = `rgba(${ripple.colour}, ${(1 - ripple.age) * ripple.alpha})`;
      context.lineWidth = 1.5;
      context.stroke();
    }
  };

  const draw = (dt = 0) => {
    context.clearRect(0, 0, width, height);
    drawContours();
    drawRipples(dt);
    drawLinks();
  };

  const tick = (now) => {
    frame = 0;
    const dt = Math.min(0.032, last ? (now - last) / 1000 : 0.016);
    last = now;
    clock += dt;
    nodes.forEach((node) => {
      if (clock < node.releaseAt) return;
      step(node.x, dt, 95, 13);
      step(node.y, dt, 95, 13);
      step(node.scale, dt, 140, 16);
    });
    [hub.x, hub.y, hub.size].forEach((item) => step(item, dt, 130, 19));
    [eye.x, eye.y, eye.spread].forEach((item) => step(item, dt, 26, 10));

    // Until someone tries it, one area at a time shows that it can be pressed.
    if (started && !touched && active < 0 && clock > nextHint) {
      const node = nodes[hintIndex % nodes.length];
      ripples.push({ x: node.drawX, y: node.drawY, age: 0, life: 1.5, reach: 26, alpha: 0.8, colour: '240, 189, 94' });
      hintIndex += 1;
      nextHint = clock + 1.5;
    }

    place();
    draw(dt);
    if (visible) frame = requestAnimationFrame(tick);
  };

  const wake = () => {
    if (reducedMotion.matches) {
      settle();
      place();
      draw();
      return;
    }
    if (visible && !frame) {
      last = 0;
      frame = requestAnimationFrame(tick);
    }
  };

  const select = (index, { focus = false } = {}) => {
    if (index === active) return;
    if (active < 0) reveal();
    const origin = nodes[index >= 0 ? index : active];
    touched = true;
    active = index;
    map.classList.toggle('is-focused', active >= 0);
    back.hidden = active < 0;
    buttons.forEach((button, position) => button.setAttribute('aria-expanded', String(position === active)));
    panels.forEach((panel, position) => {
      const isActive = position === active;
      if (isActive) {
        panel.style.setProperty('--from-x', `${origin.drawX ?? width / 2}px`);
        panel.style.setProperty('--from-y', `${origin.drawY ?? height / 2}px`);
      }
      panel.classList.toggle('is-active', isActive);
    });
    if (!reducedMotion.matches) {
      ripples.push(
        { x: origin.drawX, y: origin.drawY, age: 0, life: 1.1, reach: 420, alpha: 0.5, colour: '142, 210, 231' },
        { x: origin.drawX, y: origin.drawY, age: 0, life: 1.5, reach: 260, alpha: 0.4, colour: '142, 210, 231' },
      );
    }
    layout();
    wake();
    if (focus) origin.element.focus({ preventScroll: true });
  };

  // On a phone the area opens where the map was, so bring all of it on screen.
  const reveal = () => {
    const dock = 88;
    const { top, bottom } = map.getBoundingClientRect();
    const room = window.innerHeight - dock;
    if (top >= 0 && bottom <= room) return;
    window.scrollBy({
      top: top - Math.max(8, (room - height) / 2),
      behavior: reducedMotion.matches ? 'auto' : 'smooth',
    });
  };

  const start = () => {
    if (started) return;
    started = true;
    map.classList.add('is-started');
    nodes.forEach((node, index) => {
      node.releaseAt = clock + 0.15 + index * 0.09;
    });
    nextHint = clock + 2.4;
    layout();
    wake();
  };

  const measure = () => {
    const first = width === 0;
    const changed = map.clientWidth !== width || map.clientHeight !== height;
    if (!changed || map.clientWidth === 0) return;
    width = map.clientWidth;
    height = map.clientHeight;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    layout();
    if (first || reducedMotion.matches) settle();
    place();
    draw();
  };

  buttons.forEach((button, index) => {
    button.addEventListener('click', () => select(index === active ? -1 : index));
    button.addEventListener('keydown', (event) => {
      if (active < 0 || (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft')) return;
      event.preventDefault();
      const move = event.key === 'ArrowRight' ? 1 : -1;
      select((active + move + buttons.length) % buttons.length, { focus: true });
    });
  });
  back.addEventListener('click', () => select(-1, { focus: true }));
  map.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && active >= 0) select(-1, { focus: true });
  });

  let swipe = null;
  map.addEventListener('pointerdown', (event) => {
    swipe = event.pointerType === 'touch' && active >= 0 ? { x: event.clientX, y: event.clientY } : null;
  });
  map.addEventListener('pointerup', (event) => {
    if (!swipe) return;
    const dx = event.clientX - swipe.x;
    const dy = event.clientY - swipe.y;
    swipe = null;
    if (Math.abs(dx) < 56 || Math.abs(dx) < Math.abs(dy) * 1.6) return;
    select((active + (dx < 0 ? 1 : -1) + buttons.length) % buttons.length);
  });
  map.addEventListener('pointercancel', () => {
    swipe = null;
  });

  measure();
  if ('ResizeObserver' in window) new ResizeObserver(measure).observe(map);
  else window.addEventListener('resize', measure, { passive: true });

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      wake();
    }).observe(map);
    const opening = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        opening.disconnect();
        start();
      },
      { threshold: 0.3 },
    );
    opening.observe(map);
  } else {
    visible = true;
    start();
  }
}

function initDemo(demo) {
  const toggles = [...demo.querySelectorAll('[data-demo-toggle]')];
  const [main] = toggles;
  const body = demo.querySelector('[data-demo-body]');
  const label = main?.querySelector('[data-demo-label]');
  if (!main || !body || !label) return;
  let timer = 0;

  const set = (open) => {
    window.clearTimeout(timer);
    main.setAttribute('aria-expanded', String(open));
    label.textContent = open ? main.dataset.closeLabel : main.dataset.openLabel;
    if (open) {
      body.hidden = false;
      void body.offsetHeight;
      demo.classList.add('is-open');
      return;
    }
    demo.classList.remove('is-open');
    timer = window.setTimeout(() => {
      body.hidden = true;
    }, 650);
  };

  set(false);
  body.hidden = true;
  toggles.forEach((toggle) => {
    toggle.addEventListener('click', () => {
      const isMain = toggle === main;
      set(isMain && main.getAttribute('aria-expanded') !== 'true');
      if (isMain) return;
      // Closing from the bottom: drop the demo at once, or the page would shrink under the reader.
      window.clearTimeout(timer);
      body.hidden = true;
      main.focus({ preventScroll: true });
      demo.scrollIntoView({ block: 'center', behavior: 'instant' });
    });
  });
}

document.querySelectorAll('[data-creator-ecosystem]').forEach(initMap);
document.querySelectorAll('[data-platform-demo]').forEach(initDemo);

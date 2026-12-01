/** Start the cached watercolor canvas animation; return its complete teardown. */
export function startButterflies(canvas, frontCanvas) {

    const backCtx = canvas.getContext('2d'), frontCtx = frontCanvas.getContext('2d');
    if (!backCtx || !frontCtx) return () => {};
    let ctx = backCtx;
    let disposed = false;
    const controller = new AbortController();
    const addEventListener = (name, callback, options = {}) =>
      window.addEventListener(name, callback, {...options, signal: controller.signal});
    const TAU = Math.PI * 2;
    let width, height, lastTime = 0, simulationTime = 0, frameId = 0, nextFrameAt = 0;
    const smallDevice = innerWidth < 700 || navigator.hardwareConcurrency <= 4;
    const frameInterval = 1000 / (smallDevice ? 45 : 60);
    let resizePending = false, pointerPending = false, pointerX = 0, pointerY = 0;
    const contentSelector = '.rail-copy, .rail nav, .hero-guide h1, .hero-detail p, .manifesto p, .section-title h2, .case-side img, .case-main h3, .case-main > p, .results, .tool-area h2, .tool-intro, .tool-group h4, .project-card, .contact-guide h2, .contact-guide p, .contact-list, .field-guide footer';
    const perchSelector = '.section-title h2, .case-main h3, .case-side img, .results b, .project-card, .tool-chip, .tool-area h2, .contact-guide h2, .manifesto p, .sarvam-case h3';
    const contentBounds = [], visibleObstacles = [], perchSpots = [], chips = [];
    const root = document.documentElement;
    let nightBlend = root.classList.contains('dark') ? 1 : 0, introBurstDone = false, frameCount = 0;
    let summon = null;
    const hero = {left:0, right:0, top:0, bottom:0, width:0, height:0};
    let scrollWind = 0;
    let previousScrollX = scrollX, previousScrollY = scrollY;
    let nextZoom = 2 + Math.random() * 3;
    let obstacles = [];
    function measureContent() {
      const rail = document.querySelector('.rail');
      if (rail) {
        const r = rail.getBoundingClientRect(), style = getComputedStyle(rail, '::before');
        const fontSize = parseFloat(style.fontSize) || width*.24;
        backCtx.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
        const spacing = parseFloat(style.letterSpacing) || 0;
        const wordWidth = Math.min(width*.94, backCtx.measureText('akshay').width + spacing*5);
        hero.width = Math.max(100,wordWidth); hero.height = fontSize;
        hero.left = r.left+scrollX+(r.width-hero.width)/2; hero.right = hero.left+hero.width;
        hero.top = r.top+scrollY+r.height/2-fontSize*.5; hero.bottom = hero.top+hero.height;
      }
      contentBounds.length = 0;
      for (const element of document.querySelectorAll(contentSelector)) {
        const r = element.getBoundingClientRect();
        contentBounds.push({left:r.left + scrollX, right:r.right + scrollX,
          top:r.top + scrollY, bottom:r.bottom + scrollY, width:r.width, height:r.height});
      }
      obstacles = contentBounds.map(r => ({...r}));
      perchSpots.length = 0;
      for (const element of document.querySelectorAll(perchSelector)) {
        const r = element.getBoundingClientRect();
        if (r.width < 20) continue;
        perchSpots.push({element, left:r.left + scrollX, right:r.right + scrollX,
          top:r.top + scrollY, bottom:r.bottom + scrollY, width:r.width, height:r.height});
      }
      chips.length = 0;
      document.querySelectorAll('.tool-chip').forEach((element, index) => {
        const r = element.getBoundingClientRect();
        chips.push({element, index, group: element.dataset.group || '', lastBrush: -Infinity,
          left:r.left + scrollX, right:r.right + scrollX, top:r.top + scrollY, bottom:r.bottom + scrollY});
      });
      updateScrollBounds();
    }
    function updateScrollBounds() {
      visibleObstacles.length = 0;
      for (let i = 0; i < obstacles.length; i++) {
        const r = obstacles[i], source = contentBounds[i];
        r.left = source.left - scrollX; r.right = source.right - scrollX;
        r.top = source.top - scrollY; r.bottom = source.bottom - scrollY;
        if (r.bottom > 55 && r.top < height - 55) visibleObstacles.push(r);
      }
    }
    const pointer = { x: 0, y: 0, vx: 0, vy: 0, lastMove: -Infinity, active: false, touch: false, expiresAt: Infinity };
    const palettes = ['#d8c5e8', '#edc7cf', '#f1c6af', '#e9d7aa', '#bccfe7', '#2f7d5a'];
    const bodyColors = ['#c1a0dc', '#dfa4b3', '#dfa78b', '#d8bd80', '#98b5da', '#286b4e'];
    const makeButterfly = (i) => ({
      shape: 1, travel: 0, checkAt: 0, detourUntil: 0,
      role: i === 0 ? 'cursor' : i === 1 ? 'shy' : 'hero',
      front: i >= 2 && i % 2 === 0, initialized: false,
      target: {x:0, y:0}, avoidance: {x:0, y:0},
      element: i, anchorIndex: -1, anchorUntil: 0,
      drift: .45 + Math.random() * .35,
      x: Math.random() * innerWidth, y: Math.random() * innerHeight,
      wanderX: Math.random() * innerWidth, wanderY: Math.random() * innerHeight,
      nextWander: 0,
      zoomStart: 0, zoomUntil: 0, zoomX: 0, zoomY: 0,
      vx: 0, vy: 0, angle: i * 2.39996, phase: Math.random() * TAU,
      flapPhase: Math.random() * TAU, flapRate: 6 + Math.random() * 4,
      rhythmRate: .35 + Math.random() * .7, wingDepth: .65 + Math.random() * .3,
      nextGlide: 1 + Math.random() * 4,
      swayRate: .6 + Math.random() * .5, swayPhase: Math.random() * TAU, glideStart: 0, glideUntil: 0,
      radius: 95 + (i % 4) * 27, speed: .35 + Math.random() * .4,
      direction: i % 2 ? 1 : -1, size: i === 0 ? (smallDevice ? 15 : 19) : i === 1 ? (smallDevice ? 11 : 14) : 5.5 + Math.random() * 2.5,
      opacity: i === 0 ? .48 : i === 1 ? .36 : .85,
      color: i < 2 ? palettes[5] : palettes[(i-2) % 5],
      bodyColor: i < 2 ? bodyColors[5] : bodyColors[(i-2) % 5],
      heading: 0, fleeUntil: 0, fleeX: 0, fleeY: 0,
      // Landing, emergence and short-lived burst state.
      perchState: 'free', nextPerch: 0, perchX: 0, perchY: 0, perchUntil: 0, perchedAt: 0,
      approachUntil: 0, perchTilt: 0, landDX: 0, landDY: 0,
      emergeAt: i < 2 ? 1.5 + i * .3 : .8 + Math.random() * 1.1, emerged: false, life: Infinity
    });
    const butterflies = Array.from({ length: smallDevice ? 7 : 10 }, (_, i) => makeButterfly(i));
    // Visitors roam the whole page and land on headings, logos, numbers and cards.
    for (let k = 0; k < (smallDevice ? 2 : 4); k++) {
      const b = makeButterfly(2 + k);
      Object.assign(b, { role: 'visitor', front: false, size: 6.5 + Math.random() * 2.5, opacity: .9,
        emergeAt: 2.2 + k * .5, nextPerch: 4 + k * 2.5 + Math.random() * 3 });
      butterflies.push(b);
    }
    function spawnBurst(x, y, count = 1, spread = 1) {
      const now = simulationTime;
      for (let k = 0; k < count; k++) {
        if (butterflies.length > 80) break;
        const b = makeButterfly(2 + Math.floor(Math.random() * 5));
        const angle = -Math.PI / 2 + (Math.random() - .5) * Math.PI * 1.5 * spread;
        const speed = 110 + Math.random() * 170;
        Object.assign(b, { role: 'burst', front: Math.random() < .5, size: 5 + Math.random() * 3.5, opacity: .92,
          x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
          wanderX: x + Math.cos(angle) * (220 + Math.random() * 260), wanderY: y + Math.sin(angle) * (220 + Math.random() * 200) - 60,
          nextWander: now + 99, emergeAt: now + Math.random() * .25 * Math.min(count, 8) / 8, life: now + 3.4 + Math.random() * 2.4 });
        butterflies.push(b);
      }
    }
    addEventListener('butterflies:burst', (event) => {
      const d = event.detail || {};
      spawnBurst(d.x ?? width / 2, d.y ?? height / 2, d.count || 1, d.spread || 1);
    });
    addEventListener('pointerover', (event) => {
      const element = event.target && event.target.closest && event.target.closest('.project-card, .case');
      if (!element || (summon && summon.element === element)) return;
      summon = { element, x: event.clientX, at: simulationTime };
    }, {passive: true});
    function choosePerch(b, now, element, preferredX) {
      let pool;
      if (element) {
        const r = element.getBoundingClientRect();
        pool = [{left:r.left + scrollX, right:r.right + scrollX, top:r.top + scrollY, width:r.width}];
      } else {
        pool = perchSpots.filter(r => {
          const top = r.top - scrollY;
          return top > 90 && top < height - 70 && r.right - scrollX > 40 && r.left - scrollX < width - 40;
        });
      }
      if (!pool.length) return false;
      const sx = b.x + scrollX, sy = b.y + scrollY;
      pool.sort((a, c) => Math.hypot(a.left + a.width / 2 - sx, a.top - sy) - Math.hypot(c.left + c.width / 2 - sx, c.top - sy));
      const r = pool[Math.floor(Math.random() * Math.min(4, pool.length))];
      const margin = Math.min(r.width * .3, 40);
      let x = preferredX !== undefined ? preferredX + scrollX : r.left + margin + Math.random() * Math.max(1, r.width - margin * 2);
      x = Math.max(r.left + 12, Math.min(r.right - 12, x));
      for (const other of butterflies) {
        if (other !== b && other.perchState !== 'free' && Math.abs(other.perchX - x) < 34 && Math.abs(other.perchY - r.top) < 40) x += 40;
      }
      b.perchX = x; b.perchY = r.top - b.size * .85;
      b.perchState = 'approach'; b.approachUntil = now + 10; b.perchTilt = (Math.random() - .5) * .5;
      return true;
    }
    function takeOff(b, now) {
      b.perchState = 'free'; b.nextPerch = now + 5 + Math.random() * 7;
      b.vx = (Math.random() - .5) * 130; b.vy = -70 - Math.random() * 50;
      b.wanderX = 45 + Math.random() * Math.max(0, width - 90);
      b.wanderY = 45 + Math.random() * Math.max(0, height - 90);
      b.nextWander = now + 4; b.travel = 0; b.checkAt = now + 1.5;
    }
    function brushChip(chip, now) {
      if (now - chip.lastBrush < 1.6) return;
      for (const other of chips) {
        if (other.group !== chip.group) continue;
        other.lastBrush = now;
        setTimeout(() => {
          if (disposed) return;
          other.element.classList.remove('brushed'); void other.element.offsetWidth;
          other.element.classList.add('brushed');
        }, Math.abs(other.index - chip.index) * 90);
      }
    }
    let glowSprite = null;
    function glow() {
      if (glowSprite) return glowSprite;
      glowSprite = document.createElement('canvas'); glowSprite.width = glowSprite.height = 64;
      const g = glowSprite.getContext('2d'), gradient = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gradient.addColorStop(0, 'rgba(255,252,200,1)'); gradient.addColorStop(.16, 'rgba(236,255,150,.85)');
      gradient.addColorStop(.42, 'rgba(190,240,110,.25)'); gradient.addColorStop(1, 'rgba(190,240,110,0)');
      g.fillStyle = gradient; g.fillRect(0, 0, 64, 64); return glowSprite;
    }
    function drawButterfly(b, screenX, screenY, fold, asymmetry, grow, alpha, now) {
      const size = b.size * grow;
      if (size < .3 || alpha <= .01) return;
      ctx = b.front ? frontCtx : backCtx;
      ctx.save(); ctx.translate(screenX, screenY); ctx.rotate(b.heading);
      ctx.globalAlpha = alpha * (1 - .55 * nightBlend);
      wing(-1, size, b.color, fold * (1 + asymmetry));
      wing(1, size, b.color, fold * (1 - asymmetry));
      ctx.fillStyle = nightBlend > .5 ? '#f3f0c2' : b.bodyColor;
      ctx.beginPath(); ctx.ellipse(0, size * .12, size * .07, size * .4, 0, 0, TAU); ctx.fill();
      if (nightBlend > .01) {
        // At night every butterfly carries a soft firefly glow.
        const pulse = .55 + .45 * Math.sin(now * 2.1 + b.phase * 3);
        const g = size * (5 + pulse * 1.5);
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = alpha * nightBlend * (.45 + .55 * pulse);
        ctx.drawImage(glow(), -g / 2, size * .3 - g / 2, g, g);
      }
      ctx.restore();
    }
    function resize() {
      width = innerWidth; height = innerHeight;
      const dpr = Math.min(devicePixelRatio || 1, smallDevice ? 1.5 : 2, Math.sqrt(2000000 / (width * height)));
      for (const layer of [canvas, frontCanvas]) {
        layer.width = Math.round(width*dpr); layer.height = Math.round(height*dpr);
        layer.getContext('2d').setTransform(dpr,0,0,dpr,0,0);
      }
      if (!pointer.active) { pointer.x = width * .64; pointer.y = height * .55; }
      pointer.x = Math.min(width, pointer.x); pointer.y = Math.min(height, pointer.y);
      measureContent();
      for (const b of butterflies) if (b.role === 'hero' && !b.initialized) {
        b.x=hero.left+Math.random()*hero.width; b.y=hero.top+Math.random()*hero.height;
        b.initialized=true;
      }
    }
    addEventListener('resize', () => { resizePending = true; }, {passive:true});
    addEventListener('pointermove', queuePointer, {passive:true});
    addEventListener('pointerdown', queuePointer, {passive:true});
    addEventListener('pointercancel', () => { if (pointer.touch) { pointer.active=false; pointerPending=false; } }, {passive:true});
    let scrollPending = false;
    addEventListener('scroll', () => { scrollPending = true; }, {passive: true});
    function queuePointer(event) {
      const touch = event.pointerType === 'touch' || event.pointerType === 'pen';
      if (touch && event.type !== 'pointerdown') return;
      pointer.touch = touch;
      pointerX = event.clientX; pointerY = event.clientY; pointerPending = true;
    }
    function move() {
      const now = simulationTime;
      const elapsed = Math.max(.016, now - pointer.lastMove);
      pointer.vx = pointer.active ? (pointerX - pointer.x) / elapsed : 0;
      pointer.vy = pointer.active ? (pointerY - pointer.y) / elapsed : 0;
      pointer.x = pointerX; pointer.y = pointerY;
      pointer.lastMove = now; pointer.active = true;
      pointer.expiresAt = pointer.touch ? now + 3 : Infinity;
      for (const b of butterflies) {
        const dx = b.x - (b.role==='hero' ? scrollX : 0) - pointer.x;
        const dy = b.y - (b.role==='hero' ? scrollY : 0) - pointer.y;
        const distance = Math.hypot(dx, dy);
        const approach = (pointer.vx * dx + pointer.vy * dy) / Math.max(distance, 1);
        if (distance < 70 && approach > 140) {
          b.fleeUntil = now + .4 + Math.random() * .35;
          b.fleeX = dx / Math.max(distance, 1); b.fleeY = dy / Math.max(distance, 1);
        }
      }
    }
    const watercolorTextures = new Map();
    function watercolorTexture(color, shape) {
      const key = color + shape;
      if (watercolorTextures.has(key)) return watercolorTextures.get(key);
      const paper = document.createElement('canvas'); paper.width = 128; paper.height = 192;
      const paint = paper.getContext('2d');
      let seed = parseInt(color.slice(1), 16) + shape * 7919;
      const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
      const pigment = bodyColors[palettes.indexOf(color)];
      // Fixed pigment blooms: the texture moves with the wings, never flickers.
      for (let i = 0; i < 24; i++) {
        const x = random() * 128, y = random() * 192, radius = 10 + random() * 35;
        const bloom = paint.createRadialGradient(x, y, radius * .08, x, y, radius);
        bloom.addColorStop(0, (i % 3 ? pigment : '#ffffff') + '70');
        bloom.addColorStop(.55, (i % 3 ? pigment : '#ffffff') + '35');
        bloom.addColorStop(1, (i % 3 ? pigment : '#ffffff') + '00');
        paint.fillStyle = bloom; paint.fillRect(x-radius, y-radius, radius*2, radius*2);
      }
      // Fine light and colored grain suggests pigment caught in paper fibers.
      for (let i = 0; i < 2400; i++) {
        paint.fillStyle = i % 3 ? '#ffffff38' : pigment + '30';
        const size = .4 + random() * 1.3;
        paint.fillRect(random()*128, random()*192, size, size);
      }
      watercolorTextures.set(key, paper); return paper;
    }
    function paintTexture(ctx, color, shape) {
      ctx.save(); ctx.clip(); ctx.globalAlpha = .7;
      ctx.drawImage(watercolorTexture(color, shape), 0, -2, 2.2, 3.7);
      // A faint pigment rim, rather than a sharp outline.
      ctx.globalAlpha = .16; ctx.strokeStyle = color; ctx.lineWidth = .035; ctx.stroke();
      ctx.restore();
    }
    function renderWing(ctx, side, size, color, fold, shape) {
      ctx.save(); ctx.scale(side * fold * size, size);
      ctx.globalAlpha = .72;
      const wash = ctx.createLinearGradient(0, .2, 1.8, -1.5);
      wash.addColorStop(0, color + 'd9'); wash.addColorStop(.65, color + 'a6');
      wash.addColorStop(1, color + '40');
      ctx.fillStyle = wash;
      // Wide, tapered upper wings and soft teardrop lower wings.
      ctx.beginPath(); ctx.moveTo(0, .12);
      if (shape === 1) {
        ctx.bezierCurveTo(.3, -.8, .85, -1.7, 1.45, -1.65);
        ctx.bezierCurveTo(2, -1.45, 1.98, -.8, 1.76, -.45);
      } else if (shape === 2) {
        ctx.bezierCurveTo(.4, -.65, 1.35, -1.4, 1.86, -1.72);
        ctx.quadraticCurveTo(2.12, -1.6, 1.91, -1.14);
        ctx.quadraticCurveTo(2.05, -.96, 1.84, -.78);
        ctx.quadraticCurveTo(1.96, -.62, 1.76, -.45);
      } else {
        ctx.bezierCurveTo(.24, -.65, 1.2, -1.65, 1.88, -1.85);
        ctx.quadraticCurveTo(2.1, -1.96, 1.76, -.45);
      }
      ctx.bezierCurveTo(1.62, .13, .76, .18, 0, .12);
      ctx.closePath(); ctx.fill(); paintTexture(ctx, color, shape);
      ctx.beginPath(); ctx.moveTo(0, .13);
      ctx.bezierCurveTo(.58, .04, 1.55, .02, 1.52, .7);
      ctx.bezierCurveTo(1.47, 1.17, 1.06, 1.66, .77, 1.48);
      ctx.bezierCurveTo(.37, 1.22, .14, .53, 0, .13);
      ctx.closePath(); ctx.fill(); paintTexture(ctx, color, shape);
      // A second translucent wash gives depth without intricate markings.
      ctx.globalAlpha = .24; ctx.fillStyle = color;
      ctx.beginPath(); ctx.moveTo(.06, .1);
      ctx.bezierCurveTo(.5, -.72, 1.49, -1.54, 1.73, -1.36);
      ctx.bezierCurveTo(1.91, -.9, 1.58, -.17, 1.1, -.02);
      ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(.06, .17);
      ctx.bezierCurveTo(.84, .12, 1.6, .51, 1.18, 1.05);
      ctx.bezierCurveTo(.85, 1.4, .42, .76, .06, .17);
      ctx.fill(); ctx.restore();
    }
    // Bake all watercolor work once. Each animation frame draws two small sprites.
    const wingSprites = new Map();
    function prepareWings() {
      for (const color of palettes) {
        const sprite = document.createElement('canvas'); sprite.width = 96; sprite.height = 152;
        const paint = sprite.getContext('2d'); paint.translate(4, 80);
        renderWing(paint, 1, 40, color, 1, 1);
        wingSprites.set(color, sprite);
      }
    }
    function wing(side, size, color, fold) {
      ctx.save(); ctx.scale(side * fold * size, size);
      ctx.drawImage(wingSprites.get(color), -.1, -2, 2.4, 3.8); ctx.restore();
    }
    function flightTarget(b, now, idle) {
      const target = b.target;
      if (b.role === 'hero') {
        const orbitX = hero.width * (.3 + .1*Math.sin(b.phase));
        const orbitY = hero.height * (.42 + .2*Math.cos(b.phase));
        target.x = (hero.left+hero.right)/2+Math.cos(b.angle)*orbitX;
        target.y = (hero.top+hero.bottom)/2+Math.sin(b.angle)*orbitY + Math.sin(now*.9+b.phase)*18;
        return target;
      }
      if (b.role === 'shy' && pointer.active) {
        const comfort = Math.min(230, width * .48);
        if (now > b.nextWander || Math.hypot(b.x-b.wanderX,b.y-b.wanderY)<50 ||
          Math.hypot(b.wanderX-pointer.x,b.wanderY-pointer.y)<comfort) {
          let best = -Infinity;
          for (let i=0; i<20; i++) {
            const x = 60+Math.random()*Math.max(0,width-120);
            const y = 60+Math.random()*Math.max(0,height-120);
            const fromMouse = Math.hypot(x-pointer.x,y-pointer.y);
            const travel = Math.hypot(x-b.x,y-b.y);
            const score = Math.min(fromMouse, comfort*1.8)+Math.min(travel,150)*.3;
            if (score>best) { best=score; b.wanderX=x; b.wanderY=y; }
          }
          b.nextWander = now+3+Math.random()*3;
        }
        target.x=b.wanderX; target.y=b.wanderY; return target;
      }
      if (now < b.zoomUntil) { target.x = b.zoomX; target.y = b.zoomY; return target; }
      if (now < b.detourUntil) { target.x = b.wanderX; target.y = b.wanderY; return target; }
      if (b.role === 'cursor' && pointer.active) {
        const radius = Math.min(b.radius * (idle ? .65 : .55), Math.min(width, height) * .38);
        target.x = pointer.x + Math.cos(b.angle) * radius;
        target.y = pointer.y + Math.sin(b.angle) * radius * .75; return target;
      }
      const visible = visibleObstacles;
      if (b.role === 'content' && visible.length) {
        let r = obstacles[b.anchorIndex];
        if (!r || r.bottom < 0 || r.top > height || now > b.anchorUntil) {
          // Keep one element as a companion, rather than switching with every scroll.
          let best = Infinity;
          for (let i = 0; i < visible.length; i++) {
            const candidate = visible[(i+b.element) % visible.length];
            const dx = b.x-(candidate.left+candidate.right)/2;
            const dy = b.y-(candidate.top+candidate.bottom)/2;
            const score = dx*dx+dy*dy + i*700;
            if (score < best) { best=score; r=candidate; }
          }
          b.anchorIndex = obstacles.indexOf(r); b.anchorUntil = now+8+Math.random()*8;
        }
        const padding = 26 + b.size;
        const c = Math.cos(b.angle), t = Math.sin(b.angle);
        target.x = (r.left + r.right) / 2 + Math.sign(c) * Math.sqrt(Math.abs(c)) * (Math.min(r.width / 2, width * .32) + padding);
        target.y = (r.top + r.bottom) / 2 + Math.sign(t) * Math.sqrt(Math.abs(t)) * (Math.min(r.height / 2, height * .3) + padding); return target;
      }
      if (now > b.nextWander || Math.hypot(b.x - b.wanderX, b.y - b.wanderY) < 45) {
        b.wanderX = 30 + Math.random() * Math.max(0, width - 60);
        b.wanderY = 30 + Math.random() * Math.max(0, height - 60);
        b.nextWander = now + 4 + Math.random() * 6;
      }
      target.x = b.wanderX; target.y = b.wanderY; return target;
    }
    function avoidContent(b) {
      let x = 0, y = 0;
      const reach = b.size * 2.4 + 36;
      for (const r of obstacles) {
        if (r.bottom < -reach || r.top > height + reach) continue;
        const px = Math.max(r.left, Math.min(r.right, b.x));
        const py = Math.max(r.top, Math.min(r.bottom, b.y));
        let dx = b.x - px, dy = b.y - py, distance = Math.hypot(dx, dy);
        if (distance === 0) {
          // If scrolling carries a panel over a butterfly, glide to its nearest edge.
          const left = b.x-r.left, right = r.right-b.x, top = b.y-r.top, bottom = r.bottom-b.y;
          let best = Infinity;
          if (r.left>35 && left<best) { best=left; dx=-1; dy=0; }
          if (r.right<width-35 && right<best) { best=right; dx=1; dy=0; }
          if (r.top>35 && top<best) { best=top; dx=0; dy=-1; }
          if (r.bottom<height-35 && bottom<best) { best=bottom; dx=0; dy=1; }
          const fallback = Math.min(left,right,top,bottom);
          const fx = fallback===left ? -1 : fallback===right ? 1 : 0;
          const fy = fallback===top ? -1 : fallback===bottom ? 1 : 0;
          if (best === Infinity) { dx = fx; dy = fy; } distance = 1;
        }
        if (distance >= reach) continue;
        const nx = dx / distance, ny = dy / distance;
        const strength = (1 - distance / reach) ** 2;
        // A tangential component carries them along edges instead of pinning them there.
        x += (nx * 210 - ny * b.direction * 135) * strength;
        y += (ny * 210 + nx * b.direction * 135) * strength;
      }
      b.avoidance.x = x; b.avoidance.y = y; return b.avoidance;
    }
    function frame(ms) {
      frameId = 0;
      if (disposed || document.hidden) return;
      if (ms + .5 < nextFrameAt) { scheduleFrame(); return; }
      nextFrameAt = ms + frameInterval - Math.max(0, (ms-nextFrameAt) % frameInterval);
      const dt = Math.min(lastTime ? (ms-lastTime)/1000 : frameInterval/1000, .06);
      lastTime = ms; simulationTime += dt; const now = simulationTime;
      if (resizePending) { resize(); resizePending = false; }
      if (scrollPending) {
        if (pointer.touch) { pointer.active=false; pointerPending=false; }
        const delta=scrollY-previousScrollY;
        scrollWind = Math.max(-50,Math.min(50,delta*.18));
        previousScrollX=scrollX; previousScrollY=scrollY;
        updateScrollBounds(); scrollPending = false;
      }
      scrollWind *= Math.exp(-3*dt);
      if (pointerPending) { move(); pointerPending = false; }
      if (pointer.touch && now >= pointer.expiresAt) pointer.active = false;
      backCtx.clearRect(0,0,width,height); frontCtx.clearRect(0,0,width,height);
      const idle = now - pointer.lastMove > .45;
      frameCount++;
      nightBlend += ((root.classList.contains('dark') ? 1 : 0) - nightBlend) * Math.min(1, dt * 2.5);
      if (!introBurstDone && now > 1) {
        // A few butterflies lift straight out of the name as it blooms in.
        introBurstDone = true;
        if (hero.bottom - scrollY > 0) for (let k = 0; k < (smallDevice ? 5 : 9); k++)
          spawnBurst(hero.left - scrollX + Math.random() * hero.width, hero.top - scrollY + hero.height * (.25 + Math.random() * .6), 1, .8);
      }
      for (let k = butterflies.length - 1; k >= 0; k--) if (now > butterflies[k].life) butterflies.splice(k, 1);
      if (summon) {
        let best = null, bestDistance = Infinity;
        for (const b of butterflies) {
          if (b.role !== 'visitor' || !b.emerged) continue;
          const d = Math.hypot(b.x - summon.x, b.y - (summon.element.getBoundingClientRect().top));
          if (d < bestDistance) { best = b; bestDistance = d; }
        }
        if (best && choosePerch(best, now, summon.element, summon.x)) best.approachUntil = now + 6;
        summon = null;
      }
      if (now >= nextZoom) {
        const candidates = [];
        for (const b of butterflies) {
          if (b.role !== 'hero' || now < b.fleeUntil || now < b.zoomUntil) continue;
          candidates.push(b);
        }
        if (candidates.length) {
          const b = candidates[Math.floor(Math.random() * candidates.length)];
          const target = {x:hero.left+Math.random()*hero.width, y:hero.top+Math.random()*hero.height};
          if (target) {
            b.zoomX = target.x; b.zoomY = target.y;
            b.zoomStart = now; b.zoomUntil = now + 1.1 + Math.random() * .6;
            b.glideUntil = now;
          }
        }
        nextZoom = now + 2.5 + Math.random() * 4;
      }
      for (const b of butterflies) {
        if (now < b.zoomUntil && Math.hypot(b.x-b.zoomX, b.y-b.zoomY) < 65) b.zoomUntil = now;
        const zooming = now < b.zoomUntil;
        const heroVisible = hero.bottom-scrollY > -60 && hero.top-scrollY < height+60;
        if (b.role === 'hero' && !heroVisible) continue;
        const zoom = zooming ? Math.sin(Math.PI * (now-b.zoomStart) / (b.zoomUntil-b.zoomStart)) : 0;
        if (now < b.emergeAt) continue;
        if (!b.emerged) {
          b.emerged = true;
          if (b.role === 'hero' || b.role === 'visitor') { const a = Math.random() * TAU; b.vx = Math.cos(a) * 90; b.vy = Math.sin(a) * 60 - 40; }
          if (b.role === 'visitor' && b.x === 0) { b.x = Math.random() * width; b.y = Math.random() * height; }
        }
        const growT = Math.min(1, (now - b.emergeAt) / .7), grow = growT * growT * (3 - 2 * growT);
        const fade = b.life === Infinity ? 1 : Math.min(1, (b.life - now) / .9);
        if (b.role === 'visitor') {
          if (b.perchState === 'free' && now > b.nextPerch && !choosePerch(b, now)) b.nextPerch = now + 2;
          if (b.perchState !== 'free') {
            const px = b.perchX - scrollX, py = b.perchY - scrollY;
            const offscreen = py < 40 || py > height - 30;
            if (b.perchState === 'approach' && (now > b.approachUntil || offscreen)) takeOff(b, now);
            else if (b.perchState === 'approach' && Math.hypot(px - b.x, py - b.y) < 6) {
              b.perchState = 'perched'; b.perchedAt = now; b.perchUntil = now + 3.5 + Math.random() * 4;
              b.landDX = b.x - px; b.landDY = b.y - py;
            } else if (b.perchState === 'perched') {
              if (now > b.perchUntil || offscreen) takeOff(b, now);
              else {
                // Settle onto the element, then rest with folded wings that open now and then.
                b.landDX *= Math.exp(-7 * dt); b.landDY *= Math.exp(-7 * dt);
                b.x = px + b.landDX; b.y = py + b.landDY; b.vx = b.vy = 0;
                b.heading += Math.atan2(Math.sin(b.perchTilt - b.heading), Math.cos(b.perchTilt - b.heading)) * Math.min(1, dt * 4);
                b.flapPhase = (b.flapPhase + dt * b.flapRate) % TAU;
                const settle = Math.min(1, (now - b.perchedAt) / .45);
                const beat = (1 + Math.cos(b.flapPhase)) / 2, flying = .42 + b.wingDepth * .58 * Math.pow(beat, .7);
                const bask = Math.pow(Math.max(0, Math.sin((now - b.perchedAt) * .9 + b.phase)), 6);
                const rest = .46 + .04 * Math.sin(now * 1.7 + b.phase) + .48 * bask;
                drawButterfly(b, b.x, b.y, flying * (1 - settle) + rest * settle, 0, grow, b.opacity, now);
                continue;
              }
            }
          }
        }
        b.travel += Math.hypot(b.vx, b.vy) * dt;
        if (b.role !== 'burst' && b.perchState === 'free' && now > b.checkAt) {
          if (b.checkAt && b.travel < 18) {
            b.wanderX = 45 + Math.random() * Math.max(0, width - 90);
            b.wanderY = 45 + Math.random() * Math.max(0, height - 90);
            b.detourUntil = now + 3;

          }
          b.travel = 0; b.checkAt = now + 1.5;
        }
        b.angle += dt * b.speed * b.direction * (1+zoom*2);
        const destination = flightTarget(b, now, idle);
        const target = destination;
        if (b.role === 'visitor' && b.perchState === 'approach') { target.x = b.perchX - scrollX; target.y = b.perchY - scrollY; }
        else if (b.role !== 'hero' && b.role !== 'burst') { target.x = Math.max(55,Math.min(width-55,target.x)); target.y = Math.max(55,Math.min(height-55,target.y)); }
        const dxTarget = target.x - b.x, dyTarget = target.y - b.y;
        const targetDistance = Math.max(1, Math.hypot(dxTarget, dyTarget));
        const following = b.role === 'cursor' && pointer.active;
        const baseCruise = following ? Math.min(105, 35+targetDistance*.65)
          : b.role === 'content' ? Math.min(155, 65+targetDistance*1.1) : 78;
        const approaching = b.role === 'visitor' && b.perchState === 'approach';
        // Near a landing spot, distractions fade out and the butterfly slows to a soft touchdown.
        const arrival = approaching ? Math.min(1, targetDistance / 90) : 1;
        let cruise = baseCruise + 250 * zoom;
        if (approaching) cruise = Math.min(170, 12 + targetDistance * 1.3);
        if (b.role === 'burst') cruise = 90 + 80 * Math.max(0, 1 - (now - b.emergeAt) / 1.5);
        const avoidance = b.role === 'hero' || b.role === 'burst' ? b.avoidance : avoidContent(b);
        if (b.role === 'burst') { avoidance.x = 0; avoidance.y = 0; }
        // Cursor companions can drift over words; a strong obstacle force used to repel them.
        const avoidanceWeight = following ? .3 : b.role === 'content' ? .65 : .85;
        let desiredX = dxTarget / targetDistance * cruise + avoidance.x*avoidanceWeight*arrival*arrival;
        let desiredY = dyTarget / targetDistance * cruise + avoidance.y*avoidanceWeight*arrival*arrival;
        if (b.role === 'content') {
          desiredX -= Math.sin(b.angle) * 28 * b.direction;
          desiredY += Math.cos(b.angle) * 28 * b.direction;
        }
        if (targetDistance < 28 && !approaching) {
          desiredX += Math.cos(now * 1.2 + b.phase) * 45;
          desiredY += Math.sin(now * 1.2 + b.phase) * 45;
        }
        if (b.role === 'shy' && pointer.active) {
          const dx=b.x-pointer.x, dy=b.y-pointer.y, distance=Math.hypot(dx,dy);
          const comfort=Math.min(230,width*.48);
          if (distance<comfort) {
            const nx=distance>.01 ? dx/distance : Math.cos(b.phase);
            const ny=distance>.01 ? dy/distance : Math.sin(b.phase);
            const urgency=1-distance/comfort;
            desiredX += nx*500*urgency;
            desiredY += ny*500*urgency;
          }
        }
        if (b.role === 'hero') {
          desiredX += Math.max(0,hero.left-20-b.x)*4-Math.max(0,b.x-hero.right-20)*4;
          desiredY += Math.max(0,hero.top-40-b.y)*4-Math.max(0,b.y-hero.bottom-40)*4;
        } else if (b.role !== 'burst') {
          desiredX += Math.max(0,75-b.x)*5-Math.max(0,b.x-width+75)*5;
          desiredY += Math.max(0,75-b.y)*5-Math.max(0,b.y-height+75)*5 + scrollWind;
        }
        // Reserve room for the full wingspan and anticipate approaching neighbors.
        for (const other of butterflies) {
          if (b.role === 'burst' || approaching) break;
          if (other === b || other.role === 'burst' || now < other.emergeAt) continue;
          const dx = b.x-(b.role==='hero'?scrollX:0)-other.x+(other.role==='hero'?scrollX:0);
          const dy = b.y-(b.role==='hero'?scrollY:0)-other.y+(other.role==='hero'?scrollY:0);
          const clearance = (b.size + other.size) * 2.2 + 16;
          const predictedX = dx + (b.vx - other.vx) * .25;
          const predictedY = dy + (b.vy - other.vy) * .25;
          const distanceSquared = dx*dx+dy*dy;
          const predictedSquared = predictedX*predictedX+predictedY*predictedY;
          if (distanceSquared < clearance*clearance || predictedSquared < clearance*clearance) {
            const distance = Math.sqrt(distanceSquared), predictedDistance = Math.sqrt(predictedSquared);
            const nx = distance > .01 ? dx/distance : Math.cos(b.phase);
            const ny = distance > .01 ? dy/distance : Math.sin(b.phase);
            const proximity = Math.max(0, 1 - Math.min(distance, predictedDistance) / clearance);
            const push = 210 * proximity * proximity;
            desiredX += nx * push;
            desiredY += ny * push;
          }
        }
        const desiredSpeed = Math.hypot(desiredX,desiredY);
        const desiredLimit = (approaching ? 175 : following ? 115 : b.role === 'shy' ? 210 : 145) + 250 * zoom;
        if (desiredSpeed > desiredLimit) { desiredX *= desiredLimit/desiredSpeed; desiredY *= desiredLimit/desiredSpeed; }
        // A softer steering response lets paths bend in long curves instead of snapping.
        const response = following ? 1.5 : approaching ? 2.1 + (1 - arrival) * 4 : 2.1;
        let ax = (desiredX - b.vx) * (response + 2.5 * zoom);
        let ay = (desiredY - b.vy) * (response + 2.5 * zoom);
        // Lazy side-to-side meander across the direction of travel, instead of jitter.
        const travelSpeed = Math.max(1, Math.hypot(b.vx, b.vy));
        const sway = arrival * (Math.sin(now * b.swayRate + b.swayPhase) + .4 * Math.sin(now * b.swayRate * 2.3 + b.phase)) * 55;
        ax += -b.vy / travelSpeed * sway; ay += b.vx / travelSpeed * sway;
        if (now < b.fleeUntil) { ax += b.fleeX * 750; ay += b.fleeY * 750; }
        const damping = Math.exp(-.8 * dt);
        b.vx = (b.vx + ax * dt) * damping; b.vy = (b.vy + ay * dt) * damping;
        const speed = Math.hypot(b.vx, b.vy), limit = now < b.fleeUntil ? 360 : 220 + 200 * zoom;
        if (speed > limit) { b.vx *= limit / speed; b.vy *= limit / speed; }
        b.x += b.vx * dt; b.y += b.vy * dt;
        // No collision snapping: positions always follow their continuous velocity.
        const heading = Math.atan2(b.vy, b.vx) + Math.PI / 2;
        b.heading += Math.atan2(Math.sin(heading - b.heading), Math.cos(heading - b.heading)) * Math.min(1, dt * 3);
        const screenX = b.x-(b.role==='hero'?scrollX:0), screenY = b.y-(b.role==='hero'?scrollY:0);
        if (chips.length && frameCount % 2 === 0) for (const chip of chips) {
          const cx = screenX + scrollX, cy = screenY + scrollY;
          if (cx > chip.left - 8 && cx < chip.right + 8 && cy > chip.top - 8 && cy < chip.bottom + 8) brushChip(chip, now);
        }
        const fleeing = now < b.fleeUntil;
        if (now > b.nextGlide && !fleeing && !zooming) {
          b.glideStart = now; b.glideUntil = now + .35 + Math.random() * .65;
          b.nextGlide = b.glideUntil + 1.5 + Math.random() * 3.5;
        }
        const rhythm = 1 + .16 * Math.sin(now * b.rhythmRate + b.phase)
          + .06 * Math.sin(now * 2.1 + b.phase * 2);
        const flightEffort = Math.min(1, Math.hypot(b.vx, b.vy) / 150);
        b.flapPhase = (b.flapPhase + dt * b.flapRate * rhythm *
          (fleeing ? 1.65 : 1 + flightEffort * .15 + zoom * .7)) % TAU;
        const beat = (1 + Math.cos(b.flapPhase)) / 2;
        // Unequal opening/closing speeds, with occasional open-wing glides.
        const flapping = .42 + b.wingDepth * .58 * Math.pow(beat, .7);
        const glideBlend = !fleeing && !zooming && now < b.glideUntil ? Math.min(1,
          (now - b.glideStart) / .25, (b.glideUntil - now) / .25) : 0;
        const fold = flapping * (1 - glideBlend) + .88 * glideBlend;
        const asymmetry = .025 * Math.sin(now * 1.5 + b.phase);
        drawButterfly(b, screenX, screenY, fold, asymmetry, grow, b.opacity * fade, now);
      }
      scheduleFrame();
    }
    function scheduleFrame() {
      if (!disposed && !frameId && !document.hidden) frameId = requestAnimationFrame(frame);
    }
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { cancelAnimationFrame(frameId); frameId = 0; }
      else { previousScrollX=scrollX; previousScrollY=scrollY; lastTime = 0; nextFrameAt = 0; scrollPending = true; resizePending = true; scheduleFrame(); }
    }, {signal:controller.signal});
    const observer = new ResizeObserver(() => { resizePending = true; });
    const content = document.querySelector('.field-guide');
    if (content) observer.observe(content);
    resize(); prepareWings();
    document.fonts.ready.then(() => { if (!disposed) resizePending = true; });
    scheduleFrame();
    return () => {
      disposed = true; controller.abort(); observer.disconnect();
      cancelAnimationFrame(frameId); frameId = 0;
      watercolorTextures.clear(); wingSprites.clear(); butterflies.length = 0;
      backCtx.clearRect(0,0,width,height); frontCtx.clearRect(0,0,width,height);
    };

}

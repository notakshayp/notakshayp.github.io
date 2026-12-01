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
    let width, height, lastTime = null, simulationTime = 0, frameId = 0;
    const smallDevice = innerWidth < 700 || navigator.hardwareConcurrency <= 4;
    let resizePending = false, layoutPending = false, pointerPending = false, pointerX = 0, pointerY = 0;
    const hero = {left:0, right:0, top:0, bottom:0, width:0, height:0};
    let heroOriginX = 0, heroOriginY = 0;
    let previousScrollX = scrollX, previousScrollY = scrollY;
    let nextZoom = 2 + Math.random() * 3;
    const accentCompanions = new Map(), positionedParents = new Map();
    const accentSelector = '.case-side img, .project-card .anu-mark span';
    const perchSelector = '.section-title h2, .case-main h3, .case-side img, .results b, .project-card, .tool-token svg, .tool-heading h2, .contact-guide h2, .manifesto p';
    const perchSpots = [], chips = [];
    const root = document.documentElement;
    let nightBlend = root.classList.contains('dark') ? 1 : 0, frameCount = 0, summon = null;
    function measureContent() {
      const site = document.querySelector('.field-guide');
      const siteRect = site?.getBoundingClientRect();
      if (siteRect) { heroOriginX=siteRect.left+scrollX; heroOriginY=siteRect.top+scrollY; }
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
        hero.flightLeft = heroOriginX+30;
        hero.flightRight = heroOriginX+(siteRect?.width||width)-30;
        hero.flightTop = Math.max(r.top+scrollY+60,hero.top-180);
        hero.flightBottom = heroOriginY+(siteRect?.height||height)-40;
        // Hero band = rail (nameplate) + headline section. The other bands
        // are the 4 content sections that each get a couple of butterflies.
        hero.sections = [];
        for (const sel of ['.rail', '.hero-guide', '.work-area', '.tool-area', '.side-projects', '.contact-guide']) {
          const el = site?.querySelector(sel);
          if (!el) continue;
          const er = el.getBoundingClientRect();
          if (er.height < 1) continue;
          hero.sections.push({ top: er.top + scrollY, bottom: er.bottom + scrollY });
        }
        if (hero.sections.length >= 2) {
          hero.heroBand = { top: hero.sections[0].top, bottom: hero.sections[1].bottom };
          hero.restSections = hero.sections.slice(2);
        } else {
          hero.heroBand = { top: hero.flightTop, bottom: hero.flightBottom };
          hero.restSections = hero.sections;
        }
        // Hero layers scroll natively with the document, rather than tracking scroll in JS.
        const layerWidth = siteRect?.width || width, layerHeight = Math.max(r.bottom + scrollY - heroOriginY + 400, siteRect?.height || 0);
        const dpr = Math.min(devicePixelRatio || 1, smallDevice ? 1.5 : 2, Math.sqrt(8000000/(layerWidth*layerHeight)));
        for (const layer of [canvas,frontCanvas]) {
          layer.style.height = `${layerHeight}px`;
          const pixelWidth=Math.round(layerWidth*dpr), pixelHeight=Math.round(layerHeight*dpr);
          if (layer.width!==pixelWidth || layer.height!==pixelHeight) {
            layer.width=pixelWidth; layer.height=pixelHeight;
            layer.getContext('2d').setTransform(dpr,0,0,dpr,0,0);
          }
        }
      }
      measureAccentCompanions();
      // Landing spots and tool icons, in document coordinates.
      perchSpots.length = 0;
      for (const element of document.querySelectorAll(perchSelector)) {
        const r = element.getBoundingClientRect();
        if (r.width < 14) continue;
        perchSpots.push({element, left:r.left+scrollX, right:r.right+scrollX, top:r.top+scrollY, bottom:r.bottom+scrollY, width:r.width});
      }
      for (const chip of chips) clearTimeout(chip.timer);
      chips.length = 0;
      for (const element of document.querySelectorAll('.tool-token')) {
        const r = element.getBoundingClientRect();
        chips.push({element, timer:0, left:r.left+scrollX, right:r.right+scrollX, top:r.top+scrollY, bottom:r.bottom+scrollY});
      }
    }
    const pointer = { x: 0, y: 0, vx: 0, vy: 0, lastMove: -Infinity, active: false, touch: false, expiresAt: Infinity };
    const palettes = ['#d8c5e8', '#edc7cf', '#f1c6af', '#e9d7aa', '#bccfe7', '#2f7d5a'];
    const bodyColors = ['#c1a0dc', '#dfa4b3', '#dfa78b', '#d8bd80', '#98b5da', '#286b4e'];
    // Personalities: a few orbit the name, roamers keep to their own section,
    // a companion trails the cursor, and visitors land on headings, logos and cards.
    const heroCount = smallDevice ? 2 : 4;
    const roamerCount = smallDevice ? 2 : 4;
    const cursorCount = smallDevice ? 0 : 1;
    const visitorCount = smallDevice ? 1 : 2;
    const personalityOf = i => i < heroCount ? 'name' : i < heroCount + roamerCount ? 'roamer'
      : i < heroCount + roamerCount + cursorCount ? 'cursor' : 'visitor';
    const makeButterfly = (i) => ({
      shape: 1, travel: 0, checkAt: 0, detourUntil: 0,
      role: 'hero', entranceAt: i*.22+Math.random()*.12, arrived: false,
      front: i % 2 === 0, initialized: false,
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
      nextGlide: 1 + Math.random() * 4, glideStart: 0, glideUntil: 0,
      swayRate: .6 + Math.random() * .5, swayPhase: Math.random() * TAU,
      radius: 95 + (i % 4) * 27, speed: .55 + Math.random() * .6,
      direction: i % 2 ? 1 : -1, personality: personalityOf(i),
      size: personalityOf(i) === 'cursor' ? 12 : personalityOf(i) === 'name' ? 8 + Math.random() * 3 : 6.5 + Math.random() * 3,
      opacity: .9,
      color: palettes[i % 5],
      bodyColor: bodyColors[i % 5],
      heading: 0, fleeUntil: 0, fleeX: 0, fleeY: 0,
      perchState: 'free', nextPerch: 6 + i * 1.5 + Math.random() * 4, perchX: 0, perchY: 0,
      perchUntil: 0, perchedAt: 0, approachUntil: 0, perchTilt: 0, landDX: 0, landDY: 0, life: Infinity, bornAt: 0
    });
    const butterflies = Array.from({ length: heroCount + roamerCount + cursorCount + visitorCount }, (_, i) => makeButterfly(i));
    function spawnBurst(clientX, clientY, count = 1) {
      const now = simulationTime;
      for (let k = 0; k < count && butterflies.length < 40; k++) {
        const b = makeButterfly(heroCount + (k % Math.max(1, roamerCount)));
        const angle = -Math.PI / 2 + (Math.random() - .5) * 1.6, speed = 110 + Math.random() * 120;
        Object.assign(b, { personality: 'burst', initialized: true, arrived: true, entranceAt: 0, size: 6 + Math.random() * 2.5,
          color: palettes[Math.floor(Math.random() * 5)], x: clientX + scrollX, y: clientY + scrollY,
          vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, bornAt: now, life: now + 3.6 + Math.random() * 2 });
        b.bodyColor = bodyColors[palettes.indexOf(b.color)];
        b.wanderX = b.x + Math.cos(angle) * 300; b.wanderY = b.y + Math.sin(angle) * 260 - 60;
        butterflies.push(b);
      }
    }
    addEventListener('butterflies:burst', (event) => {
      const d = event.detail || {};
      spawnBurst(d.x ?? width / 2, d.y ?? height / 2, d.count || 1);
    });
    addEventListener('pointerover', (event) => {
      const element = event.target && event.target.closest && event.target.closest('.project-card, .case');
      if (element && (!summon || summon.element !== element)) summon = { element, x: event.clientX };
    }, {passive: true});
    function choosePerch(b, now, element, preferredClientX) {
      let pool;
      if (element) {
        const r = element.getBoundingClientRect();
        pool = [{left:r.left+scrollX, right:r.right+scrollX, top:r.top+scrollY, width:r.width}];
      } else {
        // Follow what the reader is looking at: only elements currently on screen.
        pool = perchSpots.filter(r => r.top - scrollY > 90 && r.top - scrollY < height - 70);
      }
      if (!pool.length) return false;
      pool.sort((a, c) => Math.hypot(a.left + a.width/2 - b.x, a.top - b.y) - Math.hypot(c.left + c.width/2 - b.x, c.top - b.y));
      const r = pool[Math.floor(Math.random() * Math.min(3, pool.length))];
      const margin = Math.min(r.width * .3, 40);
      let x = preferredClientX !== undefined ? preferredClientX + scrollX : r.left + margin + Math.random() * Math.max(1, r.width - margin*2);
      x = Math.max(r.left + 10, Math.min(r.right - 10, x));
      for (const other of butterflies) if (other !== b && other.perchState !== 'free' && Math.abs(other.perchX - x) < 34 && Math.abs(other.perchY - r.top) < 40) x += 40;
      b.perchX = x; b.perchY = r.top - b.size * .85;
      b.perchState = 'approach'; b.approachUntil = now + 12; b.perchTilt = (Math.random() - .5) * .5;
      return true;
    }
    function takeOff(b, now) {
      b.perchState = 'free'; b.nextPerch = now + 6 + Math.random() * 7;
      b.vx = (Math.random() - .5) * 130; b.vy = -70 - Math.random() * 50; b.nextWander = 0;
    }
    // A tool's icon takes on the colour of the butterfly passing over it, then slowly fades back.
    function brushChips(b) {
      if (!chips.length || frameCount % 2) return;
      for (const chip of chips) {
        if (b.x < chip.left - 6 || b.x > chip.right + 6 || b.y < chip.top - 6 || b.y > chip.bottom + 6) continue;
        chip.element.style.setProperty('--brush', b.bodyColor);
        chip.element.classList.add('brushed');
        clearTimeout(chip.timer);
        chip.timer = setTimeout(() => chip.element.classList.remove('brushed'), 700);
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
    function drawButterfly(b, screenX, screenY, fold, asymmetry, alpha, beat, now) {
      ctx = b.front ? frontCtx : backCtx;
      ctx.save(); ctx.translate(screenX, screenY); ctx.rotate(b.heading);
      ctx.globalAlpha = alpha * (1 - .5 * nightBlend);
      ctx.shadowColor = b.color + '33'; ctx.shadowBlur = 3 + beat * 4; ctx.shadowOffsetY = 0;
      wing(-1, b.size, b.color, fold * (1 + asymmetry));
      wing(1, b.size, b.color, fold * (1 - asymmetry));
      ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0;
      ctx.fillStyle = nightBlend > .5 ? '#f3f0c2' : b.bodyColor;
      ctx.beginPath(); ctx.ellipse(0, b.size * .12, b.size * .07, b.size * .4, 0, 0, TAU); ctx.fill();
      if (nightBlend > .01) {
        // At night each butterfly carries a soft firefly glow.
        const pulse = .55 + .45 * Math.sin(now * 2.1 + b.phase * 3), g = b.size * (5 + pulse * 1.5);
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = alpha * nightBlend * (.45 + .55 * pulse);
        ctx.drawImage(glow(), -g / 2, b.size * .3 - g / 2, g, g);
      }
      ctx.restore();
    }
    function resize() {
      // CSS uses the stable large viewport, unaffected by the mobile toolbar.
      const nextWidth = innerWidth;
      const nextHeight = innerHeight;
      const dimensionsChanged = nextWidth !== width || nextHeight !== height;
      width = nextWidth; height = nextHeight;
      if (!pointer.active) { pointer.x = width * .64; pointer.y = height * .55; }
      pointer.x = Math.min(width, pointer.x); pointer.y = Math.min(height, pointer.y);
      if (dimensionsChanged) measureContent();
      for (const b of butterflies) if (b.role === 'hero' && !b.initialized) {
        if (b.element < heroCount) {
          // Hero butterflies glide in from the edges onto the wordmark.
          const edge = b.element % 3;
          b.x = edge === 0 ? heroOriginX - 65 : edge === 1 ? heroOriginX + width + 65 : hero.left + Math.random() * hero.width;
          b.y = edge === 2 ? heroOriginY - 65 : hero.top + Math.random() * hero.height;
        } else {
          const sec = hero.restSections?.[(b.element - heroCount) % hero.restSections.length] || { top: hero.flightTop, bottom: hero.flightBottom };
          b.x = hero.flightLeft + Math.random() * Math.max(1, hero.flightRight - hero.flightLeft);
          b.y = sec.top + Math.random() * Math.max(1, sec.bottom - sec.top);
        }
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
    function measureAccentCompanions() {
      for (const [element, companion] of accentCompanions) {
        if (!element.isConnected) { companion.canvas.remove(); accentCompanions.delete(element); }
      }
      for (const element of document.querySelectorAll(accentSelector)) {
        const rect = element.getBoundingClientRect();
        if (rect.width < 1 || rect.height < 1) continue;
        let companion = accentCompanions.get(element);
        if (!companion) {
          // Anchor to the element's parent, so browser scrolling carries it natively.
          const parent = element.parentElement;
          if (!parent) continue;
          if (getComputedStyle(parent).position === 'static' && !positionedParents.has(parent)) {
            positionedParents.set(parent,parent.style.position); parent.style.position='relative';
          }
          const localCanvas=document.createElement('canvas');
          localCanvas.setAttribute('aria-hidden','true');
          Object.assign(localCanvas.style,{position:'absolute',pointerEvents:'none',zIndex:'5'});
          parent.appendChild(localCanvas);
          companion={canvas:localCanvas,context:localCanvas.getContext('2d'),parent,
            phase:Math.random()*TAU,rate:.45+Math.random()*.3,flapRate:8+Math.random()*5,
            heading:0,left:0,top:0,bottom:0,width:0,height:0,startledUntil:0,startleCooldown:0,
            x:null,y:null,vx:0,vy:0,targetX:0,targetY:0,nextTarget:0,flapPhase:Math.random()*TAU};
          accentCompanions.set(element,companion);
        }
        const parentRect=companion.parent.getBoundingClientRect(), margin=90;
        companion.width=rect.width+margin*2; companion.height=rect.height+margin*2;
        companion.left=rect.left+scrollX-margin;
        if(companion.x===null) { companion.x=margin+rect.width/2; companion.y=margin-15; }
        companion.top=rect.top+scrollY-margin; companion.bottom=rect.bottom+scrollY+margin;
        const style=companion.canvas.style;
        style.left=`${rect.left-parentRect.left-companion.parent.clientLeft-margin}px`;
        style.top=`${rect.top-parentRect.top-companion.parent.clientTop-margin}px`;
        style.width=`${companion.width}px`; style.height=`${companion.height}px`;
        const dpr=Math.min(devicePixelRatio||1,smallDevice?1:1.5);
        const pixelWidth=Math.round(companion.width*dpr),pixelHeight=Math.round(companion.height*dpr);
        if(companion.canvas.width!==pixelWidth || companion.canvas.height!==pixelHeight) {
          companion.canvas.width=pixelWidth; companion.canvas.height=pixelHeight;
          companion.context?.setTransform(dpr,0,0,dpr,0,0);
        }
      }
    }
    function drawAccentCompanions(now, dt) {
      const sprite=wingSprites.get('#2f7d5a');
      for(const c of accentCompanions.values()) {
        const paint=c.context;
        if(!paint || c.bottom-scrollY<0 || c.top-scrollY>height) continue;
        if(now>c.nextTarget || Math.hypot(c.targetX-c.x,c.targetY-c.y)<18) {
          // Choose a new nearby destination; no repeating orbit or prescribed loop.
          c.targetX=24+Math.random()*Math.max(1,c.width-48);
          c.targetY=24+Math.random()*Math.max(1,c.height-48);
          c.nextTarget=now+1.4+Math.random()*2.8;
        }
        let dx=c.targetX-c.x,dy=c.targetY-c.y,distance=Math.max(1,Math.hypot(dx,dy));
        let desiredX=dx/distance*(28+10*Math.sin(now*.7+c.phase));
        let desiredY=dy/distance*(28+10*Math.sin(now*.7+c.phase));
        let fleeing=now<c.startledUntil;
        if(fleeing) {
          desiredX=Math.cos(c.phase+now*.4)*75;desiredY=Math.sin(c.phase+now*.4)*75;
        }
        if(pointer.active) {
          const px=pointer.x+scrollX-c.left,py=pointer.y+scrollY-c.top;
          dx=c.x-px;dy=c.y-py;distance=Math.hypot(dx,dy);
          if(distance<110) {
            fleeing=true;
            const nx=distance>.01?dx/distance:Math.cos(c.phase);
            const ny=distance>.01?dy/distance:Math.sin(c.phase);
            const urgency=1-distance/110;
            desiredX=nx*(65+95*urgency); desiredY=ny*(65+95*urgency);
            // Slight sideways steering lets it escape along a nearby edge.
            desiredX-=ny*25;desiredY+=nx*25;
            c.nextTarget=now;
          }
        }
        desiredX+=Math.max(0,30-c.x)*7-Math.max(0,c.x-c.width+30)*7;
        desiredY+=Math.max(0,30-c.y)*7-Math.max(0,c.y-c.height+30)*7;
        const blend=1-Math.exp(-(fleeing?6:2.4)*dt);
        c.vx+=(desiredX-c.vx)*blend;c.vy+=(desiredY-c.vy)*blend;
        c.x+=c.vx*dt;c.y+=c.vy*dt;
        const heading=Math.atan2(c.vy,c.vx)+Math.PI/2;
        c.heading+=Math.atan2(Math.sin(heading-c.heading),Math.cos(heading-c.heading))*Math.min(1,dt*6);
        c.flapPhase=(c.flapPhase+dt*c.flapRate*(1+.12*Math.sin(now*.8+c.phase))*(fleeing?1.6:1))%TAU;
        const fold=.46+.48*Math.pow((1+Math.cos(c.flapPhase))/2,.7);
        const glow=(1+Math.cos(c.flapPhase))/2;
        clearLayer(paint,c.canvas);
        paint.save();paint.translate(c.x,c.y);paint.rotate(c.heading);paint.globalAlpha=.78;
        // Butterfly-shaped glow: shadow follows the wing sprite, not a circle.
        paint.shadowColor='#2f7d5a40';paint.shadowBlur=3+glow*4;paint.shadowOffsetY=0;
        for(const side of [-1,1]) {
          paint.save();paint.scale(side*fold*6,6);
          paint.drawImage(sprite,-.1,-2,2.4,3.8);paint.restore();
        }
        paint.shadowColor='transparent';paint.shadowBlur=0;paint.shadowOffsetY=0;
        paint.fillStyle='#286b4e';paint.beginPath();paint.ellipse(0,.72,.42,2.4,0,0,TAU);paint.fill();
        paint.restore();
      }
    }
    function flightTarget(b, now) {
      const target=b.target;
      if (b.personality === 'burst') { target.x = b.wanderX; target.y = b.wanderY; return target; }
      if (b.personality === 'visitor' && b.perchState === 'approach') { target.x = b.perchX; target.y = b.perchY; return target; }
      if (b.personality === 'cursor' && b.arrived && pointer.active && now - pointer.lastMove < 8) {
        // Trails the cursor in page space, so it keeps up as you scroll.
        const radius = 60 + 25 * Math.sin(now * .4 + b.phase);
        target.x = pointer.x + scrollX + Math.cos(b.angle) * radius;
        target.y = pointer.y + scrollY + Math.sin(b.angle) * radius * .75;
        return target;
      }
      if (!b.arrived) {
        if (b.element < heroCount) {
          // Hero butterflies arrive onto their own letter of the wordmark,
          // spread across the full text instead of piling at its centre.
          const slot = hero.width / heroCount;
          target.x = hero.left + slot * (b.element + 0.5);
          target.y = (hero.top + hero.bottom) / 2 + (b.element % 2 ? hero.height * 0.2 : -hero.height * 0.2);

        } else {
          const band = hero.restSections?.[(b.element - heroCount) % hero.restSections.length];
          if (band) {
            target.x = hero.flightLeft + ((b.element * 37) % Math.max(1, Math.floor(hero.flightRight - hero.flightLeft)));
            target.y = band.top + (band.bottom - band.top) / 2;
          } else {
            target.x=(hero.left+hero.right)/2; target.y=(hero.top+hero.bottom)/2;
          }
        }
        if(Math.hypot(b.x-target.x,b.y-target.y)>55) return target;
        b.arrived=true;
      }
      // Hero butterflies stick to the name: orbit slowly above/over the
      // letters with breathing room, instead of wandering the whole hero band.
      if (b.element < heroCount) {
        // Spread across the whole word: anchor each butterfly over its own
        // letter slot, then loop above/over that slot (never all centred).
        const slot = hero.width / heroCount;
        const ax = hero.left + slot * (b.element + 0.5);
        const ay = (hero.top + hero.bottom) / 2 + (b.element % 2 ? hero.height * 0.22 : -hero.height * 0.22);
        const roam = .5 + .5 * Math.sin(now * .19 + b.phase);
        const orbitX = slot * (0.85 + 0.35 * roam) + 18;
        const orbitY = hero.height * (0.2 + 0.13 * (.5 + .5 * Math.sin(now * .23 + b.phase * 2)));
        const turn = b.angle + Math.sin(now * .27 + b.phase) * .35;
        target.x = ax + Math.cos(turn) * orbitX;
        target.y = ay + Math.sin(turn) * orbitY;
        target.x = Math.max(hero.flightLeft, Math.min(hero.flightRight, target.x));
        target.y = Math.max(hero.flightTop, Math.min(hero.flightBottom, target.y));
        return target;
      }
      {
        // Zone roaming: each butterfly has a home band (page split by index)
        // and mostly wanders inside it, so scrolling or chasing one never
        // drags the whole swarm to one place. Occasional free detour across
        // the full page (15%) keeps them feeling active.
        const pageH = Math.max(1, hero.flightBottom - hero.flightTop);
        // Hero keeps its original number; every other section gets 2 (desktop)
        // or 1 (mobile), roaming inside its own band.
        const band = b.element < heroCount
          ? hero.heroBand
          : hero.restSections?.[(b.element - heroCount) % hero.restSections.length];
        const sec = band || { top: hero.flightTop, bottom: hero.flightBottom };
        const bandTop = sec.top, bandH = Math.max(1, sec.bottom - sec.top);
        if (now > b.nextWander || b.wanderX < hero.flightLeft || b.wanderX > hero.flightRight) {
          b.wanderX = hero.flightLeft + Math.random() * Math.max(1, hero.flightRight - hero.flightLeft);
          if (Math.random() < 0.85) {
            b.wanderY = bandTop + Math.random() * bandH;
          } else {
            b.wanderY = hero.flightTop + Math.random() * pageH;
          }
          b.nextWander = now + 3 + Math.random() * 4;
        }
        const turn = b.angle + Math.sin(now *.27 + b.phase) * .35;
        target.x = b.wanderX + Math.cos(turn) * 52;
        target.y = b.wanderY + Math.sin(turn) * 38;
        target.x = Math.max(hero.flightLeft, Math.min(hero.flightRight, target.x));
        target.y = Math.max(hero.flightTop, Math.min(hero.flightBottom, target.y));
        return target;
      }
    }
    function frame(ms) {
      frameId = 0;
      if (disposed || document.hidden) return;
      // Render at the display cadence; flight and wing rhythms use elapsed seconds.
      const dt = lastTime === null ? 0 : Math.max(0, Math.min((ms-lastTime)/1000,.06));
      lastTime = ms; simulationTime += dt; const now = simulationTime;
      if (resizePending) { resize(); resizePending = false; }
      if (layoutPending) { measureContent(); layoutPending = false; }
      if (scrollPending) {
        if (pointer.touch) { pointer.active=false; pointerPending=false; }
        if(smallDevice && Math.abs(scrollY-previousScrollY)>3) {
          for(const c of accentCompanions.values()) if(now>=c.startleCooldown && c.bottom-scrollY>0 && c.top-scrollY<height) {
            c.startledUntil=now+.4;c.startleCooldown=now+1.8;
          }
        }
        previousScrollX=scrollX; previousScrollY=scrollY;
        scrollPending = false;
      }
      if (pointerPending) { move(); pointerPending = false; }
      if (pointer.touch && now >= pointer.expiresAt) pointer.active = false;
      clearLayer(backCtx,canvas); clearLayer(frontCtx,frontCanvas);
      const idle = now - pointer.lastMove > .45;
      frameCount++;
      nightBlend += ((root.classList.contains('dark') ? 1 : 0) - nightBlend) * Math.min(1, dt * 2.5);
      for (let k = butterflies.length - 1; k >= 0; k--) if (now > butterflies[k].life) butterflies.splice(k, 1);
      if (summon) {
        let best = null, bestDistance = Infinity;
        const top = summon.element.getBoundingClientRect().top + scrollY;
        for (const b of butterflies) {
          if (b.personality !== 'visitor' || !b.arrived) continue;
          const d = Math.hypot(b.x - summon.x - scrollX, b.y - top);
          if (d < bestDistance) { best = b; bestDistance = d; }
        }
        if (best) choosePerch(best, now, summon.element, summon.x);
        summon = null;
      }
      if (now >= nextZoom) {
        const candidates = [];
        for (const b of butterflies) {
          if (b.role !== 'hero' || b.element >= heroCount || now < b.fleeUntil || now < b.zoomUntil) continue;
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
        nextZoom = now + 4 + Math.random() * 5;
      }
      for (const b of butterflies) {
        if(now<b.entranceAt) continue;
        if (now < b.zoomUntil && Math.hypot(b.x-b.zoomX, b.y-b.zoomY) < 65) b.zoomUntil = now;
        const zooming = now < b.zoomUntil;
        const heroVisible = hero.flightBottom-scrollY > -60 && hero.flightTop-scrollY < height+60;
        if (b.role === 'hero' && !heroVisible) continue;
        const zoom = zooming ? Math.sin(Math.PI * (now-b.zoomStart) / (b.zoomUntil-b.zoomStart)) : 0;
        const fade = b.life === Infinity ? 1 : Math.min(1, (b.life - now) / .9, (now - b.bornAt) / .3);
        if (b.personality === 'visitor' && b.arrived) {
          if (b.perchState === 'free' && now > b.nextPerch && !choosePerch(b, now)) b.nextPerch = now + 2;
          if (b.perchState === 'approach' && now > b.approachUntil) takeOff(b, now);
          else if (b.perchState === 'approach' && Math.hypot(b.perchX - b.x, b.perchY - b.y) < 6) {
            b.perchState = 'perched'; b.perchedAt = now; b.perchUntil = now + 4 + Math.random() * 4;
            b.landDX = b.x - b.perchX; b.landDY = b.y - b.perchY;
          } else if (b.perchState === 'perched') {
            if (now > b.perchUntil) takeOff(b, now);
            else {
              // Settle onto the element and rest, wings half open, spreading them now and then.
              b.landDX *= Math.exp(-7 * dt); b.landDY *= Math.exp(-7 * dt);
              b.x = b.perchX + b.landDX; b.y = b.perchY + b.landDY; b.vx = b.vy = 0;
              b.heading += Math.atan2(Math.sin(b.perchTilt - b.heading), Math.cos(b.perchTilt - b.heading)) * Math.min(1, dt * 4);
              b.flapPhase = (b.flapPhase + dt * b.flapRate) % TAU;
              const settle = Math.min(1, (now - b.perchedAt) / .45), beat = (1 + Math.cos(b.flapPhase)) / 2;
              const flying = .42 + b.wingDepth * .58 * Math.pow(beat, .7);
              const bask = Math.pow(Math.max(0, Math.sin((now - b.perchedAt) * .9 + b.phase)), 6);
              const rest = .46 + .04 * Math.sin(now * 1.7 + b.phase) + .48 * bask;
              brushChips(b);
              drawButterfly(b, b.x - heroOriginX, b.y - heroOriginY, flying * (1 - settle) + rest * settle, 0, b.opacity, 0, now);
              continue;
            }
          }
        }
        b.travel += Math.hypot(b.vx, b.vy) * dt;
        if (b.personality !== 'burst' && b.personality !== 'cursor' && b.perchState === 'free' && now > b.checkAt) {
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
        if (b.role !== 'hero') { target.x = Math.max(55,Math.min(width-55,target.x)); target.y = Math.max(55,Math.min(height-55,target.y)); }
        const dxTarget = target.x - b.x, dyTarget = target.y - b.y;
        const targetDistance = Math.max(1, Math.hypot(dxTarget, dyTarget));
        const following = b.role === 'cursor' && pointer.active;
        const approaching = b.personality === 'visitor' && b.perchState === 'approach';
        const chasing = b.personality === 'cursor' && pointer.active && now - pointer.lastMove < 8;
        // Near a landing spot, distractions fade and the butterfly slows to a soft touchdown.
        const arrival = approaching ? Math.min(1, targetDistance / 90) : 1;
        let cruise = (b.arrived ? 95 : Math.min(220,80+targetDistance*.25)) + 250 * zoom;
        if (approaching) cruise = Math.min(260, 12 + targetDistance * 1.3);
        if (chasing) cruise = Math.min(240, 30 + targetDistance * 1.1);
        if (b.personality === 'burst') cruise = 90 + 80 * Math.max(0, 1 - (now - b.bornAt) / 1.5);
        const avoidance = b.avoidance;
        // Cursor companions can drift over words; a strong obstacle force used to repel them.
        const avoidanceWeight = following ? .3 : b.role === 'content' ? .65 : .85;
        let desiredX = dxTarget / targetDistance * cruise + avoidance.x*avoidanceWeight;
        let desiredY = dyTarget / targetDistance * cruise + avoidance.y*avoidanceWeight;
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
        if (b.arrived) {
          desiredX += Math.max(0,hero.flightLeft-b.x)*4-Math.max(0,b.x-hero.flightRight)*4;
          desiredY += Math.max(0,hero.flightTop-b.y)*4-Math.max(0,b.y-hero.flightBottom)*4;
        }
        // Reserve room for the full wingspan and anticipate approaching neighbors.
        for (const other of butterflies) {
          if (approaching || b.personality === 'burst') break;
          if (other === b || other.personality === 'burst' || now < other.entranceAt) continue;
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
        const desiredLimit = approaching ? 265 : chasing ? 245 : (b.arrived?145:230)+250*zoom;
        if (desiredSpeed > desiredLimit) { desiredX *= desiredLimit/desiredSpeed; desiredY *= desiredLimit/desiredSpeed; }
        // A softer steering response lets paths bend in long curves instead of snapping.
        const response = approaching ? 2.1 + (1 - arrival) * 4 : chasing ? 1.8 : 2.1;
        let ax = (desiredX - b.vx) * (response + 2.5 * zoom);
        let ay = (desiredY - b.vy) * (response + 2.5 * zoom);
        // Lazy side-to-side meander across the direction of travel, instead of jitter.
        const travelSpeed = Math.max(1, Math.hypot(b.vx, b.vy));
        const sway = arrival * (Math.sin(now * b.swayRate + b.swayPhase) + .4 * Math.sin(now * b.swayRate * 2.3 + b.phase)) * 55;
        ax += -b.vy / travelSpeed * sway; ay += b.vx / travelSpeed * sway;
        if (now < b.fleeUntil) { ax += b.fleeX * 750; ay += b.fleeY * 750; }
        const damping = Math.exp(-.8 * dt);
        b.vx = (b.vx + ax * dt) * damping; b.vy = (b.vy + ay * dt) * damping;
        const speed = Math.hypot(b.vx, b.vy), limit = now < b.fleeUntil ? 360 : approaching || chasing ? 280 : 220 + 200 * zoom;
        if (speed > limit) { b.vx *= limit / speed; b.vy *= limit / speed; }
        b.x += b.vx * dt; b.y += b.vy * dt;
        // Hard edge clamp with wingspan margin: centres never get closer
        // than a full wing to the guide/canvas corners, so wings never clip.
        {
          const edge = b.size * 2 + 8;
          const minX = hero.flightLeft + edge, maxX = hero.flightRight - edge;
          const minY = hero.flightTop + edge, maxY = hero.flightBottom - edge;
          if (b.x < minX) { b.x = minX; b.vx = Math.abs(b.vx) * 0.6; }
          if (b.x > maxX) { b.x = maxX; b.vx = -Math.abs(b.vx) * 0.6; }
          if (b.y < minY) { b.y = minY; b.vy = Math.abs(b.vy) * 0.6; }
          if (b.y > maxY) { b.y = maxY; b.vy = -Math.abs(b.vy) * 0.6; }
        }
        const heading = Math.atan2(b.vy, b.vx) + Math.PI / 2;
        b.heading += Math.atan2(Math.sin(heading - b.heading), Math.cos(heading - b.heading)) * Math.min(1, dt * 3);
        brushChips(b);
        const edgePad = b.size * 2 + 8;
        const cssW = Math.max(1, hero.flightRight - hero.flightLeft + 60);
        const screenX = Math.max(edgePad, Math.min(cssW - edgePad, b.x - heroOriginX));
        const screenY = b.y - heroOriginY;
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
        drawButterfly(b, screenX, screenY, fold, asymmetry, b.opacity * fade, beat, now);
      }
      drawAccentCompanions(now,dt);
      scheduleFrame();
    }
    function clearLayer(context,layer) {
      context.save(); context.setTransform(1,0,0,1,0,0);
      context.clearRect(0,0,layer.width,layer.height); context.restore();
    }
    function scheduleFrame() {
      if (!disposed && !frameId && !document.hidden) frameId = requestAnimationFrame(frame);
    }
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { cancelAnimationFrame(frameId); frameId = 0; }
      else { previousScrollX=scrollX; previousScrollY=scrollY; lastTime = null; scrollPending = true; resizePending = true; scheduleFrame(); }
    }, {signal:controller.signal});
    const observer = new ResizeObserver(() => { layoutPending = true; });
    const content = document.querySelector('.field-guide');
    if (content) observer.observe(content);
    const mutations = new MutationObserver(records => {
      for(const record of records) for(const node of record.addedNodes) {
        if(node.nodeType===1 && (node.matches?.(accentSelector+', .sarvam-case') || node.querySelector?.(accentSelector))) {
          layoutPending=true; return;
        }
      }
    });
    if(content) mutations.observe(content,{childList:true,subtree:true});
    resize(); prepareWings();
    document.fonts.ready.then(() => { if (!disposed) layoutPending = true; });
    scheduleFrame();
    return () => {
      disposed = true; controller.abort(); observer.disconnect(); mutations.disconnect();
      for(const companion of accentCompanions.values()) companion.canvas.remove();
      accentCompanions.clear();
      for(const [parent,position] of positionedParents) if(parent.style.position==='relative') parent.style.position=position;
      positionedParents.clear();
      cancelAnimationFrame(frameId); frameId = 0;
      watercolorTextures.clear(); wingSprites.clear();
      for (const chip of chips) clearTimeout(chip.timer);
      butterflies.length = 0;
      clearLayer(backCtx,canvas); clearLayer(frontCtx,frontCanvas);
    };

}

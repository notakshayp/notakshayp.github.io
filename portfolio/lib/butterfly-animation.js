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
    }
    const pointer = { x: 0, y: 0, vx: 0, vy: 0, lastMove: -Infinity, active: false, touch: false, expiresAt: Infinity };
    const palettes = ['#d8c5e8', '#edc7cf', '#f1c6af', '#e9d7aa', '#bccfe7', '#2f7d5a'];
    const bodyColors = ['#c1a0dc', '#dfa4b3', '#dfa78b', '#d8bd80', '#98b5da', '#286b4e'];
    const heroCount = smallDevice ? 2 : 8;
    const butterflies = Array.from({ length: smallDevice ? 8 : 18 }, (_, i) => ({
      shape: 1, travel: 0, checkAt: 0, detourUntil: 0,
      role: 'hero', entranceAt: i*.22+Math.random()*.12, arrived: false,
      front: i % 2 === 0, initialized: false,
      // A few are seen in profile, wings beating above the body.
      side: i % 3 === 1, facing: 1, pitch: 0,
      target: {x:0, y:0}, avoidance: {x:0, y:0},
      element: i, anchorIndex: -1, anchorUntil: 0,
      drift: .45 + Math.random() * .35,
      x: Math.random() * innerWidth, y: Math.random() * innerHeight,
      wanderX: Math.random() * innerWidth, wanderY: Math.random() * innerHeight,
      nextWander: 0,
      zoomStart: 0, zoomUntil: 0, zoomX: 0, zoomY: 0,
      vx: 0, vy: 0, angle: i * 2.39996, phase: Math.random() * TAU,
      flapPhase: Math.random() * TAU, flapRate: 8 + Math.random() * 4, flapBoost: 1,
      rhythmRate: .35 + Math.random() * .7, wingDepth: .65 + Math.random() * .3,
      nextGlide: 2 + Math.random() * 8, glideStart: 0, glideUntil: 0,
      radius: 95 + (i % 4) * 27, speed: .55 + Math.random() * .6,
      direction: i % 2 ? 1 : -1, size: 10 + Math.random() * 5,
      opacity: .9,
      color: palettes[i % 5],
      bodyColor: bodyColors[i % 5],
      steerX: 0, steerY: 0, turn: 0, bank: 0,
      heading: 0, fleeUntil: 0, fleeX: 0, fleeY: 0
    }));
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
    function renderWing(ctx, side, size, color, fold, shape, part = 'both') {
      const fore = part !== 'hind', hind = part !== 'fore';
      ctx.save(); ctx.scale(side * fold * size, size);
      ctx.globalAlpha = .72;
      const wash = ctx.createLinearGradient(0, .2, 1.8, -1.5);
      wash.addColorStop(0, color + 'd9'); wash.addColorStop(.65, color + 'a6');
      wash.addColorStop(1, color + '40');
      ctx.fillStyle = wash;
      // Wide, tapered upper wings and soft teardrop lower wings.
      if (fore) { ctx.beginPath(); ctx.moveTo(0, .12);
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
      ctx.closePath(); ctx.fill(); paintTexture(ctx, color, shape); }
      if (hind) { ctx.beginPath(); ctx.moveTo(0, .13);
      ctx.bezierCurveTo(.58, .04, 1.55, .02, 1.52, .7);
      ctx.bezierCurveTo(1.47, 1.17, 1.06, 1.66, .77, 1.48);
      ctx.bezierCurveTo(.37, 1.22, .14, .53, 0, .13);
      ctx.closePath(); ctx.fill(); paintTexture(ctx, color, shape); }
      // A second translucent wash gives depth without intricate markings.
      ctx.globalAlpha = .24; ctx.fillStyle = color;
      if (fore) { ctx.beginPath(); ctx.moveTo(.06, .1);
      ctx.bezierCurveTo(.5, -.72, 1.49, -1.54, 1.73, -1.36);
      ctx.bezierCurveTo(1.91, -.9, 1.58, -.17, 1.1, -.02);
      ctx.closePath(); ctx.fill(); }
      if (hind) { ctx.beginPath(); ctx.moveTo(.06, .17);
      ctx.bezierCurveTo(.84, .12, 1.6, .51, 1.18, 1.05);
      ctx.bezierCurveTo(.85, 1.4, .42, .76, .06, .17);
      ctx.fill(); }
      ctx.restore();
    }
    // Bake all watercolor work once. Each animation frame draws two small sprites.
    const wingSprites = new Map();
    function prepareWings() {
      for (const color of palettes) for (const part of ['fore', 'hind']) {
        const sprite = document.createElement('canvas'); sprite.width = 96; sprite.height = 152;
        const paint = sprite.getContext('2d'); paint.translate(4, 80);
        renderWing(paint, 1, 40, color, 1, 1, part);
        wingSprites.set(color + part, sprite);
      }
    }
    // Each wing panel hinges at the body: `fold` is its projected width (cos of its
    // elevation), `sweep` rotates it forward/back around the shoulder.
    function wingPanel(side, size, color, part, fold, sweep) {
      ctx.save(); ctx.rotate(-side * sweep); ctx.scale(side * Math.max(.04, fold) * size, size);
      ctx.drawImage(wingSprites.get(color + part), -.1, -2, 2.4, 3.8); ctx.restore();
    }
    // Profile view: the wing's span points up, scaled by sin(angle above horizontal).
    function sideWing(size, color, part, lift, sweep) {
      ctx.save(); ctx.translate(-size * .08, size * .02); ctx.rotate(sweep);
      ctx.transform(0, -Math.sin(lift) * size * .9, -size * .8, 0, 0, 0);
      ctx.drawImage(wingSprites.get(color + part), -.1, -2, 2.4, 3.8); ctx.restore();
    }
    function wing(side, size, color, foreFold, hindFold, sweep) {
      wingPanel(side, size, color, 'hind', hindFold, sweep * -.6);
      wingPanel(side, size, color, 'fore', foreFold, sweep);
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
      const foreSprite=wingSprites.get('#2f7d5afore'), hindSprite=wingSprites.get('#2f7d5ahind');
      if(!foreSprite || !hindSprite) return;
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
        const turnRate=Math.atan2(Math.sin(heading-c.heading),Math.cos(heading-c.heading))*3.5*Math.min(1,Math.hypot(c.vx,c.vy)/40);
        c.heading+=Math.max(-3.2,Math.min(3.2,turnRate))*dt;
        c.flapPhase=(c.flapPhase+dt*c.flapRate*(1+.12*Math.sin(now*.8+c.phase))*(fleeing?1.6:1))%TAU;
        // Same hinged wingbeat as the main butterflies; the hindwing trails the forewing.
        const warped=c.flapPhase+.35*Math.sin(c.flapPhase);
        const foreFold=Math.cos(.12+1.15*(1+Math.cos(warped))/2);
        const hindFold=Math.cos(.12+1.15*(1+Math.cos(warped-.55))/2);
        const glow=foreFold;
        clearLayer(paint,c.canvas);
        paint.save();paint.translate(c.x,c.y);paint.rotate(c.heading);paint.globalAlpha=.78;
        // Butterfly-shaped glow: shadow follows the wing sprite, not a circle.
        paint.shadowColor='#2f7d5a40';paint.shadowBlur=3+glow*4;paint.shadowOffsetY=0;
        for(const side of [-1,1]) for(const [sprite,fold] of [[hindSprite,hindFold],[foreSprite,foreFold]]) {
          paint.save();paint.scale(side*Math.max(.04,fold)*6,6);
          paint.drawImage(sprite,-.1,-2,2.4,3.8);paint.restore();
        }
        paint.shadowColor='transparent';paint.shadowBlur=0;paint.shadowOffsetY=0;
        paint.fillStyle='#286b4e';paint.beginPath();paint.ellipse(0,.72,.42,2.4,0,0,TAU);paint.fill();
        paint.restore();
      }
    }
    function flightTarget(b, now) {
      const target=b.target;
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
        b.travel += Math.hypot(b.vx, b.vy) * dt;
        if (now > b.checkAt) {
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
        const baseCruise = b.arrived ? 95 : Math.min(220,80+targetDistance*.25);
        const cruise = baseCruise + 250 * zoom;
        const avoidance = b.avoidance;
        // Cursor companions can drift over words; a strong obstacle force used to repel them.
        const avoidanceWeight = following ? .3 : b.role === 'content' ? .65 : .85;
        let desiredX = dxTarget / targetDistance * cruise + avoidance.x*avoidanceWeight;
        let desiredY = dyTarget / targetDistance * cruise + avoidance.y*avoidanceWeight;
        if (b.role === 'content') {
          desiredX -= Math.sin(b.angle) * 28 * b.direction;
          desiredY += Math.cos(b.angle) * 28 * b.direction;
        }
        if (targetDistance < 28) {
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
          if (other === b) continue;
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
        const desiredLimit = (b.arrived?145:230)+250*zoom;
        if (desiredSpeed > desiredLimit) { desiredX *= desiredLimit/desiredSpeed; desiredY *= desiredLimit/desiredSpeed; }
        // Ease the steering goal so new targets bend the path instead of jerking it.
        const urgent = now < b.fleeUntil || zoom > 0;
        const ease = 1 - Math.exp(-dt * (urgent ? 9 : 2.6));
        b.steerX += (desiredX - b.steerX) * ease; b.steerY += (desiredY - b.steerY) * ease;
        const response = following ? 1.9 : 2.4;
        let ax = (b.steerX - b.vx) * (response + 4 * zoom);
        let ay = (b.steerY - b.vy) * (response + 4 * zoom);
        ax += Math.sin(now * 3 + b.phase) * 35;
        ay += Math.cos(now * 2.5 + b.phase) * 35;
        if (now < b.fleeUntil) { ax += b.fleeX * 1200; ay += b.fleeY * 1200; }
        const damping = Math.exp(-.8 * dt);
        const previousVx = b.vx, previousVy = b.vy, previousSpeed = Math.hypot(b.vx, b.vy);
        b.vx = (b.vx + ax * dt) * damping; b.vy = (b.vy + ay * dt) * damping;
        // Cap the turn rate: butterflies arc through turns and slow down for tight ones.
        if (previousSpeed > 25 && now >= b.fleeUntil) {
          const from = Math.atan2(previousVy, previousVx);
          const turn = Math.atan2(Math.sin(Math.atan2(b.vy, b.vx) - from), Math.cos(Math.atan2(b.vy, b.vx) - from));
          const maxTurn = (2.4 + 3 * zoom) * dt;
          if (Math.abs(turn) > maxTurn) {
            const angle = from + Math.sign(turn) * maxTurn;
            const brake = 1 - (1 - Math.max(0, Math.cos(turn))) * Math.min(1, dt * 3);
            const s = Math.hypot(b.vx, b.vy) * brake;
            b.vx = Math.cos(angle) * s; b.vy = Math.sin(angle) * s;
          }
        }
        const speed = Math.hypot(b.vx, b.vy), limit = now < b.fleeUntil ? 360 : 220 + 200 * zoom;
        if (speed > limit) { b.vx *= limit / speed; b.vy *= limit / speed; }
        b.x += b.vx * dt; b.y += b.vy * dt;
        // Hard edge clamp with wingspan margin: centres never get closer
        // than a full wing to the guide/canvas corners, so wings never clip.
        // They slide along the edge rather than bouncing, so steering curves them away.
        {
          const edge = b.size * 2 + 8;
          const minX = hero.flightLeft + edge, maxX = hero.flightRight - edge;
          const minY = hero.flightTop + edge, maxY = hero.flightBottom - edge;
          if (b.x < minX) { b.x = minX; b.vx = Math.max(0, b.vx); }
          if (b.x > maxX) { b.x = maxX; b.vx = Math.min(0, b.vx); }
          if (b.y < minY) { b.y = minY; b.vy = Math.max(0, b.vy); }
          if (b.y > maxY) { b.y = maxY; b.vy = Math.min(0, b.vy); }
        }
        // Turn the body smoothly; when hovering slowly, hold the current heading.
        const flightSpeed = Math.hypot(b.vx, b.vy);
        const heading = Math.atan2(b.vy, b.vx) + Math.PI / 2;
        const headingError = Math.atan2(Math.sin(heading - b.heading), Math.cos(heading - b.heading));
        const headingRate = Math.max(-3.2, Math.min(3.2, headingError * 3.5 * Math.min(1, flightSpeed / 70)));
        b.heading += headingRate * dt;
        b.turn += (headingRate - b.turn) * Math.min(1, dt * 4);
        const edgePad = b.size * 2 + 8;
        const cssW = Math.max(1, hero.flightRight - hero.flightLeft + 60);
        const screenX = Math.max(edgePad, Math.min(cssW - edgePad, b.x - heroOriginX));
        const screenY = b.y - heroOriginY;
        ctx = b.front ? frontCtx : backCtx;
        ctx.save(); ctx.translate(screenX,screenY); if (!b.side) ctx.rotate(b.heading);
        ctx.globalAlpha = b.opacity;
        const fleeing = now < b.fleeUntil;
        if (now > b.nextGlide && !fleeing && !zooming) {
          b.glideStart = now; b.glideUntil = now + .35 + Math.random() * .65;
          b.nextGlide = b.glideUntil + 3 + Math.random() * 7;
        }
        const rhythm = 1 + .16 * Math.sin(now * b.rhythmRate + b.phase)
          + .06 * Math.sin(now * 2.1 + b.phase * 2);
        const flightEffort = Math.min(1, flightSpeed / 150);
        // Ease the wingbeat tempo instead of jumping when fleeing or zooming.
        const boost = fleeing ? 1.55 : 1 + flightEffort * .15 + zoom * .6;
        b.flapBoost += (boost - b.flapBoost) * Math.min(1, dt * 5);
        b.flapPhase = (b.flapPhase + dt * b.flapRate * rhythm * b.flapBoost) % TAU;
        // Wings rotate about the body: elevation 0 = flat open, ~80deg = nearly
        // clapped together over the back. Projected width is cos(elevation), so
        // they linger open and whip through the closed position, like real wings.
        const warped = b.flapPhase + .35 * Math.sin(b.flapPhase);
        const elevation = phase => .12 + 1.3 * b.wingDepth * (1 - Math.cos(phase)) / 2;
        // The hindwing trails the forewing, so the wing flexes instead of moving as one plate.
        const foreLift = elevation(warped + Math.PI), hindLift = elevation(warped + Math.PI - .55);
        const glideRaw = !fleeing && !zooming && now < b.glideUntil ? Math.min(1,
          (now - b.glideStart) / .3, (b.glideUntil - now) / .3) : 0;
        const glideBlend = glideRaw * glideRaw * (3 - 2 * glideRaw);
        const glideLift = .45;
        const foreFold = Math.cos(foreLift * (1 - glideBlend) + glideLift * glideBlend);
        const hindFold = Math.cos(hindLift * (1 - glideBlend) + (glideLift + .08) * glideBlend);
        // Forewings sweep forward on the downstroke and back on the upstroke.
        const sweep = .13 * Math.sin(warped) * (1 - glideBlend);
        // Bank into turns: the inner wing tucks slightly.
        b.bank += (Math.max(-.12, Math.min(.12, b.turn * .05)) - b.bank) * Math.min(1, dt * 6);
        const asymmetry = .025 * Math.sin(now * 1.5 + b.phase) + b.bank;
        // Each downstroke lifts the body a touch.
        ctx.translate(0, -Math.sin(warped) * b.size * .08);
        if (b.side) {
          // Turn around by swinging through a narrow head-on view, never by flipping.
          if (Math.abs(b.vx) > 15) b.facing += (Math.sign(b.vx) - b.facing) * Math.min(1, dt * 3.5);
          const pitchGoal = Math.max(-.35, Math.min(.35, Math.atan2(b.vy, Math.abs(b.vx) + 30) * .6));
          b.pitch += (pitchGoal - b.pitch) * Math.min(1, dt * 3);
          const facing = Math.sign(b.facing || 1) * Math.max(.18, Math.abs(b.facing));
          ctx.rotate(b.pitch * Math.sign(facing)); ctx.scale(facing, 1);
          // Gliding in profile: wings held in a raised V rather than flat (a thin line).
          const liftOf = raw => (raw * 1.15 - .2) * (1 - glideBlend) + .95 * glideBlend;
          const fore = liftOf(foreLift), hind = liftOf(hindLift);
          const s = b.size, sideSweep = -.18 * Math.sin(warped) * (1 - glideBlend);
          // Far wings sit slightly behind and fainter, peeking past the near pair.
          ctx.globalAlpha = b.opacity * .55;
          sideWing(s, b.color, 'hind', hind + .1, sideSweep * .5 + .08);
          sideWing(s, b.color, 'fore', fore + .1, sideSweep + .08);
          ctx.globalAlpha = b.opacity;
          ctx.fillStyle = b.bodyColor; ctx.strokeStyle = b.bodyColor;
          ctx.beginPath(); ctx.ellipse(-s * .12, s * .02, s * .46, s * .085, 0, 0, TAU); ctx.fill();
          ctx.beginPath(); ctx.arc(s * .38, -s * .02, s * .1, 0, TAU); ctx.fill();
          const sway = .05 * Math.sin(warped - 1);
          ctx.lineWidth = Math.max(.5, s * .035); ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(s * .42, -s * .08);
          ctx.quadraticCurveTo(s * .6, -s * .35, s * (.78 + sway), -s * (.5 - sway)); ctx.stroke();
          ctx.globalAlpha = b.opacity * .92;
          sideWing(s, b.color, 'hind', hind, sideSweep * .5);
          sideWing(s, b.color, 'fore', fore, sideSweep);
          ctx.restore(); continue;
        }
        // Wings tilted toward edge-on show denser pigment.
        ctx.globalAlpha = b.opacity * Math.min(1, .82 + .3 * (1 - foreFold));
        // Butterfly-shaped glow: the shadow follows the wing silhouette.
        // Keep it very subtle (low alpha) and let it breathe slightly with the flap.
        ctx.shadowColor = b.color + '33';
        ctx.shadowBlur = 3 + foreFold * 4;
        ctx.shadowOffsetY = 0;
        wing(-1, b.size, b.color, foreFold * (1 + asymmetry), hindFold * (1 + asymmetry), sweep);
        wing(1, b.size, b.color, foreFold * (1 - asymmetry), hindFold * (1 - asymmetry), sweep);
        ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
        ctx.globalAlpha = b.opacity;
        ctx.fillStyle = b.bodyColor; ctx.strokeStyle = b.bodyColor;
        ctx.beginPath(); ctx.ellipse(0, b.size * .12, b.size * .07, b.size * .4, 0, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.arc(0, -b.size * .32, b.size * .085, 0, TAU); ctx.fill();
        // Antennae sway gently with the wingbeat.
        const sway = .04 * Math.sin(warped - 1);
        ctx.lineWidth = Math.max(.5, b.size * .035); ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-b.size * .03, -b.size * .36);
        ctx.quadraticCurveTo(-b.size * .1, -b.size * .6, -b.size * (.22 + sway), -b.size * .78);
        ctx.moveTo(b.size * .03, -b.size * .36);
        ctx.quadraticCurveTo(b.size * .1, -b.size * .6, b.size * (.22 + sway), -b.size * .78);
        ctx.stroke();
        ctx.restore();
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
      clearLayer(backCtx,canvas); clearLayer(frontCtx,frontCanvas);
    };

}

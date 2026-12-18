const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;

/* ---------- persistent WebGL scene: liquid ocean orb, cage, rings, dust ---------- */
(() => {
  const cv = $('#gl');
  if (!window.THREE || !cv) return;
  let r;
  try { r = new THREE.WebGLRenderer({canvas: cv, alpha: true, antialias: innerWidth > 800}); } catch (e) { return; }
  const mobile = innerWidth < 800;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(45, 1, .1, 100);
  cam.position.z = 11;
  const g = new THREE.Group(); scene.add(g);
  const mat = new THREE.ShaderMaterial({
    transparent: true, uniforms: {t: {value: 0}},
    vertexShader: `uniform float t; varying vec3 vN; varying float vD;
      void main(){ vec3 p=position; float d=sin(p.x*1.6+t)*sin(p.y*1.9+t*1.2)*sin(p.z*1.4+t*.8);
      p+=normal*d*.5; vD=d; vN=normalize(normalMatrix*normal);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`,
    fragmentShader: `varying vec3 vN; varying float vD;
      void main(){ float f=pow(1.-max(dot(normalize(vN),vec3(0.,0.,1.)),0.),2.2);
      vec3 c=mix(vec3(.04,.36,1.),vec3(0.,.83,1.),clamp(f+vD*.6,0.,1.)); c+=vec3(1.)*pow(f,3.)*.9;
      gl_FragColor=vec4(c,.93); }`});
  const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(2.2, mobile ? 20 : 40), mat);
  const cage = new THREE.Mesh(new THREE.IcosahedronGeometry(3.1, 1), new THREE.MeshBasicMaterial({color: 0x0b5cff, wireframe: true, transparent: true, opacity: .28}));
  const ring = new THREE.Mesh(new THREE.TorusGeometry(3.9, .025, 8, 160), new THREE.MeshBasicMaterial({color: 0x00a6ff}));
  ring.rotation.x = 1.2;
  const ring2 = ring.clone(); ring2.rotation.set(.4, 1.1, 0); ring2.scale.setScalar(1.2);
  g.add(orb, cage, ring, ring2);
  const bits = [...Array(mobile ? 6 : 12)].map((_, i) => {
    const m = new THREE.Mesh(new THREE.OctahedronGeometry(.26), new THREE.MeshBasicMaterial({color: i % 2 ? 0x00c6ff : 0x0b5cff, wireframe: true}));
    g.add(m); return m;
  });
  const n = mobile ? 450 : 1400, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { pos[i * 3] = (Math.random() - .5) * 44; pos[i * 3 + 1] = (Math.random() - .5) * 30; pos[i * 3 + 2] = (Math.random() - .5) * 20 - 6; }
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const dust = new THREE.Points(pg, new THREE.PointsMaterial({color: 0x0b5cff, size: .06, transparent: true, opacity: .55}));
  scene.add(dust);
  const build = new THREE.Group();
  const buildBlocks = [];
  for (let floor = 0; floor < 5; floor++) {
    for (let col = 0; col < 4 - (floor % 2); col++) {
      const block = new THREE.Mesh(
        new THREE.BoxGeometry(.95, .55, .72),
        new THREE.MeshPhysicalMaterial({color: floor % 2 ? 0x147cff : 0x58dcff, emissive:0x092d70, emissiveIntensity:.28, metalness:.35, roughness:.22, transparent:true, opacity:.92})
      );
      block.userData.target = new THREE.Vector3((col - 1.5) * 1.05, -5.2 + floor * .68, -2);
      block.position.set(block.userData.target.x + (col % 2 ? 7 : -7), -9 - floor, block.userData.target.z);
      build.add(block); buildBlocks.push(block);
    }
  }
  const craneColumn = new THREE.Mesh(new THREE.BoxGeometry(.12,5.8,.12),new THREE.MeshBasicMaterial({color:0x55dcff,transparent:true,opacity:.6}));
  craneColumn.position.set(3.2,-2.9,-2);
  const craneArm = new THREE.Mesh(new THREE.BoxGeometry(3.2,.12,.12),new THREE.MeshBasicMaterial({color:0x55dcff,transparent:true,opacity:.6}));
  craneArm.position.set(1.8,.1,-2);
  build.add(craneColumn,craneArm);
  build.position.x = innerWidth >= 900 ? 5.2 : 2.4;
  scene.add(build);
  const floor = new THREE.GridHelper(38, 38, 0x00c6ff, 0x0b5cff);
  floor.material.transparent = true;
  floor.material.opacity = .16;
  floor.position.y = -7;
  scene.add(floor);
  const energyRings = [4.4, 5.2, 6].map((radius, i) => {
    const mesh = new THREE.Mesh(new THREE.TorusGeometry(radius, .012, 6, 180), new THREE.MeshBasicMaterial({color:i===1?0xffffff:0x00c6ff,transparent:true,opacity:i===1?.34:.18}));
    mesh.rotation.x = Math.PI / 2 + i * .08;
    scene.add(mesh);
    return mesh;
  });

  let W = 0, H = 0, wide = true, px = 0, py = 0, vel = 0, last = scrollY, spin = 0;
  function size() {
    if (innerWidth === W && Math.abs(innerHeight - H) < 120) return;
    W = innerWidth; H = innerHeight; wide = W >= 900;
    r.setPixelRatio(Math.min(devicePixelRatio, wide ? 2 : 1.5));
    r.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix();
  }
  addEventListener('resize', size); size();
  addEventListener('pointermove', e => { px = e.clientX / W - .5; py = e.clientY / H - .5; }, {passive: true});

  function frame(t) {
    t *= .001;
    const max = Math.max(1, document.documentElement.scrollHeight - H), p = Math.min(1, scrollY / max);
    vel += (Math.abs(scrollY - last) - vel) * .1; last = scrollY; spin += vel * .004;
    mat.uniforms.t.value = t;
    const bx = wide ? 3.4 : 0, by = wide ? .1 : 2.5, bs = wide ? 1 : .62;
    g.position.x += ((wide ? bx * Math.cos(p * Math.PI * 4) : Math.sin(p * Math.PI * 4) * .9) - g.position.x) * .06;
    g.position.y += ((by + Math.sin(t * .6) * .25 + Math.sin(p * Math.PI * 3) * (wide ? 1.1 : .5)) - g.position.y) * .06;
    g.scale.setScalar(bs * (1 - .3 * Math.min(1, p * 4)));
    g.rotation.y += (px * .8 + spin - g.rotation.y) * .04; g.rotation.x += (py * .5 - g.rotation.x) * .04;
    cage.rotation.y = t * .15; ring.rotation.z = t * .3; ring2.rotation.z = -t * .22;
    floor.position.z = (p * 5) % 38;
    energyRings.forEach((mesh,i)=>{mesh.rotation.z=t*(i%2?.08:-.05); mesh.position.y=-6.8+i*.18});
    bits.forEach((m, i) => { const a = t * .4 + i * 2.4; m.position.set(Math.cos(a) * (4.6 + i % 3 * .5), Math.sin(a * 1.3 + i) * 2.6, Math.sin(a) * 3.4); m.rotation.set(a, a * 1.3, 0); });
    dust.rotation.y = t * .01 + p * .6; dust.position.y = p * 4;
    build.position.x += ((wide ? 5.2 : 2.4) - build.position.x) * .05;
    buildBlocks.forEach((block,i)=>{
      const local = Math.max(0,Math.min(1,p * 1.35 - i / buildBlocks.length * .18));
      block.position.x += (block.userData.target.x * local + (block.position.x > 0 ? 7 : -7) * (1-local) - block.position.x) * .06;
      block.position.z += (block.userData.target.z - block.position.z) * .06;
      block.position.y += (block.userData.target.y * local + (-9 - i*.08) * (1-local) - block.position.y) * .06;
      block.rotation.y += .003;
    });
    r.render(scene, cam);
    if (!calm && !document.hidden) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !calm) requestAnimationFrame(frame); });
})();

/* ---------- UI ---------- */
const bar = $('#bar'), head = $('header');
const stsAutoVideo = $('#stsAutoVideo');
if (stsAutoVideo) {
  stsAutoVideo.muted = true;
  const startVideo = () => stsAutoVideo.play().catch(() => {});
  stsAutoVideo.addEventListener('canplay', startVideo, {once:true});
  stsAutoVideo.addEventListener('loadedmetadata', startVideo, {once:true});
  startVideo();
}
(() => {
  const left = $('#stsDoorLeft'), right = $('#stsDoorRight');
  if (!left || !right) return;
  const syncStart = () => {
    left.currentTime = 0;
    right.currentTime = 0;
    left.play().catch(() => {});
    right.play().catch(() => {});
  };
  let ready = 0;
  [left, right].forEach(video => {
    const markReady = () => {
      ready++;
      if (ready === 2) syncStart();
    };
    if (video.readyState >= 3) markReady();
    else video.addEventListener('canplay', markReady, {once:true});
  });
  setTimeout(() => {
    if (left.readyState >= 3 && right.readyState >= 3) syncStart();
  }, 600);
  const startOnInteraction = () => {
    left.play().catch(() => {});
    right.play().catch(() => {});
  };
  addEventListener('pointerdown', startOnInteraction, {once:true});
  addEventListener('keydown', startOnInteraction, {once:true});
  left.addEventListener('ended', syncStart);
  right.addEventListener('ended', syncStart);
})();
addEventListener('scroll', () => {
  bar.style.transform = `scaleX(${scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight)})`;
  head.classList.toggle('sc', scrollY > 20);
}, {passive: true});

$$('.hero h1').forEach(h => {
  const t = h.textContent.trim().split(/\s+/);
  h.setAttribute('aria-label', t.join(' '));
  h.textContent = t.join(' ');
});

/* Scroll-direction-aware geometric 3D accents for the whole page. */
let previousGeometryScrollY = scrollY;
let geometryScrollDirection = 'down';
document.body.dataset.scrollDirection = geometryScrollDirection;
addEventListener('scroll', () => {
  const nextDirection = scrollY >= previousGeometryScrollY ? 'down' : 'up';
  if (nextDirection !== geometryScrollDirection) {
    geometryScrollDirection = nextDirection;
    document.body.dataset.scrollDirection = geometryScrollDirection;
  }
  previousGeometryScrollY = scrollY;
}, {passive:true});

const geometryMarkup = shape => {
  if (shape === 'cube') return '<span class="geo-face geo-front"></span><span class="geo-face geo-back"></span><span class="geo-face geo-left"></span><span class="geo-face geo-right"></span><span class="geo-face geo-top"></span><span class="geo-face geo-bottom"></span>';
  if (shape === 'cuboid') return '<span class="geo-face geo-front"></span><span class="geo-face geo-back"></span><span class="geo-face geo-left"></span><span class="geo-face geo-right"></span><span class="geo-face geo-top"></span><span class="geo-face geo-bottom"></span>';
  return '';
};

/* Academy: transform dense course/process grids into a 3D, 4-second orbit layout. */
const orbitPage = /(^|\/)(academy|about|index)\.html$/.test(location.pathname) ||
  !!$$('h2').find(h => /principles|partnership|academy|courses|live projects|placement/i.test(h.textContent));
if (orbitPage) {
  $$('.grid').forEach((grid, gridIndex) => {
    const sectionText = grid.closest('section')?.textContent || '';
    if (/STS Principles|principles|partnership|academy|courses|live projects|placement/i.test(sectionText)) {
      grid.classList.add('academy-orbit-grid');
      grid.style.setProperty('--grid-index', gridIndex);
    }
  });
  $$('.academy-orbit-grid > .card').forEach((card, cardIndex) => {
    card.classList.add('academy-orbit-card');
    card.classList.add(['academy-shape-hexagon','academy-shape-pentagon','academy-shape-cube','academy-shape-cuboid'][cardIndex % 4]);
  });
  setInterval(() => {
    $$('.academy-orbit-grid').forEach((grid, gridIndex) => {
      grid.dataset.phase = String((Number(grid.dataset.phase || 0) + 1) % 4);
      grid.style.setProperty('--orbit-phase', grid.dataset.phase);
      $$('.academy-orbit-card', grid).forEach((card, cardIndex) => {
        card.style.setProperty('--orbit-delay', `${((cardIndex + gridIndex) % 4) * 80}ms`);
      });
    });
  }, 4000);
}

$$('main > section').forEach((section, sectionIndex) => {
  if (section.querySelector('.geometry-field')) return;
  const field = document.createElement('div');
  field.className = 'geometry-field';
  field.setAttribute('aria-hidden', 'true');
  const shapes = ['hexagon','pentagon','cube','cuboid'];
  shapes.forEach((shape, index) => {
    const item = document.createElement('span');
    item.className = `geometry-shape geometry-${shape} geo-${(sectionIndex + index) % 4}`;
    item.innerHTML = geometryMarkup(shape);
    field.append(item);
  });
  section.append(field);
});

$$('.card').forEach((card, index) => {
  if (card.closest('.rail') || card.querySelector('.card-geometry')) return;
  const shape = ['hexagon','pentagon','cube','cuboid'][index % 4];
  const marker = document.createElement('span');
  marker.className = `card-geometry geometry-${shape}`;
  marker.setAttribute('aria-hidden','true');
  marker.innerHTML = geometryMarkup(shape);
  card.append(marker);
});

$$('.sec .head, .sec .body, .pre, .hero .txt, .marquee').forEach(e => e.classList.add('rv'));
const io = new IntersectionObserver(l => l.forEach(x => { if (x.isIntersecting) { x.target.classList.add('vis'); io.unobserve(x.target); } }), {threshold: .12});
$$('.rv').forEach(e => io.observe(e));

if (fine && !calm) $$('.card').forEach(c => {
  if (c.closest('.rail')) return;
  c.onpointermove = e => {
    const b = c.getBoundingClientRect(), x = (e.clientX - b.left) / b.width - .5, y = (e.clientY - b.top) / b.height - .5;
    c.style.setProperty('--mx', (x + .5) * 100 + '%'); c.style.setProperty('--my', (y + .5) * 100 + '%');
    c.style.transform = `perspective(900px) rotateY(${x * 14}deg) rotateX(${-y * 14}deg) translateY(-6px)`;
  };
  c.onpointerleave = () => c.style.transform = '';
});

$$('.rail').forEach(rail => {
  const cards = [...rail.children];
  let turn = 0;
  const step = 360 / Math.max(1, cards.length);
  cards.forEach((card, i) => card.style.setProperty('--angle', `${i * step}deg`));
  const rotate = direction => {
    turn -= direction * step;
    rail.style.setProperty('--turn', `${turn}deg`);
  };
  $$('[data-d]', rail.parentElement).forEach(button => button.onclick = () => rotate(Number(button.dataset.d)));
  setInterval(() => {
    if (!document.hidden && !rail.matches(':hover')) rotate(1);
  }, 4200);
  rail.addEventListener('keydown', event => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      rotate(event.key === 'ArrowRight' ? 1 : -1);
    }
  });
});

/* ---------- procedural 3D AI experience for the homepage ---------- */
(() => {
  const canvas = $('#ai3d');
  if (!canvas || !window.THREE) return;
  let renderer;
  try { renderer = new THREE.WebGLRenderer({canvas, alpha:true, antialias:true}); }
  catch (error) { return; }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 16 / 9, .1, 100);
  camera.position.set(0, 1.2, 9);
  const core = new THREE.Group();
  scene.add(core);
  const workstation = new THREE.Group();
  core.add(workstation);
  const coder = new THREE.Group();
  const head = new THREE.Mesh(new THREE.SphereGeometry(.34,20,20),new THREE.MeshPhysicalMaterial({color:0x79d8ff,emissive:0x174d86,emissiveIntensity:.35,roughness:.3}));
  head.position.set(-3.15,.85,-.05); coder.add(head);
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(.38,.48,1.25,16),new THREE.MeshPhysicalMaterial({color:0x1558ba,emissive:0x092d70,emissiveIntensity:.3,metalness:.25,roughness:.3}));
  torso.position.set(-3.15,-.15,-.05); coder.add(torso);
  [-1,1].forEach(side=>{
    const arm=new THREE.Mesh(new THREE.CylinderGeometry(.12,.12,.95,10),new THREE.MeshPhysicalMaterial({color:0x79d8ff,roughness:.3}));
    arm.position.set(-3.15+side*.52,.05,.15);arm.rotation.z=side*.82;coder.add(arm);
  });
  core.add(coder);
  const screen = new THREE.Mesh(
    new THREE.BoxGeometry(5.2,3.2,.16),
    new THREE.MeshPhysicalMaterial({color:0x08182f,emissive:0x061a40,emissiveIntensity:.8,metalness:.25,roughness:.2,clearcoat:.8})
  );
  workstation.add(screen);
  const codeBars = [];
  for(let row=0;row<13;row++){
    for(let col=0;col<6;col++){
      if((row+col)%3===0) continue;
      const width=.18+((row*5+col*3)%7)*.13;
      const bar=new THREE.Mesh(new THREE.BoxGeometry(width,.055,.035),new THREE.MeshBasicMaterial({color:(row+col)%4===0?0x65edff:0x277cff}));
      bar.position.set(-1.95+(col*.22)+(row%2)*.16,1.18-row*.19, .105);
      workstation.add(bar);codeBars.push(bar);
    }
  }
  const stand=new THREE.Mesh(new THREE.BoxGeometry(.38,1.15,.38),new THREE.MeshPhysicalMaterial({color:0x1b68dd,metalness:.7,roughness:.22}));
  stand.position.set(0,-2.1,0);workstation.add(stand);
  const base=new THREE.Mesh(new THREE.BoxGeometry(2.2,.18,.85),new THREE.MeshPhysicalMaterial({color:0x225ed0,metalness:.75,roughness:.18}));
  base.position.set(0,-2.72,.1);workstation.add(base);
  const rings=[0,1,2].map(i=>{
    const ring=new THREE.Mesh(new THREE.TorusGeometry(3.35+i*.42,.018,8,180),new THREE.MeshBasicMaterial({color:i===1?0x57ddff:0x1877ff,transparent:true,opacity:.62}));
    ring.rotation.set(Math.PI/2+i*.22,i*.32,i*.18);core.add(ring);return ring;
  });
  const nodeGeometry=new THREE.SphereGeometry(.065,10,10),nodes=[];
  for(let i=0;i<42;i++){
    const node=new THREE.Mesh(nodeGeometry,new THREE.MeshBasicMaterial({color:i%4===0?0xffffff:0x55dcff}));
    const a=i*2.399,r=2.75+(i%6)*.22;
    node.position.set(Math.cos(a)*r,Math.sin(a*1.31)*2.15,Math.sin(a)*2.2);
    core.add(node);nodes.push(node);
  }
  const holo=new THREE.Mesh(new THREE.CylinderGeometry(1.65,2.15,2.7,6,1,true),new THREE.MeshBasicMaterial({color:0x20bfff,wireframe:true,transparent:true,opacity:.13}));
  holo.position.set(0,-.1,-2.15);core.add(holo);
  scene.add(new THREE.AmbientLight(0xffffff,.6));
  const key = new THREE.PointLight(0x55dfff,2.5,30); key.position.set(5,5,7); scene.add(key);
  const fill = new THREE.PointLight(0x175cff,2,20); fill.position.set(-5,-2,4); scene.add(fill);

  function resize() {
    const rect=canvas.getBoundingClientRect();
    renderer.setSize(rect.width,rect.height,false);
    camera.aspect=rect.width/rect.height;
    camera.updateProjectionMatrix();
  }
  addEventListener('resize',resize); resize();
  let playing=true;
  function frame(time) {
    time*=.001;
    time%=30;
    workstation.rotation.y=Math.sin(time*.22)*.16;
    workstation.position.y=Math.sin(time*.55)*.08;
    coder.position.y=Math.sin(time*1.2)*.035;
    coder.rotation.y=Math.sin(time*.18)*.12;
    codeBars.forEach((bar,i)=>{bar.scale.x=.55+Math.abs(Math.sin(time*2+i*.21))*1.15;bar.material.opacity=.45+Math.abs(Math.sin(time*1.7+i))*.55;bar.material.transparent=true});
    rings.forEach((ring,i)=>{ring.rotation.z=time*(i%2?.12:-.09)+i; ring.rotation.x+=.0008*(i+1)});
    nodes.forEach((node,i)=>{node.scale.setScalar(1+Math.sin(time*2+i)*.32)});
    holo.rotation.y=time*.18;
    core.rotation.y=Math.sin(time*.24)*.22;
    core.position.y=Math.sin(time*.7)*.12;
    renderer.render(scene,camera);
    if(playing&&!document.hidden) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){playing=true;requestAnimationFrame(frame)}});

  let audioContext, ambience, speechTimer;
  function stopAudio() {
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    if (ambience) { try { ambience.stop(); } catch(e) {} ambience=null; }
  }
  function playAudio() {
    stopAudio();
    const text='Welcome to Samudhra Tech Solutions. Watch our digital engineering team design intelligent software, AI powered applications and secure, future-ready platforms for growing businesses.';
    if ('speechSynthesis' in window) {
      const utterance=new SpeechSynthesisUtterance(text);
      const voices=speechSynthesis.getVoices();
      const preferred=voices.find(v=>/en-IN/i.test(v.lang)&&/Microsoft|Google/i.test(v.name))||voices.find(v=>/^en/i.test(v.lang));
      if(preferred) utterance.voice=preferred;
      utterance.lang='en-IN'; utterance.rate=.92; utterance.pitch=.95; utterance.volume=1;
      speechSynthesis.speak(utterance);
    }
    try {
      audioContext=audioContext||new (window.AudioContext||window.webkitAudioContext)();
      const osc=audioContext.createOscillator(), gain=audioContext.createGain();
      osc.type='sine'; osc.frequency.value=96; gain.gain.value=.018;
      osc.connect(gain).connect(audioContext.destination); osc.start();
      ambience=osc;
      gain.gain.exponentialRampToValueAtTime(.003,audioContext.currentTime+8);
      osc.stop(audioContext.currentTime+8);
    } catch(e) {}
  }
  const play=$('#ai3dPlay'), stop=$('#ai3dStop');
  play?.addEventListener('click',()=>{play.classList.add('active'); playAudio();});
  stop?.addEventListener('click',()=>{play.classList.remove('active'); stopAudio();});
})();

const menu = $('#menu'), nav = $('#nav');
function setMenu(o) { nav.classList.toggle('open', o); menu.setAttribute('aria-expanded', o); menu.textContent = o ? '✕ Close' : '☰ Menu'; document.body.style.overflow = o ? 'hidden' : ''; }
menu.onclick = () => setMenu(!nav.classList.contains('open'));
$$('a', nav).forEach(a => a.addEventListener('click', () => setMenu(false)));
addEventListener('keydown', e => { if (e.key === 'Escape') setMenu(false); });
$('#abx')?.addEventListener('click', () => document.body.classList.add('noab'));

/* Theme preference is shared across all pages on this site. */
const themeButton = document.createElement('button');
themeButton.type = 'button';
themeButton.className = 'theme-toggle';
themeButton.setAttribute('aria-label', 'Switch to dark theme');
themeButton.setAttribute('aria-pressed', 'false');
themeButton.textContent = '☾ Dark';
$('#menu')?.before(themeButton);
function setTheme(theme) {
  const dark = theme === 'dark';
  document.body.dataset.theme = dark ? 'dark' : 'light';
  themeButton.textContent = dark ? '☀ Light' : '☾ Dark';
  themeButton.setAttribute('aria-label', `Switch to ${dark ? 'light' : 'dark'} theme`);
  themeButton.setAttribute('aria-pressed', String(dark));
  localStorage.setItem('sts-theme', theme);
}
setTheme(localStorage.getItem('sts-theme') === 'dark' ? 'dark' : 'light');
themeButton.addEventListener('click', () => setTheme(document.body.dataset.theme === 'dark' ? 'light' : 'dark'));

$$('.wa').forEach(link => {
  const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  icon.setAttribute('viewBox', '0 0 24 24');
  icon.setAttribute('aria-hidden', 'true');
  icon.innerHTML = '<path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M20.2 11.6a8.2 8.2 0 0 1-12.1 7.2L3.8 20l1.2-4A8.2 8.2 0 1 1 20.2 11.6Z"/><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M8.4 7.8c.3-.4.7-.4.9-.4h.5c.2 0 .4.1.5.4l.8 1.9c.1.2 0 .4-.1.6l-.6.7c-.2.2-.2.4 0 .6.4.7 1.1 1.4 1.8 1.8.2.1.4.1.6-.1l.7-.8c.2-.2.4-.2.6-.1l1.8.9c.2.1.4.3.4.5 0 .3-.2 1.1-.7 1.5-.5.5-1.2.7-1.9.6-1-.2-2.2-.7-3.5-1.8-1.1-1-2-2.2-2.2-3.2-.2-.7 0-1.6.4-2.1Z"/>';
  link.prepend(icon);
});
const form = $('#form');
const ap = new URLSearchParams(location.search).get('apply');
if (form && ap && form.m) form.m.value = 'Application for: ' + ap;
if (form) form.onsubmit = e => {
  e.preventDefault();
  const text = [...form.elements].filter(x => x.name && x.value).map(x => `${x.getAttribute('aria-label') || x.name}: ${x.value}`).join('\n');
  window.open('https://wa.me/917339470191?text=' + encodeURIComponent(text), '_blank');
};

// STS AI Assistant (scripted lead-capture flow)
(function () {
  const WA = '917339470191';
  const LEAD_EMAIL = 'samudhratechsolutions@gmail.com';
  function sendLead(d) {
    try {
      fetch('https://formsubmit.co/ajax/' + LEAD_EMAIL, {method: 'POST', headers: {'Content-Type': 'application/json', Accept: 'application/json'},
        body: JSON.stringify({_subject: 'New lead from STS website AI chat', _template: 'table', enquiry: d.need, name: d.name, phone: d.phone, email: d.email, enquiry_type: d.type, business_or_project: d.biz, service: d.service, budget: d.budget, preferred_time: d.time, page: location.href})}).catch(() => {});
    } catch (e) {}
  }
  const root = document.createElement('div');
  root.innerHTML = `<button id="chatBtn" aria-label="Open STS AI Assistant"><svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="27" fill="none" stroke="currentColor" stroke-width="3"/><rect x="18" y="20" width="28" height="24" rx="8" fill="none" stroke="currentColor" stroke-width="3"/><circle cx="26" cy="31" r="3" fill="currentColor"/><circle cx="38" cy="31" r="3" fill="currentColor"/><path d="M25 39c4 3 10 3 14 0M32 12v8M21 12l4 8M43 12l-4 8" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg></button>
  <div id="chat" role="dialog" hidden aria-label="STS AI Assistant"><div class="ch"><div class="av">🤖</div><div><b>STS AI Assistant</b><small>● Online</small></div>
  <span><button id="chMin" aria-label="Minimise">—</button><button id="chX" aria-label="Close and reset">✕</button></span></div>
  <div id="chBody" aria-live="polite"></div><div id="chOpts"></div>
  <form id="chForm"><input id="chIn" placeholder="Type your message…" autocomplete="off" aria-label="Your message"><button aria-label="Send">➤</button></form></div>`;
  document.body.append(root);
  if (matchMedia('(max-width:760px)').matches) {
    const quick = document.createElement('nav');
    quick.className = 'mobileQuickNav';
    quick.setAttribute('aria-label','Quick mobile navigation');
    quick.innerHTML = '<a href="index.html" aria-label="Home"><span>⌂</span><small>Home</small></a><a href="about.html" aria-label="About"><span>i</span><small>About</small></a><a href="services.html" aria-label="Services"><span>⚙</span><small>Services</small></a><a href="projects.html" aria-label="Projects"><span>⬡</span><small>Projects</small></a><a href="contact.html" aria-label="Contact"><span>✉</span><small>Contact</small></a>';
    document.body.append(quick);
  }
  const footer = document.querySelector('footer');
  if (footer && !footer.querySelector('.social-links')) {
    const social = document.createElement('div');
    social.className = 'social-links';
    social.setAttribute('aria-label','Social media');
    social.innerHTML = '<a href="https://www.facebook.com/p/Samudhra-Techsolutions-61582597584061/" target="_blank" rel="noopener" aria-label="Facebook"><span aria-hidden="true">f</span></a><a href="https://www.instagram.com/samudhra_tuty/" target="_blank" rel="noopener" aria-label="Instagram"><span aria-hidden="true">◎</span></a><a href="https://www.linkedin.com/company/samudhra-tech-solutions?originalSubdomain=in" target="_blank" rel="noopener" aria-label="LinkedIn"><span aria-hidden="true">in</span></a>';
    footer.insertBefore(social, footer.children[1] || null);
  }
  const $ = id => document.getElementById(id);
  const body = $('chBody'), opts = $('chOpts'), input = $('chIn'), win = $('chat');
  let step, d, busy;
  const stamp = () => new Date().toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'});
  function add(text, who) {
    const m = document.createElement('div');
    m.className = 'm ' + who;
    m.append(text);
    const t = document.createElement('small'); t.textContent = stamp(); m.append(t);
    body.append(m); body.scrollTop = body.scrollHeight;
  }
  function choices(list) {
    opts.replaceChildren();
    list.forEach(label => {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = label; b.onclick = () => handle(label);
      opts.append(b);
    });
  }
  function say(text, then) {
    busy = true; opts.replaceChildren();
    setTimeout(() => { add(text, 'bot'); busy = false; if (then) then(); }, 500);
  }
  function start() {
    body.replaceChildren(); opts.replaceChildren(); d = {}; step = 'need';
    say('👋 Welcome to Samudhra Tech Solutions! I\'m your AI assistant. How can I help you today?');
  }
  function handle(text) {
    text = text.trim();
    if (!text || busy) return;
    add(text, 'me'); input.value = '';
    if (step === 'need') {
      d.need = text; step = 'phone';
      say('To provide you with the best assistance, could you please share your valid Mobile Number?');
    } else if (step === 'phone') {
      const num = text.replace(/[\s-]/g, '').replace(/^(\+?91)/, '');
      if (!/^[6-9]\d{9}$/.test(num)) return say('Please enter a valid 10-digit mobile number.');
      d.phone = num; step = 'email';
      say('May I know your valid Email Address, so that I can send you detailed information?');
    } else if (step === 'email') {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)) return say('That email doesn\'t look right. Please enter a valid Email Address.');
      d.email = text;
      d.name = text.split('@')[0].replace(/[^a-zA-Z]/g, '') || 'there';
      step = 'category';
      say(`Great to meet you, ${d.name}! 🚀 Which describes what you need?`, () => choices(['Business', 'Project']));
    } else if (step === 'category') {
      if (!['Business', 'Project'].includes(text)) return say('Please choose either Business or Project.', () => choices(['Business', 'Project']));
      d.type = text;
      step = 'biz';
      say(text === 'Business'
        ? 'Please tell us about your business.'
        : 'Please describe your project.');
    } else if (step === 'biz') {
      d.biz = text; step = 'service';
      say('Awesome! Which service are you most interested in?', () => choices(['Website Development', 'Mobile App', 'Billing Software', 'CRM Software', 'Digital Marketing', 'Internship / Training']));
    } else if (step === 'service') {
      d.service = text; step = 'budget';
      say('What\'s your approximate budget for this project?', () => choices(['Under ₹10,000', '₹10,000 – ₹50,000', '₹50,000+', 'None']));
    } else if (step === 'budget') {
      d.budget = text; step = 'time';
      say('Perfect! When would you prefer your free strategy call?', () => choices(['Morning (9–12)', 'Afternoon (12–4)', 'Evening (4–7)']));
    } else if (step === 'time') {
      d.time = text; step = 'done'; sendLead(d);
      const summary = `Here's your booking summary:\n\n👤 Name: ${d.name}\n📱 Phone: ${d.phone}\n📧 Email: ${d.email}\n💼 Business: ${d.biz}\n🛠 Service: ${d.service}\n💰 Budget: ${d.budget}\n🕒 Preferred Time: ${d.time}\n\nTap "Book on WhatsApp" below to confirm your free strategy call! 👇`;
      say('Awesome! Your booking summary is ready below.', () => {
        busy = true;
        setTimeout(() => {
          add(summary, 'bot'); busy = false;
          const a = document.createElement('a');
          a.className = 'go'; a.target = '_blank'; a.rel = 'noopener'; a.textContent = 'Book on WhatsApp';
          a.href = `https://wa.me/${WA}?text=` + encodeURIComponent(`New enquiry from the STS website AI chat\nEnquiry: ${d.need}\n\n` + summary.replace(/^Here's your booking summary:\n\n|\n\nTap.*$/gs, ''));
          const r = document.createElement('button');
          r.type = 'button'; r.textContent = '↻ Start over'; r.onclick = start;
          opts.replaceChildren(a, r);
        }, 500);
      });
    }
  }
  $('chatBtn').onclick = () => { win.hidden = !win.hidden; if (!win.hidden) { if (!body.children.length) start(); input.focus(); } };
  $('chMin').onclick = () => win.hidden = true;
  $('chX').onclick = () => { win.hidden = true; body.replaceChildren(); opts.replaceChildren(); };
  $('chForm').onsubmit = e => { e.preventDefault(); handle(input.value); };
})();


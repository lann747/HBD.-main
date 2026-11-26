/* ==========================================================
   wow.js  -  "Tiup Lilin" (tiup ke mikrofon untuk memadamkan lilin)
   Pasang SETELAH script.js:  <script defer src="wow.js"></script>
   Memakai global dari script.js: $, gsap, enter, current, loveBurst,
   sparksFrom, chime, RM, MOB. Mikrofon butuh HTTPS (atau localhost).
   ========================================================== */
(() => {
  // ---------- Konfigurasi ----------
  const CANDLES    = [110, 150, 190]; // posisi x tiap lilin (viewBox 300 lebar)
  const BLOW_RMS   = 0.12;            // ambang kerasnya tiupan (turunkan jika kurang peka)
  const BLOW_GAIN  = 0.035;           // kenaikan progres per frame saat meniup
  const BLOW_DECAY = 0.012;           // nyala pulih pelan jika berhenti meniup
  const TAP_GAIN   = 0.22;            // kenaikan per ketukan (mode cadangan)
  const TEXT = {
    ask:  'Pejamkan mata, buat satu harapan…',
    mic:  'Lalu tiup ke arah mikrofon HP-mu 🎂',
    tap:  'Mikrofon tidak aktif, ketuk kuenya berkali-kali untuk meniup ✦',
    done: 'Semoga semua harapanmu terkabul ♡'
  };

  // ---------- Gaya ----------
  document.head.insertAdjacentHTML('beforeend', `<style>
    .wish{position:fixed;inset:0;z-index:70;display:none;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:20px;text-align:center;background:rgba(60,6,38,.92);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px)}
    .wish.open{display:flex}
    .wish svg{width:min(72vw,320px);height:auto;overflow:visible;cursor:pointer;filter:drop-shadow(0 0 30px rgba(255,122,174,.35))}
    .wish h3{margin:0;font:500 clamp(1.1rem,4.6vw,1.6rem) Cinzel,serif;letter-spacing:.08em;color:var(--gold)}
    .wish p{margin:0;font-size:.85rem;letter-spacing:.05em;opacity:.8;max-width:34ch;min-height:2.6em}
    .wish .meter{width:min(60vw,220px);height:4px;border-radius:4px;background:rgba(255,255,255,.18);overflow:hidden}
    .wish .meter i{display:block;height:100%;width:0;background:linear-gradient(90deg,#FFB3D1,#fff0f6)}
    .wish .vault{margin-top:10px}
    .flame{transform-box:fill-box;transform-origin:50% 100%;animation:flk .18s ease-in-out infinite alternate}
    @keyframes flk{to{transform:scale(.92,1.1) rotate(3deg)}}
    #wishBtn{opacity:0}
  </style>`);

  // ---------- DOM ----------
  const candles = CANDLES.map(x => `
    <rect x="${x - 4}" y="92" width="8" height="42" rx="2" fill="#fff0f6"/>
    <g class="fw" data-x="${x}"><ellipse class="flame" cx="${x}" cy="80" rx="6" ry="12" fill="#ffd27a"/>
    <ellipse class="flame" cx="${x}" cy="84" rx="3" ry="6" fill="#fff6e6"/></g>`).join('');

  document.body.insertAdjacentHTML('beforeend', `
    <div id="wish" class="wish" role="dialog" aria-modal="true" aria-hidden="true">
      <h3>Make a Wish</h3>
      <svg id="cake" viewBox="0 0 300 250" aria-label="Kue ulang tahun">
        <defs><linearGradient id="ck" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFB3D1"/><stop offset="1" stop-color="#E0338A"/></linearGradient></defs>
        <ellipse cx="150" cy="226" rx="128" ry="14" fill="rgba(255,255,255,.25)"/>
        <rect x="40" y="170" width="220" height="52" rx="14" fill="url(#ck)"/>
        <rect x="62" y="134" width="176" height="44" rx="12" fill="#FF7AAE"/>
        <path d="M62 150c14 14 26-6 44 6s30-8 48 4 30-8 46 4 24-4 38-4v-20H62z" fill="#fff0f6"/>
        ${candles}
        <g class="smoke"></g>
      </svg>
      <div class="meter"><i id="wishBar"></i></div>
      <p id="wishTxt"></p>
      <button id="wishDone" class="vault" style="display:none"><span>Lanjut ♡</span></button>
    </div>`);

  // Tombol pemicu di Tahap 7
  const trigger = document.createElement('button');
  trigger.id = 'wishBtn';
  trigger.className = 'vault';
  trigger.innerHTML = '<span>✦ Make a wish ✦</span>';
  $('#sub7').after(trigger);

  // ---------- State ----------
  const root = $('#wish'), bar = $('#wishBar'), txt = $('#wishTxt'), done = $('#wishDone');
  const flames = [...root.querySelectorAll('.fw')];
  let progress = 0, out = false, micOn = false, raf = 0, stream = null, ctx = null;

  const setText = s => { txt.textContent = s; };

  function paintFlames() {
    flames.forEach(g => gsap.set(g, {
      scaleY: 1 - progress * 0.85, scaleX: 1 - progress * 0.5,
      opacity: 1 - progress * 0.6, svgOrigin: `${g.dataset.x} 92`
    }));
    bar.style.width = progress * 100 + '%';
  }

  function push(delta) {
    if (out) return;
    progress = Math.max(0, Math.min(1, progress + delta));
    paintFlames();
    if (progress >= 1) extinguish();
  }

  // ---------- Mikrofon ----------
  async function listen() {
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false } });
    } catch (e) { setText(TEXT.tap); return; }
    micOn = true; setText(TEXT.mic);
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    const an = ctx.createAnalyser(); an.fftSize = 512;
    ctx.createMediaStreamSource(stream).connect(an);
    const buf = new Uint8Array(an.fftSize);
    (function loop() {
      if (!micOn) return;
      an.getByteTimeDomainData(buf);
      let s = 0; for (const v of buf) { const d = (v - 128) / 128; s += d * d; }
      push(Math.sqrt(s / buf.length) > BLOW_RMS ? BLOW_GAIN : -BLOW_DECAY);
      raf = requestAnimationFrame(loop);
    })();
  }

  function stopMic() {
    micOn = false; cancelAnimationFrame(raf);
    if (stream) stream.getTracks().forEach(t => t.stop());
    if (ctx) ctx.close().catch(() => {});
    stream = ctx = null;
  }

  // ---------- Momen padam ----------
  function extinguish() {
    out = true; stopMic();
    const smoke = root.querySelector('.smoke');
    flames.forEach((g, i) => {
      gsap.to(g, { opacity: 0, duration: .2 });
      for (let k = 0; k < 4; k++) {
        const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        c.setAttribute('cx', g.dataset.x); c.setAttribute('cy', 88); c.setAttribute('r', 3 + Math.random() * 3);
        c.setAttribute('fill', 'rgba(255,255,255,.55)'); smoke.append(c);
        gsap.to(c, { y: -50 - Math.random() * 40, x: (Math.random() - .5) * 30, opacity: 0, scale: 2.2,
          duration: 1.6 + Math.random(), delay: i * .08 + k * .12, ease: 'power1.out', onComplete: () => c.remove() });
      }
    });
    if (typeof chime === 'function') chime();
    const r = $('#cake').getBoundingClientRect();
    if (!RM) {
      loveBurst(r.left + r.width / 2, r.top + r.height * .4, MOB ? 24 : 40);
      setTimeout(() => loveBurst(r.left + r.width * .2, r.top + r.height * .3, 14), 350);
      setTimeout(() => loveBurst(r.left + r.width * .8, r.top + r.height * .3, 14), 600);
    }
    setText(TEXT.done);
    done.style.display = 'inline-flex';
    gsap.from(done, { opacity: 0, y: 16, duration: 1, delay: 1 });
  }

  // ---------- Buka / tutup ----------
  function open() {
    out = false; progress = 0; paintFlames();
    gsap.set(flames, { opacity: 1 });
    done.style.display = 'none';
    root.classList.add('open'); root.setAttribute('aria-hidden', 'false');
    gsap.fromTo(root, { opacity: 0 }, { opacity: 1, duration: .6 });
    gsap.from('#cake', { scale: .7, opacity: 0, duration: 1.1, ease: 'back.out(1.4)' });
    setText(TEXT.ask);
    setTimeout(() => { if (!out && root.classList.contains('open')) listen(); }, 1800);
  }

  function close() {
    stopMic();
    gsap.to(root, { opacity: 0, duration: .4, onComplete: () => {
      root.classList.remove('open'); root.setAttribute('aria-hidden', 'true');
    }});
  }

  trigger.addEventListener('click', open);
  done.addEventListener('click', close);
  $('#cake').addEventListener('click', () => { if (!micOn) push(TAP_GAIN); }); // mode cadangan
  addEventListener('keydown', e => { if (e.key === 'Escape' && root.classList.contains('open')) close(); });

  // Munculkan tombol saat Tahap 7 dimulai
  const prev = enter[7];
  enter[7] = () => {
    prev && prev();
    gsap.fromTo(trigger, { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 1, delay: 2.4, ease: 'power3.out' });
  };
})();
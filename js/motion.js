/* ============================================================
   motion.js — lapisan motion global (dipakai bersama css/motion.css)
   - Scroll reveal otomatis untuk judul section & card
     (melewati elemen yang sudah punya animasi reveal sendiri)
   - Progress bar baca di atas layar
   - Transisi fade saat pindah halaman internal
   Tanpa library. Mati otomatis jika prefers-reduced-motion aktif.
   ============================================================ */
(function () {
  'use strict';

  var reduceMotion = window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduceMotion) return;

  var root = document.documentElement;

  /* ---------- 1. Scroll reveal otomatis ---------- */
  (function () {
    if (!('IntersectionObserver' in window) || !Element.prototype.animate) return;

    // Elemen yang sudah dianimasikan oleh script lain di situs ini
    var SKIP_SELF = '.reveal, .fn-col, [class*="reveal"], [class*="Reveal"]';
    // Area yang tidak boleh disentuh
    var SKIP_AREA = 'nav, header, footer, .navbar, .mobile-menu, .mobile-overlay, ' +
      '[class*="modal"], [class*="lightbox"], [class*="overlay"], dialog';

    var CARD_RE = /(^|-)card$/;   // cat-card, ls-card, wid-card … (bukan cs-card-title)

    function isCard(el) {
      for (var i = 0; i < el.classList.length; i++) {
        if (CARD_RE.test(el.classList[i])) return true;
      }
      return false;
    }

    // Elemen yang (atau induknya) sedang disembunyikan oleh animasi lain
    // di halaman ini (mis. .vis / .visible dari script inline) dilewati
    function hiddenByOtherScript(el) {
      for (var n = el; n && n !== document.body; n = n.parentElement) {
        if (parseFloat(getComputedStyle(n).opacity) < 0.99) return true;
      }
      return false;
    }

    var candidates = [];
    document.querySelectorAll('section h2, main h2, [class*="card"]').forEach(function (el) {
      if (el.tagName !== 'H2' && !isCard(el)) return;
      if (el.closest(SKIP_SELF) || el.closest(SKIP_AREA)) return;
      if (el.classList.contains('vis') || el.classList.contains('visible')) return;
      candidates.push(el);
    });

    // Jangan animasikan elemen yang berada di dalam elemen lain yang juga dianimasikan
    var set = new Set(candidates);
    var targets = candidates.filter(function (el) {
      var p = el.parentElement;
      while (p) {
        if (set.has(p)) return false;
        p = p.parentElement;
      }
      return true;
    });

    var vh = window.innerHeight;
    var vw = window.innerWidth;
    var hidden = targets.filter(function (el) {
      var r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) return false;  // sedang disembunyikan (filter dll)
      if (r.right <= 0 || r.left >= vw) return false;     // di luar layar horizontal (carousel)
      if (r.top <= vh * 0.92) return false;                // hanya yang di bawah layar
      return !hiddenByOtherScript(el);
    });
    if (!hidden.length) return;

    hidden.forEach(function (el) { el.classList.add('mo-hide'); });

    // Stagger kecil untuk card yang bersebelahan dan muncul bersamaan
    var batchParent = null, batchIndex = 0, batchTime = 0;

    function play(el) {
      var now = performance.now();
      if (el.parentElement === batchParent && now - batchTime < 120) {
        batchIndex = Math.min(batchIndex + 1, 5);
      } else {
        batchParent = el.parentElement;
        batchIndex = 0;
      }
      batchTime = now;

      var opts = {
        duration: 700,
        delay: batchIndex * 90,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        fill: 'backwards'
      };
      var frames = [
        { opacity: 0, transform: 'translateY(28px)' },
        { opacity: 1, transform: 'translateY(0)' }
      ];
      try {
        // composite 'add' supaya transform bawaan elemen (hover, rotate) tetap utuh
        el.animate(frames, Object.assign({ composite: 'add' }, opts));
      } catch (e) {
        el.animate(frames, opts);
      }
      el.classList.remove('mo-hide');
    }

    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        io.unobserve(entry.target);
        play(entry.target);
      });
    }, { threshold: 0.12 });

    hidden.forEach(function (el) { io.observe(el); });

    // Pengaman: saat dicetak, tampilkan semuanya
    window.addEventListener('beforeprint', function () {
      document.querySelectorAll('.mo-hide').forEach(function (el) {
        el.classList.remove('mo-hide');
      });
    });
  })();

  /* ---------- 2. Progress bar baca ---------- */
  (function () {
    var bar = document.createElement('div');
    bar.className = 'mo-progress';
    bar.setAttribute('aria-hidden', 'true');
    document.body.appendChild(bar);

    var ticking = false;
    function update() {
      ticking = false;
      var max = root.scrollHeight - window.innerHeight;
      var p = max > 0 ? Math.min(window.scrollY / max, 1) : 0;
      bar.style.transform = 'scaleX(' + p + ')';
      bar.style.opacity = max > 40 ? '1' : '0';
    }
    function onScroll() {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(update);
      }
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    window.addEventListener('load', onScroll);
    update();
  })();

  /* ---------- 3. Transisi fade antar halaman ---------- */
  (function () {
    function isInternalPage(a, e) {
      if (e.defaultPrevented || e.button !== 0) return false;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return false;
      if (a.target && a.target !== '_self') return false;
      if (a.hasAttribute('download')) return false;
      var raw = a.getAttribute('href');
      if (!raw || raw.charAt(0) === '#' || /^(mailto|tel|javascript):/i.test(raw)) return false;

      var url = new URL(a.href, location.href);
      if (url.origin !== location.origin) return false;
      // Hanya halaman HTML (bukan PDF, gambar, dsb.)
      if (!/(\.html?|\/)$/i.test(url.pathname)) return false;
      // Link ke anchor di halaman yang sama tidak perlu fade
      if (url.pathname === location.pathname && url.search === location.search) return false;
      return true;
    }

    document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a[href]');
      if (!a || !isInternalPage(a, e)) return;
      e.preventDefault();
      var dest = a.href;
      root.classList.add('mo-leaving');
      setTimeout(function () { location.href = dest; }, 200);
      // Pengaman jika navigasi dibatalkan
      setTimeout(function () { root.classList.remove('mo-leaving'); }, 2500);
    });

    // Tombol Back/Forward (bfcache): pastikan halaman tidak tetap transparan
    window.addEventListener('pageshow', function (e) {
      if (e.persisted) root.classList.remove('mo-leaving');
    });
  })();
})();

/* ============================================================
   Micro-interaction mouse (desktop saja): tombol magnetic,
   kartu tilt + spotlight, dan kursor lingkaran.
   ============================================================ */
(function () {
  'use strict';
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;

  var BTN = 'a[class*="btn"], button[class*="btn"], .btn, .btn-hello';
  var CARD = '.ls-card, .cs-card, .cat-card, .ctk-card, .wid-card, .writing-card, .video-card, ' +
             '.rv-card, .rv-tl-card, .rv-tool-card, .rv-achieve-card, .ab-ach-card, .cs-stat-card, ' +
             '.db-feat-card, .follow-card, .cl-brand-card, .yt-embed-card, .ls-stat, .mhero-stat';

  document.querySelectorAll(BTN).forEach(function (el) {
    el.classList.add('mx-btn');
    el.addEventListener('pointermove', function (e) {
      var r = el.getBoundingClientRect();
      el.style.setProperty('--mx', ((e.clientX - r.left - r.width / 2) * 0.18).toFixed(1) + 'px');
      el.style.setProperty('--my', ((e.clientY - r.top - r.height / 2) * 0.25).toFixed(1) + 'px');
    });
    el.addEventListener('pointerleave', function () {
      el.style.setProperty('--mx', '0px');
      el.style.setProperty('--my', '0px');
    });
  });

  document.querySelectorAll(CARD).forEach(function (el) {
    el.classList.add('mx-card');
    el.addEventListener('pointermove', function (e) {
      var r = el.getBoundingClientRect();
      var px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
      el.style.setProperty('--sx', (px * 100).toFixed(1) + '%');
      el.style.setProperty('--sy', (py * 100).toFixed(1) + '%');
      el.style.setProperty('--ry', ((px - 0.5) * 5).toFixed(2) + 'deg');
      el.style.setProperty('--rx', ((0.5 - py) * 5).toFixed(2) + 'deg');
    });
    el.addEventListener('pointerleave', function () {
      el.style.setProperty('--rx', '0deg');
      el.style.setProperty('--ry', '0deg');
    });
  });

  var c = document.createElement('div');
  c.className = 'mx-cursor';
  document.body.appendChild(c);
  var tx = -100, ty = -100, x = tx, y = ty;
  window.addEventListener('pointermove', function (e) { tx = e.clientX; ty = e.clientY; c.classList.add('on'); }, { passive: true });
  document.addEventListener('pointerleave', function () { c.classList.remove('on'); });
  window.addEventListener('pointerdown', function () { c.classList.add('down'); });
  window.addEventListener('pointerup', function () { c.classList.remove('down'); });
  document.addEventListener('pointerover', function (e) {
    c.classList.toggle('hover', !!e.target.closest('a, button, .mx-card, [role="button"], .gc-img-wrap'));
  });
  (function loop() {
    x += (tx - x) * 0.2; y += (ty - y) * 0.2;
    c.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0)';
    requestAnimationFrame(loop);
  })();
})();

/* ============================================================
   Efek gambar bergerak: galeri berjalan sendiri, foto hero hidup,
   tirai gambar, parallax kartu, teks hero memudar, garis judul.
   ============================================================ */
(function () {
  'use strict';

  /* Pengaturan: ubah true/false untuk menyalakan/mematikan tiap efek */
  var SETTINGS = {
    galeriJalan: true,     // 1. galeri Gallery Corner bergeser sendiri
    kecepatanGaleri: 40,   //    kecepatan galeri dalam piksel per detik
    fotoHero: true,        // 2. foto hero "bernapas" + bergeser mengikuti mouse
    tiraiGambar: true,     // 3. panel gradient membuka gambar saat terlihat
    parallaxKartu: true,   // 4. gambar kartu bergeser pelan saat scroll
    teksHeroPudar: true,   // 5. teks hero turun dan memudar saat scroll
    garisJudul: true       // 6. garis di bawah judul tergambar dari kiri
  };

  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (!('IntersectionObserver' in window)) return;

  function clamp(v, min, max) { return v < min ? min : v > max ? max : v; }

  /* ---------- 1. Galeri berjalan sendiri ---------- */
  if (SETTINGS.galeriJalan) {
    var galleries = [];

    document.querySelectorAll('.gc-carousel').forEach(function (el) {
      var g = { el: el, pos: el.scrollLeft, dir: 1, visible: false,
                hover: false, focus: false, pauseUntil: 0, auto: false };
      galleries.push(g);

      el.addEventListener('mouseenter', function () { g.hover = true; });
      el.addEventListener('mouseleave', function () { g.hover = false; });
      el.addEventListener('focusin', function () { g.focus = true; });
      el.addEventListener('focusout', function (e) {
        g.focus = !!(e.relatedTarget && el.contains(e.relatedTarget));
      });
      ['touchstart', 'touchmove', 'touchend', 'wheel'].forEach(function (type) {
        el.addEventListener(type, function () { g.pauseUntil = performance.now() + 2500; }, { passive: true });
      });
    });

    var running = false, last = 0;

    function setAuto(g, on) {
      if (g.auto === on) return;
      g.auto = on;
      // x mandatory membuat gerakan tersendat, jadi dimatikan selama berjalan sendiri
      g.el.style.scrollSnapType = on ? 'none' : '';
    }

    function tick(now) {
      var dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      var anyVisible = false;

      galleries.forEach(function (g) {
        if (!g.visible) { setAuto(g, false); return; }
        anyVisible = true;
        var el = g.el;
        var max = el.scrollWidth - el.clientWidth;
        var active = max > 0 && !g.hover && !g.focus &&
                     now >= g.pauseUntil && !el.classList.contains('dragging');
        if (!active) { setAuto(g, false); g.pos = el.scrollLeft; return; }

        setAuto(g, true);
        // Ikuti posisi asli jika digeser manual (drag, scrollbar)
        if (Math.abs(g.pos - el.scrollLeft) > 2) g.pos = el.scrollLeft;
        g.pos += g.dir * SETTINGS.kecepatanGaleri * dt;
        if (g.pos >= max) { g.pos = max; g.dir = -1; }
        else if (g.pos <= 0) { g.pos = 0; g.dir = 1; }
        el.scrollLeft = g.pos;
      });

      if (anyVisible) requestAnimationFrame(tick);
      else running = false;
    }

    function start() {
      if (running) return;
      running = true;
      last = performance.now();
      requestAnimationFrame(tick);
    }

    var galleryIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        galleries.forEach(function (g) {
          if (g.el === entry.target) g.visible = entry.isIntersecting;
        });
      });
      start();
    }, { threshold: 0.2 });
    galleries.forEach(function (g) { galleryIO.observe(g.el); });
  }

  /* ---------- 2. Foto hero hidup ---------- */
  var heroPhoto = document.querySelector('.mhero-photo-abs');
  if (SETTINGS.fotoHero && heroPhoto) {
    heroPhoto.classList.add('mo-breathe');
    var hero = heroPhoto.closest('.mhero');
    if (hero && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
      hero.addEventListener('pointermove', function (e) {
        var r = hero.getBoundingClientRect();
        var rel = clamp((e.clientX - r.left) / r.width - 0.5, -0.5, 0.5);
        heroPhoto.style.translate = (-rel * 28).toFixed(1) + 'px 0';  // maks 14px
      });
      hero.addEventListener('pointerleave', function () {
        heroPhoto.style.translate = '0px 0';
      });
    }
  }

  /* ---------- 3. Tirai gambar ---------- */
  if (SETTINGS.tiraiGambar) {
    var curtains = document.querySelectorAll('.cat-cover, .gc-img-wrap');
    if (curtains.length) {
      var curtainIO = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('mo-open');
          curtainIO.unobserve(entry.target);
        });
      }, { threshold: 0.25 });
      curtains.forEach(function (el) {
        el.classList.add('mo-curtain');
        curtainIO.observe(el);
      });
      window.addEventListener('beforeprint', function () {
        curtains.forEach(function (el) { el.classList.add('mo-open'); });
      });
    }
  }

  /* ---------- 6. Garis judul ---------- */
  if (SETTINGS.garisJudul) {
    var headings = document.querySelectorAll('.section-heading');
    if (headings.length) {
      var lineIO = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('mo-line-in');
          lineIO.unobserve(entry.target);
        });
      }, { threshold: 0.6 });
      headings.forEach(function (el) {
        el.classList.add('mo-line');
        lineIO.observe(el);
      });
    }
  }

  /* ---------- 4 & 5. Efek scroll (satu listener, dibatasi rAF) ---------- */
  var covers = SETTINGS.parallaxKartu ? document.querySelectorAll('.cat-cover') : [];
  var heroLeft = SETTINGS.teksHeroPudar ? document.querySelector('.mhero-left') : null;

  covers.forEach(function (el) {
    if (el.querySelector('img')) el.classList.add('mo-parallax');
  });
  if (heroLeft) heroLeft.classList.add('mo-hero-fade');

  if (covers.length || heroLeft) {
    var ticking = false, lastFade = -1;

    function onFrame() {
      ticking = false;
      var vh = window.innerHeight;

      // 4. Parallax: maksimal ±4.5% supaya tepi gambar (scale 1.1) tidak terlihat
      covers.forEach(function (el) {
        var img = el.querySelector('img');
        if (!img) return;
        var r = el.getBoundingClientRect();
        if (r.height === 0 || r.bottom < 0 || r.top > vh) return;
        var p = clamp((r.top + r.height / 2 - vh / 2) / (vh / 2 + r.height / 2), -1, 1);
        img.style.translate = '0 ' + (-p * 4.5).toFixed(2) + '%';
      });

      // 5. Teks hero: turun sampai 90px dan memudar ke 0.1 dalam satu layar
      if (heroLeft) {
        var f = clamp(window.scrollY / vh, 0, 1);
        if (f !== lastFade) {
          lastFade = f;
          heroLeft.style.translate = '0 ' + (f * 90).toFixed(1) + 'px';
          heroLeft.style.opacity = (1 - f * 0.9).toFixed(3);
        }
      }
    }

    function requestFrame() {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(onFrame);
      }
    }
    window.addEventListener('scroll', requestFrame, { passive: true });
    window.addEventListener('resize', requestFrame, { passive: true });
    onFrame();
  }
})();

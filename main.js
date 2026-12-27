/* MedScientia — погружение, опыт с артерией, направления, фильмы. Без библиотек. */
{
    const $ = (s, r = document) => r.querySelector(s);
    const $$ = (s, r = document) => [...r.querySelectorAll(s)];
    const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
    const mix = (a, b, t) => a + (b - a) * t;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const TAU = Math.PI * 2;
    /* тексты и путь к папке assets берутся из страницы: у каждого языка своя */
    const T = JSON.parse($('#texts').textContent);

    /* ───────── кадры ───────── */
    function sequence(dir, name, count) {
        const img = Array(count).fill(null);
        let started = false;
        return {
            count,
            load(done) {
                if (started) return Promise.resolve();
                started = true;
                return Promise.all(img.map((_, i) => new Promise(ok => {
                    const im = new Image();
                    im.onload = () => { img[i] = im; if (done) done(); ok(); };
                    im.onerror = ok;
                    im.src = `${dir}/${name}_${String(i + 1).padStart(2, '0')}.webp`;
                })));
            },
            /* ближайший уже загруженный кадр */
            at(i) {
                i = clamp(Math.round(i), 0, count - 1);
                for (let d = 0; d < count; d++) {
                    if (img[i - d]) return img[i - d];
                    if (img[i + d]) return img[i + d];
                }
                return null;
            }
        };
    }

    /* ───────── погружение ───────── */
    const small = Math.min(innerWidth, screen.width) < 700;
    const DIR = `${T.base}assets/dive/${small ? 's' : 'l'}`;
    /* focus — точка кадра, в которую идёт камера; size — размер объекта в метрах */
    const LEVELS = [
        { ground: '#FFFFFF', ink: '#1D56C1', tone: 'ink', label: T.labels[0], size: 1.7, seq: sequence(DIR, 'body', 8), mode: 'scroll', zoom: 4.2, focus: [.575, .63] },
        { ground: '#9E1B1F', ink: '#FFFFFF', tone: 'white', label: T.labels[1], size: .12, seq: sequence(DIR, 'heart', 72), mode: 'beat', zoom: 1.25, focus: [.62, .55] },
        { ground: '#C43C18', ink: '#FFFFFF', tone: 'white', label: T.labels[2], size: .0037, seq: sequence(DIR, 'vessel', 40), mode: 'loop', fps: 22, zoom: 1.9, focus: [.5, .5] },
        { ground: '#5A1440', ink: '#FFFFFF', tone: 'white', label: T.labels[3], size: 1e-4, seq: sequence(DIR, 'muscle', 35), mode: 'loop', fps: 13, zoom: 2.2, focus: [.5, .3] },
        { ground: '#1D56C1', ink: '#FFFFFF', tone: 'white', label: T.labels[4], size: 2e-9, seq: sequence(DIR, 'dna', 22), mode: 'scroll', zoom: 1.15, focus: [.5, .5] },
        { ground: '#FFFFFF', ink: '#1D56C1', tone: 'ink', logo: true }
    ];
    const LAST = LEVELS.length - 1;
    const dive = $('#dive'), stage = $('#stage'), canvas = $('#lens'), ctx = canvas.getContext('2d');
    const panels = $$('.panel'), stops = $$('.stop'), levelsNav = $('#levels'), zoomOut = $('#zoom'), header = $('#top');
    const logo = new Image(); logo.src = T.base + 'assets/img/logo.webp';

    let W = 0, H = 0, cx = 0, cy = 0, R = 0, wide = true, pos = 0, target = 0, px = 0, py = 0, dirty = true;

    function resize() {
        const dpr = Math.min(devicePixelRatio || 1, 2);
        W = stage.clientWidth; H = stage.clientHeight;
        canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        wide = matchMedia('(min-width: 1024px), (min-width: 640px) and (max-height: 520px)').matches;   /* то же правило, что в site.css: без учёта полосы прокрутки */
        if (wide) { R = Math.min(H * .4, W * .235); cx = Math.min(W * .695, W / 2 + 330); cy = H * .51; }
        else { const d = Math.max(150, Math.min(W * .82, H * .44, H - 478));   /* 478 px занимают шапка, текст и список уровней */ R = d / 2; cx = W / 2; cy = 72 + R + 14; }
        dirty = true;
    }

    function paintFrame(im, zoom, fx, fy, alpha) {
        if (!im) return;
        const D = R * 2 * zoom, k = zoom > 1 ? clamp((zoom - 1) / .9) : 0;
        /* точка фокуса смещается к центру окуляра, но край кадра никогда не показывается */
        const ox = clamp(R - mix(.5, fx, k) * D + px * zoom, R * 2 - D, 0);
        const oy = clamp(R - mix(.5, fy, k) * D + py * zoom, R * 2 - D, 0);
        ctx.globalAlpha = alpha;
        ctx.drawImage(im, cx - R + ox, cy - R + oy, D, D);
        ctx.globalAlpha = 1;
    }
    function paintAt(L, f, zoom) {           /* в движении дробный кадр = смешение соседних, в покое = чёткий кадр */
        if (pos === target) f = Math.round(f);
        const a = Math.floor(f), t = f - a, [fx, fy] = L.focus;
        paintFrame(L.seq.at(a), zoom, fx, fy, 1);
        if (t > .02 && a + 1 < L.seq.count) paintFrame(L.seq.at(a + 1), zoom, fx, fy, t);
    }
    function paintLoop(L, f0, n, now, fps, zoom) {   /* движение только вперёд, стык скрыт наплывом */
        const fade = 8, len = n - fade, f = calm ? 0 : (now / 1000 * fps) % len, [fx, fy] = L.focus;
        paintFrame(L.seq.at(Math.floor(f0 + f + fade)), zoom, fx, fy, 1);
        if (f > len - fade) paintFrame(L.seq.at(Math.floor(f0 + f - len + fade)), zoom, fx, fy, (f - len + fade) / fade);
    }

    function ring(L) {
        const turn = pos * 40 * Math.PI / 180;
        ctx.strokeStyle = ctx.fillStyle = L.ink;
        ctx.lineCap = 'round';
        for (let i = 0; i < 180; i++) {
            const a = i / 180 * TAU + turn, big = i % 20 === 0, mid = i % 10 === 0;
            const r0 = R + (wide ? 14 : 9), r1 = r0 + (big ? 20 : mid ? 13 : 7) * (wide ? 1 : .7);
            ctx.globalAlpha = big ? 1 : .55; ctx.lineWidth = big ? 2.5 : 1.25;
            ctx.beginPath();
            ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
            ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
            ctx.stroke();
        }
        if (wide) {                            /* шкала размеров: деление у текста — текущий уровень */
            ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
            LEVELS.forEach((V, i) => {
                if (V.logo) return;
                const off = (pos - i) * 40;        /* градусы от «девяти часов» */
                if (Math.abs(off) > 62 || Math.abs(off) < 12) return;   /* текущий размер уже написан крупно рядом */
                ctx.save();
                ctx.translate(cx, cy); ctx.rotate(off * Math.PI / 180);
                ctx.globalAlpha = .85;
                ctx.font = '700 17px Manrope, sans-serif';
                ctx.fillText(V.label, -(R + 44), 0);
                ctx.restore();
            });
        }
        ctx.globalAlpha = 1;
    }

    function paintLevel(i, now) {
        const L = LEVELS[i];
        ctx.fillStyle = L.ground; ctx.fillRect(0, 0, W, H);
        if (L.logo) {
            if (logo.complete) { const d = R * 2.16; ctx.drawImage(logo, cx - d / 2, cy - d / 2, d, d); }
            return;
        }
        ring(L);
        const d = pos - i, p = clamp((d + .45) / 1.4), into = clamp((d - .1) / .8);
        const zoom = 1.04 * Math.pow(L.zoom, into * into * (3 - 2 * into));
        ctx.save();
        ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.clip();
        ctx.fillStyle = '#0B1230'; ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
        if (L.mode === 'beat') {
            const go = clamp((d - .12) / .75);   /* сначала бьётся, потом камера идёт к артерии */
            if (go < .12) paintLoop(L, 0, 50, now, 15, zoom);
            if (go > 0) { ctx.save(); const f = 49 + go * 22; const [fx, fy] = L.focus; paintFrame(L.seq.at(f), zoom, fx, fy, clamp(go / .12)); if (go >= .12) paintAt(L, f, zoom); ctx.restore(); }
        } else if (L.mode === 'loop') paintLoop(L, 0, L.seq.count, now, L.fps, zoom);
        else paintAt(L, p * (L.seq.count - 1), zoom);
        /* стекло: мягкое затемнение по краю */
        const g = ctx.createRadialGradient(cx, cy, R * .72, cx, cy, R);
        g.addColorStop(0, 'rgba(4,8,28,0)'); g.addColorStop(1, 'rgba(4,8,28,.5)');
        ctx.fillStyle = g; ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
        ctx.restore();
    }

    const nf = new Intl.NumberFormat(T.locale);
    function magnification() {
        const i = Math.min(Math.floor(pos), LAST - 1), n = Math.min(i + 1, LAST - 1), t = pos - Math.floor(pos);
        const l = mix(Math.log(1.7 / LEVELS[i].size), Math.log(1.7 / LEVELS[n].size), clamp((t - .1) / .8));
        const v = Math.exp(l), step = Math.pow(10, Math.max(0, Math.floor(Math.log10(v)) - 1));
        return Math.round(v / step) * step;
    }

    let shown = -1;
    function render(now) {
        const a = Math.min(Math.floor(pos), LAST), t = pos - a;
        paintLevel(a, now);
        const g = clamp((t - .45) / .45);
        if (g > 0 && a < LAST) {
            const cover = Math.hypot(Math.max(cx, W - cx), Math.max(cy, H - cy)) + 4;
            const r = g < .5 ? R * (1 - Math.pow(1 - g * 2, 2)) : mix(R, cover, Math.pow((g - .5) * 2, 1.7));
            ctx.save();
            ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.clip();
            paintLevel(a + 1, now);
            ctx.restore();
        }
        panels.forEach((el, i) => {
            const d = pos - i, o = d < 0 ? clamp((d + .11) / .1) : i === LAST ? 1 : 1 - clamp((d - .3) / .13);
            el.style.opacity = o; el.style.visibility = o > .01 ? 'visible' : 'hidden';
            el.style.transform = calm ? '' : `translateY(${(d < 0 ? 1 - o : o - 1) * 26}px)`;
        });
        const lvl = Math.min(t > .79 ? a + 1 : a, LAST);
        if (lvl !== shown) {
            shown = lvl;
            levelsNav.dataset.tone = LEVELS[lvl].tone;
            levelsNav.style.visibility = lvl === LAST ? 'hidden' : '';
            stops.forEach((b, i) => { b.classList.toggle('is-on', i === lvl); if (i === lvl) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
            tint();
        }
        zoomOut.textContent = '×' + nf.format(magnification());
    }

    /* ───────── шапка принимает цвет раздела ───────── */
    const grounds = $$('[data-ground]');
    function tint() {
        const y = 36;
        const el = grounds.find(s => { const b = s.getBoundingClientRect(); return b.top <= y && b.bottom > y; });
        if (el) { header.style.setProperty('--ground', el.dataset.ground); header.dataset.tone = el.dataset.tone; }
        else { header.style.setProperty('--ground', 'transparent'); header.dataset.tone = LEVELS[Math.max(shown, 0)].tone; }
    }

    const span = () => Math.max(1, dive.offsetHeight - stage.offsetHeight);
    /* последние 6 % прокрутки — пауза на логотипе */
    const readScroll = () => { target = clamp((scrollY - dive.offsetTop) / span() / .94) * LAST; };
    function goTo(i) {
        const y = dive.offsetTop + (i + (i ? .05 : 0)) / LAST * .94 * span();
        scrollTo({ top: y, behavior: 'auto' });
    }
    $$('[data-go]').forEach(b => b.addEventListener('click', e => { e.preventDefault(); goTo(+b.dataset.go); }));

    let first = true, lastT = 0;
    function tick(now) {
        requestAnimationFrame(tick);
        if (scrollY > dive.offsetTop + dive.offsetHeight) return;
        const dt = Math.min(64, now - lastT); lastT = now;
        const before = pos;
        /* при переходе по кнопке камера сама проезжает весь путь */
        pos = first || calm ? target : pos + clamp((target - pos) * (1 - Math.exp(-dt / 110)), -dt / 420, dt / 420);
        if (Math.abs(target - pos) < .0005) pos = target;
        first = false;
        const alive = !calm && LEVELS.some((L, i) => (L.mode === 'beat' || L.mode === 'loop') && pos > i - .6 && pos < i + 1);
        if (dirty || alive || pos !== before) { dirty = false; render(now); }
    }
    addEventListener('scroll', () => { readScroll(); tint(); }, { passive: true });
    const stageWatch = new ResizeObserver(() => { if (stage.clientWidth !== W || stage.clientHeight !== H) { resize(); readScroll(); tint(); render(performance.now()); } });
    stageWatch.observe(stage);
    if (!calm && matchMedia('(hover: hover)').matches) stage.addEventListener('pointermove', e => {
        px = (.5 - e.clientX / W) * R * .06; py = (.5 - e.clientY / H) * R * .06; dirty = true;
    });
    logo.onload = () => { dirty = true; };
    resize(); readScroll(); tint();
    requestAnimationFrame(tick);
    (async () => { for (const L of LEVELS) if (L.seq) await L.seq.load(() => { dirty = true; }); })();
    if (document.fonts) document.fonts.ready.then(() => { dirty = true; });

    /* ───────── опыт: закрыть артерию ───────── */
    const A1 = sequence(T.base + 'assets/lab', 'a', 18), A2 = sequence(T.base + 'assets/lab', 'b', 32), M = sequence(T.base + 'assets/lab', 'm', 30);
    const range = $('#labRange'), ca = $('#labA').getContext('2d'), cm = $('#labM').getContext('2d');
    const STAGES = [0, 16, 50, 70, 86].map((from, i) => [from, ...T.stages[i]]);
    let stageNow = -1;
    function lab() {
        const v = +range.value;
        range.style.setProperty('--v', v + '%');
        const im = v <= 38 ? A1.at(v / 38 * 17) : A2.at((v - 38) / 62 * 31);
        const mu = M.at(v < 80 ? v / 80 * 6 : mix(6, 29, (v - 80) / 20));
        if (im) ca.drawImage(im, 0, 0, 1200, 1200);
        if (mu) cm.drawImage(mu, 0, 0, 800, 800);
        const s = STAGES.findLastIndex(x => v >= x[0]);
        if (s !== stageNow) {
            stageNow = s;
            $('#labTitle').textContent = STAGES[s][1];
            $('#labText').textContent = STAGES[s][2];
            range.setAttribute('aria-valuetext', STAGES[s][1]);
        }
    }
    range.addEventListener('input', lab);
    lab();
    new IntersectionObserver((e, o) => { if (e[0].isIntersecting) { o.disconnect();[A1, A2, M].forEach(s => s.load(lab)); } }, { rootMargin: '1200px' }).observe($('#lab'));

    /* ───────── направления ───────── */
    const rows = $$('.work'), lensBox = $('#workLens');
    const pics = rows.map((li, i) => { const im = new Image(); im.alt = ''; im.loading = 'lazy'; im.src = `${T.base}assets/img/dir_${li.dataset.img}.webp`; if (!i) im.className = 'is-on'; lensBox.append(im); return im; });
    let row = 0, z = 1;
    function pick(i) {
        if (i === row) return;
        row = i;
        rows.forEach((r, k) => r.classList.toggle('is-on', k === i));
        const im = pics[i];
        im.classList.remove('is-on'); im.style.zIndex = ++z; im.getBoundingClientRect(); im.classList.add('is-on');
    }
    rows.forEach((r, i) => r.addEventListener('pointerenter', () => pick(i)));
    const rowWatch = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) pick(rows.indexOf(e.target)); }), { rootMargin: '-48% 0px -48% 0px' });
    rows.forEach(r => rowWatch.observe(r));

    /* ───────── фильмы играют, только когда видны ───────── */
    const filmWatch = new IntersectionObserver(es => es.forEach(({ target: v, isIntersecting }) => {
        if (isIntersecting && !calm) v.play().catch(() => { }); else v.pause();
    }), { threshold: .35 });
    $$('.film video').forEach(v => { filmWatch.observe(v); if (calm) v.controls = true; });
}
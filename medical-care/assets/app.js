// Medical Care Polyclinic. start() wires one page; preview.html calls it again for each view.
// Link of the Google Apps Script with the shared list of bookings (booking/README.md). With it a booked time closes for every visitor.
// Empty: nothing closes, the request only goes to WhatsApp.
const API = '';
const SLOTS = ['6:00', '6:30', '7:00', '7:30', '8:00', '8:30', '9:00', '9:30'], UNTIL = '9:00';
const OPEN_DAYS = 14, CLOSED = 5; // Friday
const mins = s => { const [a, b] = s.split(':').map(Number); return (a + 12) * 60 + b };
const say = (ar, en) => MC.lang === 'en' ? en : ar;
// the day and the minute in Cairo, wherever the visitor is
const cairo = () => {
  const o = {};
  new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date()).forEach(p => o[p.type] = p.value);
  return { d: `${o.year}-${o.month}-${o.day}`, m: +o.hour * 60 + +o.minute };
};

function booking(f) {
  const $ = s => f.querySelector(s), msg = $('.say'), days = $('.days'), slots = $('.slots'), btn = $('[type=submit]'), sent = $('.sent');
  let day = '', time = '', taken = [], seq = 0;
  const tell = (ar, en, bad) => { msg.textContent = say(ar, en); msg.classList.toggle('bad', !!bad); if (sent) { sent.hidden = true; btn.hidden = !!own().phone } };
  const doctor = () => (f.querySelector('[name=doctor]:checked') || f.querySelector('[name=doctor][type=hidden]') || {}).value || '';
  // a doctor with own days, closing hour or WhatsApp number ("own" in content.json); the others follow the clinic
  const own = () => MC.own[doctor()] || {};
  const hours = () => SLOTS.filter(s => mins(s) < mins(own().until || UNTIL));
  const label = (d, o) => new Date(d + 'T12:00:00Z').toLocaleDateString(MC.lang === 'en' ? 'en-GB' : 'ar-EG-u-nu-latn', { ...o, timeZone: 'UTC' });
  const chip = (box, on, off, html, click) => {
    const b = document.createElement('button'); b.type = 'button'; b.disabled = off; b.setAttribute('aria-pressed', on);
    html.forEach(t => { const s = document.createElement('span'); s.textContent = t; b.append(s) }); b.onclick = click; box.append(b);
  };
  // a doctor who books by phone only: the number takes the place of days, times and form
  const byPhone = () => {
    const n = own().phone, box = $('.byphone'); if (!box) return;
    box.hidden = !n; if (n) { box.querySelector('a').href = 'tel:+2' + n; box.querySelector('bdi').textContent = n }
    [days.parentNode, slots.parentNode, $('.pair'), btn, $('.hint')].forEach(x => x.hidden = !!n);
  };
  const drawDays = () => {
    const n = cairo(), keep = days.scrollLeft, o = own(), open = []; days.textContent = '';
    for (let i = 0; i <= OPEN_DAYS; i++) {
      const d = new Date(n.d + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + i);
      if (d.getUTCDay() === CLOSED || (o.days && !o.days.includes(d.getUTCDay())) || (i === 0 && n.m >= mins(hours().at(-1)))) continue;
      open.push(d.toISOString().slice(0, 10));
    }
    if (!open.includes(day)) { day = open[0]; time = '' }
    if (!hours().includes(time)) time = '';
    open.forEach(k => chip(days, day === k, false, [label(k, { weekday: 'long' }), label(k, { day: 'numeric' }), label(k, { month: 'long' })], () => { day = k; time = ''; tell('', ''); drawDays(); load(); days.querySelector('[aria-pressed=true]').focus() }));
    days.scrollLeft = keep;
  };
  const drawSlots = () => {
    const n = cairo(); slots.textContent = '';
    hours().forEach(s => {
      const off = taken.includes(s) || (day === n.d && mins(s) <= n.m); if (off && time === s) time = '';
      chip(slots, time === s, off, taken.includes(s) ? [s, say('محجوز', 'Booked')] : [s], () => { time = s; tell('', ''); drawSlots(); slots.querySelector('[aria-pressed=true]').focus() });
    });
  };
  const load = async () => {
    taken = []; drawSlots(); if (!API || !doctor()) return; const my = ++seq;
    try { const r = await (await fetch(API + '?' + new URLSearchParams({ doctor: doctor(), date: day }), { signal: AbortSignal.timeout(15000) })).json(); if (my !== seq) return; if (!r.ok) throw 0; taken = r.taken; drawSlots() }
    catch { } // list not reachable: the times stay open and WhatsApp still confirms
  };
  f.querySelectorAll('[name=doctor]').forEach(r => r.onchange = () => { tell('', ''); byPhone(); drawDays(); load() });
  f.onsubmit = async ev => {
    ev.preventDefault(); if (own().phone) return;
    const doc = doctor(), nameEl = $('[name=name]'), phoneEl = $('[name=phone]'), name = nameEl.value.trim();
    const phone = phoneEl.value.replace(/[٠-٩]/g, c => '٠١٢٣٤٥٦٧٨٩'.indexOf(c)).replace(/\D/g, '');
    const fail = (el, ar, en) => { tell(ar, en, 1); el?.focus() };
    nameEl.removeAttribute('aria-invalid'); phoneEl.removeAttribute('aria-invalid');
    if (!doc) return fail($('[name=doctor]'), 'اختار الدكتور الأول.', 'Choose a doctor first.');
    if (!time) return fail(slots.querySelector('button:enabled'), 'اختار الساعة.', 'Choose a time.');
    if (name.length < 2) { nameEl.setAttribute('aria-invalid', true); return fail(nameEl, 'اكتب اسمك.', 'Enter your name.') }
    if (!/^01[0125]\d{8}$/.test(phone)) { phoneEl.setAttribute('aria-invalid', true); return fail(phoneEl, 'اكتب رقم موبايل صحيح من 11 رقم.', 'Enter a valid 11-digit mobile number.') }
    const long = new Date(day + 'T12:00:00Z').toLocaleDateString('ar-EG-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
    const text = ['طلب حجز من الموقع', 'الدكتور: ' + MC.doctors[doc], `اليوم: ${long} (${day})`, `الساعة: ${time} مساءً`, 'الاسم: ' + name, 'الموبايل: ' + phone, 'ممكن تأكدوا لي إن الدكتور متاح في الميعاد ده؟'].join('\n');
    const url = `https://wa.me/${own().wa || MC.wa}?text=${encodeURIComponent('[تجربة من نسخة المعاينة] ' + text)}`;
    // the last step is always WhatsApp: the clinic also books patients directly, so only its reply confirms
    const ask = (ar, en) => { tell(ar, en); btn.hidden = true; sent.hidden = false; const a = sent.querySelector('a'); a.href = url; a.focus() };
    if (!API) {
      ask('طلبك جاهز.', 'Your request is ready.');
      const w = open(url, '_blank'); if (w) w.opener = null; else if (!window.PREVIEW) location.href = url;
      return;
    }
    btn.disabled = true; tell('جاري حجز الميعاد…', 'Booking the time…');
    let r = {};
    try { r = await (await fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ doctor: doc, date: day, time, name, phone }), signal: AbortSignal.timeout(20000) })).json() }
    catch { } // list not reachable: go on with WhatsApp alone
    btn.disabled = false;
    if (r.ok) { const t = time; ask(`الميعاد اتقفل باسمك: الساعة ${t} يوم ${label(day, { weekday: 'long', day: 'numeric', month: 'long' })}.`, `This time is held for you: ${t} pm, ${label(day, { weekday: 'long', day: 'numeric', month: 'long' })}.`); time = ''; return load() }
    if (r.error === 'taken') { time = ''; await load(); return tell('الميعاد ده لسه محجوز حالاً، اختار غيره.', 'That time was just taken. Pick another.', 1) }
    if (r.error === 'limit') return tell('عندك حجز بالفعل مع الدكتور في اليوم ده.', 'You already have a booking with this doctor that day.', 1);
    if (r.error === 'many') return tell('الرقم ده عليه كذا حجز جاي، اتصل بالعيادة لو محتاج ميعاد تاني.', 'This number already has several bookings. Please call the clinic for another one.', 1);
    ask('طلبك جاهز.', 'Your request is ready.');
  };
  byPhone(); drawDays(); load();
}

function lab() {
  const q = document.getElementById('q'), ask = document.querySelector('.ask'); if (!q) return;
  const norm = s => s.toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[^a-z0-9\u0621-\u064a]+/g, ' ').trim();
  const groups = [...document.querySelectorAll('.tests section')];
  q.oninput = () => {
    const words = norm(q.value).split(' ').filter(Boolean); let any = false;
    groups.forEach(g => {
      const head = norm(g.querySelector('h2').textContent); let n = 0;
      g.querySelectorAll('li').forEach(li => { const t = head + ' ' + norm(li.textContent), ok = words.every(w => t.includes(w)); li.hidden = !ok; n += ok });
      g.hidden = !n; any ||= !!n;
    });
    document.querySelector('.none').hidden = any;
  };
  const boxes = [...document.querySelectorAll('.tests input')], link = ask.querySelector('a');
  const sum = () => {
    const on = boxes.filter(b => b.checked).map(b => b.value); ask.hidden = !on.length; document.body.classList.toggle('asking', !!on.length);
    ask.querySelector('b').textContent = say(on.length === 1 ? 'تحليل واحد' : on.length === 2 ? 'تحليلين' : on.length + (on.length < 11 ? ' تحاليل' : ' تحليل'), on.length + (on.length === 1 ? ' test' : ' tests'));
    link.href = `https://wa.me/${MC.wa}?text=${encodeURIComponent('[تجربة من نسخة المعاينة] ' + say('السلام عليكم، عايز أعرف سعر وتوفر التحاليل دي:', 'Hello, I would like the price and availability of these tests:') + '\n' + on.map(x => '- ' + x).join('\n'))}`;
  };
  boxes.forEach(b => b.onchange = sum); ask.querySelector('button').onclick = () => { boxes.forEach(b => b.checked = false); sum(); q.focus() }; sum();
}

// Gentle motion, after Dr. Yasmien's first site: things rise in turn as you reach them, the clinic's advantages pop one after the other,
// icons wiggle when touched. Without script, in print or with reduced motion everything is simply there.
let seen;
function motion() {
  seen?.disconnect();
  if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  const soft = 'cubic-bezier(.22,1,.36,1)';
  const show = (el, i) => {
    if (!el.classList.contains('rv')) return;
    seen.unobserve(el); const delay = Math.min(i, 10) * 75;
    if (el.matches('.perks li')) {
      el.animate([{ opacity: 0, transform: 'scale(.7) translateY(14px)' }, { opacity: 1, transform: 'scale(1.035)', offset: .65 }, { transform: 'none' }], { duration: 760, delay: i * 110, easing: 'ease-out', fill: 'backwards' });
      wiggle(el.querySelector('svg'), i * 110 + 520);
    } else el.animate([{ opacity: 0, transform: 'translateY(22px)' }, { opacity: 1, transform: 'none' }], { duration: 800, delay, easing: soft, fill: 'backwards' });
    el.style.setProperty('--wait', delay + 250 + 'ms'); el.classList.remove('rv'); el.classList.add('in');
  };
  seen = new IntersectionObserver(l => l.filter(x => x.isIntersecting).map(x => x.target).sort((a, b) => a.compareDocumentPosition(b) & 4 ? -1 : 1).forEach(show), { rootMargin: '0px 0px -30px 0px' });
  document.querySelectorAll('.facts li,.side>*,.book,.head>*,.tubes a,.place img,.place .w>div,.joinband .w>*,.list article,.about>*,.pg>#book,.ways a,.perks li,.tests section,.top .w>*').forEach(el => { el.classList.add('rv'); seen.observe(el) });
  document.onfocusin = e => { const el = e.target.closest('.rv'); if (el) show(el, 0) };
  window.onbeforeprint = () => document.querySelectorAll('.rv').forEach(el => el.classList.remove('rv'));
  document.querySelectorAll('.perks li').forEach(li => li.onclick = () => wiggle(li.querySelector('svg'), 0));
}
const wiggle = (el, delay) => el.animate([{ rotate: '0deg' }, { rotate: '-7deg' }, { rotate: '6deg' }, { rotate: '-3deg' }, { rotate: '0deg' }], { duration: 750, delay, easing: 'ease-in-out' });

function start() {
  document.body.classList.remove('asking', 'open');
  const burger = document.querySelector('.burger'), toggle = on => { document.body.classList.toggle('open', on); burger.setAttribute('aria-expanded', on) };
  burger.onclick = () => toggle(!document.body.classList.contains('open'));
  document.querySelectorAll('#nav a').forEach(a => a.addEventListener('click', () => toggle(false)));
  document.querySelectorAll('form.book').forEach(booking); lab(); motion();
  document.querySelectorAll('.share').forEach(b => b.onclick = async () => {
    const t = b.querySelector('span');
    try { if (navigator.share) await navigator.share({ title: b.dataset.t, url: location.href }); else { await navigator.clipboard.writeText(location.href); t.textContent = say('الرابط اتنسخ', 'Link copied') } }
    catch (e) { if (e.name !== 'AbortError') t.textContent = location.href }
  });
}
addEventListener('keydown', e => { if (e.key === 'Escape' && document.body.classList.contains('open')) { document.querySelector('.burger').click(); document.querySelector('.burger').focus() } });
if (!window.PREVIEW) {
  // links to the first, one-page site keep working
  const old = { doctors: 'doctors', lab: 'lab', prices: 'lab', contact: 'contact', join: 'join' }, h = location.hash.slice(1);
  if (document.querySelector('.hero') && (old[h] || h.startsWith('d-') && MC.doctors[h.slice(2)])) location.replace((old[h] || 'dr-' + h.slice(2)) + '.html');
  else start();
}

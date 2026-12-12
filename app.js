// ===== משניות — לוגיקה =====
//
// mishna.json (נבנה ע"י scripts/build.py מתוך ספריא):
//   sedarim:   ["סדר זרעים", ...]
//   tractates: [{k, name, seder, ch:[[משנה, ...], ...]}]
//
// קריאה יומית: 525 פרקים, 18 ליום לפי ימי החודש העברי — סיום כל המשניות בכל חודש.
//   החלוקה לפי טבלת "ח"י פרקים לימי החודש": 18 פרקים ביום, ו-19 בימים ה, יז, כט — סיום תמיד ביום כט.
//   יום ל (בחודש מלא): יום השלמה — הפרקים שעוד לא סומנו באותו חודש.

const PER_DAY = 18;
const LONG_DAYS = [5, 17, 29];   // ימים של 19 פרקים
const MAKEUP_DAY = 30;

const masechetSelect = document.getElementById('masechetSelect');
const perekSelect = document.getElementById('perekSelect');
const perekTitle = document.getElementById('perekTitle');
const perekBody = document.getElementById('perekBody');
const loader = document.getElementById('loader');
const chapterContent = document.getElementById('chapterContent');
const emptyState = document.getElementById('emptyState');
const chapterCounter = document.getElementById('chapterCounter');
const chapterSubtitle = document.getElementById('chapterSubtitle');

let MISHNA = null;
let CHAPTERS = [];         // רשימה שטוחה של כל הפרקים: [{key, t, n}] — t = אינדקס מסכת, n = מספר פרק
let mode = 'general';      // 'general' — קריאה כללית, 'daily' — 18 פרקים ליום
let current = -1;          // אינדקס הפרק הפתוח ב-CHAPTERS
let lastGeneral = -1;      // הפרק האחרון שנפתח בקריאה הכללית
let selectedDay = 0;       // היום שנבחר בלוח (1–30)
let makeup = [];           // פרקי יום ההשלמה, כפי שהיו כשנפתח (כדי שפרק שסומן לא ייעלם מהרשימה)
let viewSeder = 0;         // הסדר המוצג בקריאה הכללית

// =====================
// גימטריה
// =====================
function toGematria(num) {
    const letters = {1:'א',2:'ב',3:'ג',4:'ד',5:'ה',6:'ו',7:'ז',8:'ח',9:'ט',10:'י',20:'כ',30:'ל',40:'מ',50:'נ',60:'ס',70:'ע',80:'פ',90:'צ',100:'ק'};
    if (num <= 10) return letters[num];
    if (num < 100) {
        const tens = Math.floor(num / 10) * 10, units = num % 10;
        return (letters[tens] + (units ? letters[units] : '')).replace('יה', 'טו').replace('יו', 'טז');
    }
    return letters[100] + (num > 100 ? toGematria(num - 100) : '');
}

// =====================
// לוח עברי (חישוב מקומי)
// =====================
const HEB = (() => {
    const isLeap = y => ((7 * y) + 1) % 19 < 7;
    function elapsed(y) {
        const me = 235 * Math.floor((y - 1) / 19) + 12 * ((y - 1) % 19) + Math.floor((7 * ((y - 1) % 19) + 1) / 19);
        const pe = 204 + 793 * (me % 1080);
        const he = 5 + 12 * me + 793 * Math.floor(me / 1080) + Math.floor(pe / 1080);
        const d = 1 + 29 * me + Math.floor(he / 24), p = 1080 * (he % 24) + (pe % 1080);
        let ad = d;
        if (p >= 19440 || (d % 7 === 2 && p >= 9924 && !isLeap(y)) || (d % 7 === 1 && p >= 16789 && isLeap(y - 1))) ad = d + 1;
        if (ad % 7 === 0 || ad % 7 === 3 || ad % 7 === 5) return ad + 1;
        return ad;
    }
    const yearStart = y => elapsed(y) + 347997;
    function monthDays(y, m) {
        if ([2, 4, 6, 10, 13].includes(m)) return 29;
        if (m === 12 && !isLeap(y)) return 29;
        if (m === 8 && (elapsed(y + 1) - elapsed(y)) % 10 !== 5) return 29;
        if (m === 9 && (elapsed(y + 1) - elapsed(y)) % 10 === 3) return 29;
        return 30;
    }
    // סדר החודשים בשנה: תשרי (7) … סוף, ואז ניסן (1) … אלול (6)
    function monthOrder(y) {
        const o = [];
        for (let i = 7; i <= (isLeap(y) ? 13 : 12); i++) o.push(i);
        for (let i = 1; i <= 6; i++) o.push(i);
        return o;
    }
    function fromDate(date) {
        const gY = date.getFullYear(), gM = date.getMonth() + 1, gD = date.getDate();
        const a = Math.floor((14 - gM) / 12), yr = gY + 4800 - a, mo = gM + 12 * a - 3;
        const jdn = gD + Math.floor((153 * mo + 2) / 5) + 365 * yr + Math.floor(yr / 4) - Math.floor(yr / 100) + Math.floor(yr / 400) - 32045;
        let y = Math.floor((jdn - 347997) * 98496 / 35975351) + 1;
        if (yearStart(y + 1) <= jdn) y++;
        if (yearStart(y) > jdn) y--;
        let rest = jdn - yearStart(y) + 1;
        for (const m of monthOrder(y)) {
            const md = monthDays(y, m);
            if (rest <= md) return { y, m, d: rest, len: md, leap: isLeap(y) };
            rest -= md;
        }
    }
    function monthName(y, m) {
        const names = {1:'ניסן',2:'אייר',3:'סיון',4:'תמוז',5:'מנחם אב',6:'אלול',7:'תשרי',8:'חשון',9:'כסלו',10:'טבת',11:'שבט',12:'אדר',13:'אדר ב׳'};
        if (m === 12 && isLeap(y)) return 'אדר א׳';
        return names[m];
    }
    return { isLeap, monthOrder, fromDate, monthName };
})();

const todayHeb = HEB.fromDate(new Date());

// שנה בגימטריה, למשל 5787 → תשפ"ז
function yearGematria(y) {
    let n = y % 1000, s = '';
    while (n >= 400) { s += 'ת'; n -= 400; }
    if (n >= 300) { s += 'ש'; n -= 300; }
    if (n >= 200) { s += 'ר'; n -= 200; }
    if (n >= 100) { s += 'ק'; n -= 100; }
    if (n) s += toGematria(n);
    return s.length > 1 ? s.slice(0, -1) + '"' + s.slice(-1) : s + "'";
}

// =====================
// חלוקה ל-18 פרקים ליום
// =====================
// הפרקים של יום בחודש, כאינדקסים של CHAPTERS
function dayChapters(day) {
    if (day === MAKEUP_DAY) return day === selectedDay ? makeup : unread();
    const extra = d => LONG_DAYS.filter(x => x <= d).length;
    const from = (day - 1) * PER_DAY + extra(day - 1), to = day * PER_DAY + extra(day);
    return Array.from({ length: to - from }, (_, j) => from + j);
}

// כל הפרקים שלא סומנו החודש
function unread() {
    const set = getSet(dailyKey);
    return CHAPTERS.map((_, i) => i).filter(i => !set.has(CHAPTERS[i].key));
}

// הפרקים של היום מקובצים לפי מסכת: [{t, idx:[...]}]
function dayGroups(day) {
    const groups = [];
    dayChapters(day).forEach(i => {
        const last = groups[groups.length - 1];
        if (last && last.t === CHAPTERS[i].t) last.idx.push(i);
        else groups.push({ t: CHAPTERS[i].t, idx: [i] });
    });
    return groups;
}

const chapterName = i => `${MISHNA.tractates[CHAPTERS[i].t].name} ${toGematria(CHAPTERS[i].n)}`;

// =====================
// שמירת התקדמות
// =====================
const generalKey = 'mishna_general_read';
const dailyKey = `mishna_daily_read_${todayHeb.y}_${todayHeb.m}`; // מתאפס בכל חודש עברי
function getSet(key) {
    try { return new Set(JSON.parse(localStorage.getItem(key) || '[]')); }
    catch { return new Set(); }
}
function saveSet(key, set) {
    try { localStorage.setItem(key, JSON.stringify([...set])); } catch (e) {}
}
const activeKey = () => mode === 'daily' ? dailyKey : generalKey;

const countList = (set, list) => list.filter(i => set.has(CHAPTERS[i].key)).length;

function countRead(set, from, to) {
    let n = 0;
    for (let i = from; i < to; i++) if (set.has(CHAPTERS[i].key)) n++;
    return n;
}

function showProgress(id, set) {
    const n = countRead(set, 0, CHAPTERS.length);
    document.getElementById(id).innerHTML = n === CHAPTERS.length
        ? '<strong>סיימת את כל ששה סדרי משנה!</strong>'
        : n > 0 ? `נקראו <strong>${n}</strong> מתוך ${CHAPTERS.length} פרקים`
        : `${CHAPTERS.length} פרקים · בחר פרק כדי להתחיל`;
    document.getElementById(id + 'Fill').style.width = (n / CHAPTERS.length * 100) + '%';
}

// =====================
// טאבים
// =====================
function switchTab(tab, fromTabButton) {
    document.getElementById('tabGeneral').classList.toggle('active', tab === 'general');
    document.getElementById('tabDaily').classList.toggle('active', tab === 'daily');
    document.getElementById('sectionGeneral').classList.toggle('active', tab === 'general');
    document.getElementById('sectionDaily').classList.toggle('active', tab === 'daily');
    // בלשונית היומית הבחירה היא מתוך פרקי היום, ולכן אין בחירת מסכת
    const hide = tab === 'daily' ? 'none' : '';
    document.querySelector('.selector-section').style.display = hide;
    document.querySelectorAll('.ornament-divider')[1].style.display = hide;
    if (!fromTabButton || !MISHNA || tab === mode) return;
    // מעבר לשונית ע"י המשתמש: הכרטיס למטה תמיד שייך ללשונית הפתוחה
    if (tab === 'daily') selectDay(todayHeb.d, true);
    else if (lastGeneral >= 0) openGeneral(lastGeneral, true);
    else {
        mode = 'general';
        closeChapter();
    }
}

// =====================
// קריאה כללית — סדר → מסכתות → פרקים
// =====================
function chapterButton(i, set, className, onclick) {
    const btn = document.createElement('button');
    const read = set.has(CHAPTERS[i].key);
    btn.className = className + (read ? ' done' : '') + (i === current ? ' reading' : '');
    btn.textContent = toGematria(CHAPTERS[i].n);
    btn.title = `${chapterName(i)}${read ? ' (נקרא)' : ''}`;
    btn.onclick = onclick;
    return btn;
}

function buildGeneral() {
    const set = getSet(generalKey);
    const tabs = document.getElementById('sederTabs');
    const wrap = document.getElementById('generalTractates');
    tabs.innerHTML = '';
    wrap.innerHTML = '';
    MISHNA.sedarim.forEach((name, s) => {
        const own = CHAPTERS.filter(c => MISHNA.tractates[c.t].seder === s);
        const n = own.filter(c => set.has(c.key)).length;
        const btn = document.createElement('button');
        btn.className = 'seder-tab' + (s === viewSeder ? ' active' : '') + (n === own.length ? ' complete' : '');
        btn.innerHTML = `${name.replace('סדר ', '')}<small>${n === own.length ? '✓ הושלם' : n ? `${n}/${own.length}` : `${own.length} פרקים`}</small>`;
        btn.onclick = () => { setSeder(s); buildGeneral(); };
        tabs.appendChild(btn);
    });
    MISHNA.tractates.forEach((tr, t) => {
        if (tr.seder !== viewSeder) return;
        const from = CHAPTERS.findIndex(c => c.t === t), to = from + tr.ch.length;
        const n = countRead(set, from, to);
        const box = document.createElement('div');
        box.className = 'masechet';
        box.innerHTML = `<div class="masechet-head"><span class="masechet-name">${tr.name}</span>
            <span class="masechet-count${n === tr.ch.length ? ' complete' : ''}">${n === tr.ch.length ? '✓ הושלמה' : n ? `${n}/${tr.ch.length}` : `${tr.ch.length} פרקים`}</span></div>`;
        const grid = document.createElement('div');
        grid.className = 'general-grid';
        for (let i = from; i < to; i++)
            grid.appendChild(chapterButton(i, set, 'general-chapter-btn', () => openGeneral(i)));
        box.appendChild(grid);
        wrap.appendChild(box);
    });
    showProgress('generalProgress', set);
}

function setSeder(s) {
    viewSeder = s;
    try { localStorage.setItem('mishna_seder', String(s)); } catch (e) {}
}

// =====================
// קריאה יומית — לוח ימי החודש ופרקי היום
// =====================
function buildDaily() {
    const set = getSet(dailyKey);
    const grid = document.getElementById('monthlyGrid');
    document.getElementById('dailyLabel').textContent =
        `✦ 18 פרקים ליום · חודש ${HEB.monthName(todayHeb.y, todayHeb.m)} ${yearGematria(todayHeb.y)} ✦`;
    showProgress('dailyProgress', set);
    grid.innerHTML = '';
    for (let day = 1; day <= todayHeb.len; day++) {
        const list = dayChapters(day), total = list.length, n = countList(set, list);
        const isMakeup = day === MAKEUP_DAY, left = total - n;
        const isToday = day === todayHeb.d;
        const card = document.createElement('div');
        card.className = 'month-day-card' + (isToday ? ' today-month' : '')
            + (day === selectedDay ? ' selected' : '') + (left === 0 ? ' complete' : '');
        card.innerHTML = `
            ${isToday ? '<div class="today-month-badge">היום</div>' : ''}
            <div class="month-day-num" style="${isToday ? 'margin-top:14px' : ''}">${toGematria(day)}</div>
            <div class="month-day-range">${isMakeup ? 'יום<br>השלמה' : `${chapterName(list[0])} –<br>${chapterName(list[total - 1])}`}</div>
            ${isMakeup ? (left ? `<div class="month-day-count">נותרו ${left}</div>` : '<div class="month-done-progress has-progress">✓ הושלם</div>')
                : n ? `<div class="month-done-progress has-progress">✓ ${n}/${total}</div>` : `<div class="month-day-count">${total} פרקים</div>`}
        `;
        card.onclick = () => selectDay(day);
        grid.appendChild(card);
    }
    buildDayBar(set);
}

function buildDayBar(set) {
    const bar = document.getElementById('dayBar');
    bar.classList.toggle('visible', selectedDay > 0);
    if (!selectedDay) return;
    const list = dayChapters(selectedDay), total = list.length, n = countList(set, list);
    const isMakeup = selectedDay === MAKEUP_DAY;
    document.getElementById('dayBarTitle').textContent =
        `${toGematria(selectedDay)} ${HEB.monthName(todayHeb.y, todayHeb.m)}${isMakeup ? ' · יום השלמה' : ''}${selectedDay === todayHeb.d ? ' · היום' : ''}`;
    document.getElementById('dayBarSubtitle').textContent =
        isMakeup && n === total ? '✓ כל המשניות נקראו החודש, אין מה להשלים'
        : n === total ? `✓ כל ${n} הפרקים נקראו`
        : n ? `${n} מתוך ${total} פרקים נקראו ✓`
        : `${total} פרקים ${isMakeup ? 'להשלמה' : 'לקריאה'}`;
    const wrap = document.getElementById('dayBarGroups');
    wrap.innerHTML = '';
    dayGroups(selectedDay).forEach(g => {
        const box = document.createElement('div');
        box.innerHTML = `<div class="day-group-name">מסכת ${MISHNA.tractates[g.t].name}</div>`;
        const btns = document.createElement('div');
        btns.className = 'day-reading-btns';
        g.idx.forEach(i => btns.appendChild(chapterButton(i, set, 'month-chapter-btn', () => openDaily(i))));
        box.appendChild(btns);
        wrap.appendChild(box);
    });
}

// בחירת יום פותחת את הפרק הראשון שעוד לא נקרא בו
function selectDay(day, noScroll) {
    if (!MISHNA) return;
    selectedDay = day;
    if (day === MAKEUP_DAY) makeup = unread();
    const set = getSet(dailyKey), list = dayChapters(day);
    const next = list.find(i => !set.has(CHAPTERS[i].key)) ?? list[0];
    if (next !== undefined) openDaily(next, true);
    else { mode = 'daily'; switchTab('daily'); closeChapter(); }   // יום השלמה, והכול כבר נקרא
    if (!noScroll) document.getElementById('dayBar').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function openToday() { selectDay(todayHeb.d); }

// =====================
// תצוגת פרק
// =====================
function openGeneral(i, noScroll) {
    if (!CHAPTERS[i]) return;
    mode = 'general';
    switchTab('general');
    setSeder(MISHNA.tractates[CHAPTERS[i].t].seder);
    showChapter(i, noScroll);
}

function openDaily(i, noScroll) {
    if (!CHAPTERS[i]) return;
    mode = 'daily';
    switchTab('daily');
    showChapter(i, noScroll);
}

// הרשימה שבה אפשר לדפדף הקודם/הבא: ביומי — פרקי היום שנבחר; בכללי — כל הש"ס
const navList = () => mode === 'daily' ? dayChapters(selectedDay) : CHAPTERS.map((_, i) => i);

function closeChapter() {
    current = -1;
    chapterContent.style.display = 'none';
    emptyState.style.display = '';
    refresh();
}

function showChapter(i, noScroll) {
    current = i;
    if (mode === 'general') lastGeneral = i;
    const { t, n } = CHAPTERS[i], tr = MISHNA.tractates[t];
    const list = navList(), pos = list.indexOf(i);
    perekTitle.textContent = `${tr.name} פרק ${toGematria(n)}`;
    chapterSubtitle.textContent = MISHNA.sedarim[tr.seder];
    perekBody.innerHTML = tr.ch[n - 1]
        .map((m, j) => `<p><span class="mishna-num">${toGematria(j + 1)}</span>${m}</p>`).join('');
    chapterCounter.textContent = `${pos + 1} / ${list.length}`;
    document.getElementById('btnPrev').disabled = pos <= 0;
    document.getElementById('btnNext').disabled = pos >= list.length - 1;
    masechetSelect.value = t;
    fillPerekSelect(t, i);

    loader.style.display = 'none';
    emptyState.style.display = 'none';
    chapterContent.style.display = 'block';
    chapterContent.classList.remove('animate-in');
    void chapterContent.offsetWidth;
    chapterContent.classList.add('animate-in');
    refresh();
    if (!noScroll) document.getElementById('chapterCard').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function navigate(dir) {
    const list = navList(), next = list[list.indexOf(current) + dir];
    if (next !== undefined) showChapter(next);
}

function refresh() {
    buildGeneral();
    buildDaily();
    updateMarkReadBtn();
    document.getElementById('btnToday').hidden = mode === 'daily' && selectedDay === todayHeb.d;
}

// =====================
// סימון "קראתי"
// =====================
function updateMarkReadBtn() {
    if (current < 0) return;
    const read = getSet(activeKey()).has(CHAPTERS[current].key);
    document.getElementById('btnMarkRead').className = 'btn-mark-read' + (read ? ' done' : '');
    document.getElementById('markReadIcon').textContent = read ? '✓' : '☐';
    document.getElementById('markReadText').textContent = read ? 'נקרא · לחץ לביטול' : 'קראתי';
}

function toggleRead() {
    if (current < 0) return;
    const set = getSet(activeKey()), k = CHAPTERS[current].key;
    set.has(k) ? set.delete(k) : set.add(k);
    saveSet(activeKey(), set);
    refresh();
}

function clearGeneralReads() {
    if (!confirm('למחוק את כל הסימונים של הקריאה הכללית?')) return;
    localStorage.removeItem(generalKey);
    refresh();
}

function clearDailyReads() {
    if (!confirm('למחוק את כל סימוני הקריאה היומית של החודש?')) return;
    localStorage.removeItem(dailyKey);
    if (selectedDay === MAKEUP_DAY) selectDay(MAKEUP_DAY, true);
    else refresh();
}

// =====================
// מצב בהיר / כהה
// =====================
function applyTheme(theme) {
    const light = theme === 'light';
    if (light) document.documentElement.dataset.theme = 'light';
    else delete document.documentElement.dataset.theme;
    document.querySelector('meta[name="theme-color"]').content = light ? '#f9fafb' : '#0a1628';
    const btn = document.getElementById('btnTheme');
    btn.textContent = light ? '🌙' : '☀️';
    btn.title = light ? 'מעבר למצב כהה' : 'מעבר למצב בהיר';
}
function toggleTheme() {
    const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
    applyTheme(next);
    try { localStorage.setItem('mishna_theme', next); } catch (e) {}
}
applyTheme(document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');

// =====================
// גודל טקסט
// =====================
const TEXT_SCALES = [0.85, 1, 1.15, 1.3, 1.5, 1.75];
let textScaleIndex = 1;
try {
    const stored = parseInt(localStorage.getItem('mishna_text_scale'), 10);
    if (TEXT_SCALES[stored]) textScaleIndex = stored;
} catch (e) {}

function applyTextScale() {
    document.documentElement.style.setProperty('--text-scale', TEXT_SCALES[textScaleIndex]);
    document.getElementById('btnTextSmaller').disabled = textScaleIndex === 0;
    document.getElementById('btnTextBigger').disabled = textScaleIndex === TEXT_SCALES.length - 1;
}
function changeTextScale(dir) {
    const next = textScaleIndex + dir;
    if (!TEXT_SCALES[next]) return;
    textScaleIndex = next;
    try { localStorage.setItem('mishna_text_scale', String(textScaleIndex)); } catch (e) {}
    applyTextScale();
}
applyTextScale();

// =====================
// ניווט ושיתוף
// =====================
function goHome() {
    window.scrollTo(0, 0);
    window.location.href = window.location.pathname;
}
document.querySelector('.logo').addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); goHome(); }
});

function shareToWhatsapp() {
    // מהקריאה היומית — הקישור פותח את הפרקים להיום; מקריאה כללית — את העמוד הראשי
    const base = window.location.origin + window.location.pathname;
    const inDaily = document.getElementById('sectionDaily').classList.contains('active');
    window.open(`https://wa.me/?text=${encodeURIComponent(inDaily ? `${base}?today=1` : base)}`, '_blank');
}

// האפליקציה נשארה פתוחה ברקע ועבר יום — טוענים מחדש כדי ש"היום" יהיה נכון
const loadedOn = new Date().toDateString();
document.addEventListener('visibilitychange', () => {
    if (!document.hidden && new Date().toDateString() !== loadedOn) window.location.reload();
});

// =====================
// טעינה
// =====================
function populateMasechetSelect() {
    masechetSelect.appendChild(new Option('בחר מסכת', '', true, true)).disabled = true;
    MISHNA.sedarim.forEach((name, s) => {
        const group = document.createElement('optgroup');
        group.label = name;
        MISHNA.tractates.forEach((tr, t) => {
            if (tr.seder === s) group.appendChild(new Option(`מסכת ${tr.name}`, t));
        });
        masechetSelect.appendChild(group);
    });
    perekSelect.appendChild(new Option('בחר פרק', ''));
    perekSelect.disabled = true;
}

function fillPerekSelect(t, selected) {
    const from = CHAPTERS.findIndex(c => c.t === t);
    perekSelect.innerHTML = '';
    perekSelect.disabled = false;
    perekSelect.appendChild(new Option('בחר פרק', '', true, true)).disabled = true;
    MISHNA.tractates[t].ch.forEach((_, j) => perekSelect.appendChild(new Option(`פרק ${toGematria(j + 1)}`, from + j)));
    if (selected !== undefined) perekSelect.value = selected;
}

loader.style.display = 'block';
fetch('mishna.json?v=1')
    .then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(data => {
        MISHNA = data;
        data.tractates.forEach((tr, t) => tr.ch.forEach((_, j) =>
            CHAPTERS.push({ key: `${tr.k}_${j + 1}`, t, n: j + 1 })));
        try {
            const s = parseInt(localStorage.getItem('mishna_seder'), 10);
            if (data.sedarim[s]) viewSeder = s;
        } catch (e) {}
        populateMasechetSelect();
        refresh();
        loader.style.display = 'none';

        // פתיחה מקישור: ?perek=berakhot_1 או ?today=1
        const params = new URLSearchParams(window.location.search);
        const i = CHAPTERS.findIndex(c => c.key === params.get('perek'));
        if (i >= 0) openGeneral(i);
        else if (params.get('today')) openToday();
    })
    .catch(() => {
        loader.style.display = 'none';
        emptyState.querySelector('.empty-text').textContent = 'שגיאה בטעינת המשניות. נסה שנית.';
    });

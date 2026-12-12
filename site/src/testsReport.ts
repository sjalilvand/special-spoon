// فاز ۱۲۰ — موتور کارنامهٔ آزمون‌های داشبورد (پورت منطق score* های سند پیوست)
// ورودی: attempt (snapshot بک‌اند) + result_payload.scales (نمره/بیشینه/سطح هر مقیاس)
// خروجی: نمای کامل کارنامه — مکعب نمره، نشان سطح، تحلیل، جدول مقیاس‌ها، مشاغل
import type { AttemptResult } from "./tests";

const fa = (n: number | string) => (typeof n === "number" ? n.toLocaleString("fa-IR") : n);

export interface ReportRow {
  key: string; title: string; score: string; norm: string; pct: number;
  status: string; desc: string;
}

export interface ReportView {
  slug: string;
  cubeLabel: string; cubeScore: string; cubeSub: string;
  badge: string; badgeLevel: 0 | 1 | 2 | 3;
  headline: string; overview: string;
  warning?: string;
  paragraphs: string[];
  jobs?: string[];
  rows: ReportRow[];
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const S = (a: AttemptResult) => a.result_payload?.scales ?? [];
const total = (a: AttemptResult) => a.result_payload?.total?.score ?? a.score ?? 0;

// ---------------- MBTI ۱۶ تیپ ----------------
const MBTI_TYPES: Record<string, { title: string; text: string; jobs: string[] }> = {
  INTJ: { title: "معمار / استراتژیست (INTJ)", text: "تفکر راهبردی عمیق، استقلال فکری بالا، علاقه‌مند به طراحی سیستم‌های پیچیده و آینده‌نگر.", jobs: ["مهندس سیستم و هوش مصنوعی", "معمار نرم‌افزار", "پژوهشگر علمی", "تحلیلگر استراتژیک", "مدیر پروژه"] },
  INTP: { title: "منطق‌دان / تحلیلگر (INTP)", text: "کنجکاوی فکری بی‌حد، مهارت بالا در حل مسائل انتزاعی، تحلیل منطقی و نوآوری نظری.", jobs: ["دانشمند داده", "برنامه‌نویس و طراح الگوریتم", "استاد دانشگاه", "فلسفه‌پژوه", "تحلیلگر مالی"] },
  ENTJ: { title: "فرمانده / راهبر اجرایی (ENTJ)", text: "قاطعیت، توان بالای رهبری سازمان‌ها، هدف‌گذاری کلان و کارآمدی در اجرا.", jobs: ["مدیرعامل و کارآفرین", "مدیر ارشد اجرایی", "وکیل تجاری", "مشاور مدیریت", "مدیر سرمایه‌گذاری"] },
  ENTP: { title: "مناظره‌گر / مبتکر (ENTP)", text: "خلاقیت، ایده‌پردازی سریع، استقبال از چالش‌های فکری و توانایی متقاعدسازی.", jobs: ["کارآفرین استارتاپی", "مشاور نوآوری", "مدیر بازاریابی خلاق", "مخترع", "تحلیلگر کسب‌وکار"] },
  INFJ: { title: "حامی / مشاور ژرف‌نگر (INFJ)", text: "بصیرت عمیق نسبت به انسان‌ها، آرمان‌گرایی، همدلی بالا و تعهد به ارزش‌های معنادار.", jobs: ["روان‌شناس و مشاور", "نویسنده", "مدیر منابع انسانی", "پژوهشگر علوم انسانی", "مربی توسعه فردی"] },
  INFP: { title: "واسطه / آرمان‌گرا (INFP)", text: "خلاقیت هنری، وفاداری عمیق به ارزش‌های درونی، همدلی و درک ظریف احساسات.", jobs: ["نویسنده و مترجم", "طراح گرافیک و هنر", "روان‌درمانگر", "مددکار اجتماعی", "تولیدکننده محتوای فرهنگی"] },
  ENFJ: { title: "قهرمان / الهام‌بخش (ENFJ)", text: "کاریزما، مهارت ارتباطی عالی، اشتیاق برای رشد دادن دیگران و رهبری همدلانه.", jobs: ["مدرس و سخنران", "مدیر روابط عمومی", "مشاور خانواده", "مدیر آموزش", "رهبر تیم‌های اجتماعی"] },
  ENFP: { title: "پیکارگر / پرشور (ENFP)", text: "انرژی مثبت، خلاقیت اجتماعی، انعطاف‌پذیری بالا و توان ایجاد انگیزه در جمع.", jobs: ["طراح کمپین تبلیغاتی", "روزنامه‌نگار", "کارآفرین اجتماعی", "مشاور خلاقیت", "بازیگر و مجری"] },
  ISTJ: { title: "تدارک‌چی / مسئولیت‌پذیر (ISTJ)", text: "دقت بالا، پایبندی به تعهدات، نظم مثال‌زدنی و قابل اعتماد در اجرای دقیق امور.", jobs: ["حسابرس و مدیر مالی", "مهندس کنترل کیفیت", "مدیر عملیات", "قاضی و کارشناس حقوقی", "مدیر پایگاه داده"] },
  ISFJ: { title: "مدافع / مراقب وفادار (ISFJ)", text: "مهربانی عملی، توجه به جزئیات نیازهای دیگران، صبوری و پشتکار آرام.", jobs: ["پزشک و پرستار", "مشاور تحصیلی", "مدیر اداری", "معلم ابتدایی", "کارشناس خدمات سلامت"] },
  ESTJ: { title: "مجری / مدیر منظم (ESTJ)", text: "ساختارمندی، تصمیم‌گیری سریع و عملی، توان سازماندهی تیم‌ها و منابع.", jobs: ["مدیر اجرایی و بانکی", "افسر ارشد انتظامی", "مدیر پروژه عمرانی", "رئیس اداره", "مشاور کسب‌وکار"] },
  ESFJ: { title: "کنسول / میزبان اجتماعی (ESFJ)", text: "خونگرمی، همکاری بالا، اهمیت دادن به هماهنگی جمعی و مسئولیت‌پذیری اجتماعی.", jobs: ["مدیر فروش و ارتباط با مشتری", "برگزارکننده رویدادها", "معلم و مربی", "مدیر منابع انسانی", "کارشناس روابط عمومی"] },
  ISTP: { title: "هنرور / عمل‌گرای فنی (ISTP)", text: "خونسردی در بحران، مهارت بالا در کار با ابزار و فناوری و تحلیل منطقی سریع.", jobs: ["مهندس مکانیک و الکترونیک", "متخصص امنیت شبکه", "خلبان", "جراح", "تحلیلگر فنی"] },
  ISFP: { title: "ماجراجو / هنرمند آرام (ISFP)", text: "حس زیبایی‌شناسی قوی، زندگی در لحظه، مهربانی بی‌تکلف و استقلال شخصی.", jobs: ["طراح مد و دکوراسیون", "عکاس و فیلم‌بردار", "نوازنده", "فیزیوتراپیست", "طراح تجربه کاربری"] },
  ESTP: { title: "کارآفرین / عمل‌گرای پرانرژی (ESTP)", text: "ریسک‌پذیری هوشمند، سرعت عمل در مذاکره، واقع‌بینی و حل فوری مسائل.", jobs: ["مدیر فروش و مذاکره‌کننده", "کارآفرین تجاری", "مدیر بحران", "مربی ورزشی", "معامله‌گر بازار"] },
  ESFP: { title: "سرگرم‌کننده / پرنشاط (ESFP)", text: "شور زندگی، ارتباط گرم با اطرافیان، بداهه‌پردازی و لذت بردن از کار تیمی.", jobs: ["مجری و هنرمند", "مدیر گردشگری", "مشاور فروش", "مربی ارتباطات", "طراح رویداد"] },
};

// ---------------- گاردنر و هالند: مشاغل ----------------
const GARDNER_JOBS: Record<string, string[]> = {
  VER: ["نویسنده و روزنامه‌نگار", "وکیل و قاضی", "مدرس و سخنران", "مترجم", "تولیدکننده محتوا"],
  LOG: ["مهندس نرم‌افزار و هوش مصنوعی", "دانشمند داده", "حسابدار و تحلیلگر مالی", "پژوهشگر علوم پایه", "اقتصاددان"],
  VIS: ["معمار و طراح داخلی", "طراح گرافیک و انیمیشن", "عکاس و کارگردان", "جراح", "خلبان"],
  BOD: ["ورزشکار و مربی", "جراح و دندانپزشک", "بازیگر تئاتر", "مهندس مکانیک و صنعتگر", "فیزیوتراپیست"],
  MUS: ["آهنگساز و نوازنده", "مهندس صدا و آکوستیک", "خواننده", "موسیقی‌درمانگر", "تدوینگر صدا"],
  ITP: ["روان‌شناس و مشاور", "مدیر منابع انسانی", "مدیر فروش و بازاریابی", "معلم و مربی", "دیپلمات و روابط عمومی"],
  ITR: ["پژوهشگر و نظریه‌پرداز", "کارآفرین مستقل", "فیلسوف و نویسنده", "مشاور توسعه فردی", "برنامه‌ریز استراتژیک"],
  NAT: ["مهندس کشاورزی و منابع طبیعی", "زیست‌شناس و محیط‌بان", "دامپزشک", "زمین‌شناس", "راهنمای طبیعت‌گردی"],
};
const HOLLAND_JOBS: Record<string, string[]> = {
  R: ["مهندس مکانیک و عمران", "متخصص شبکه و سخت‌افزار", "خلبان و دریانورد", "تکنسین فنی", "مهندس کشاورزی"],
  I: ["پژوهشگر و دانشمند", "پزشک و داروساز", "تحلیلگر داده و هوش مصنوعی", "استاد دانشگاه", "زیست‌شناس و شیمی‌دان"],
  A: ["طراح گرافیک و انیمیشن", "معمار", "نویسنده و فیلم‌نامه‌نویس", "نوازنده و خواننده", "کارگردان هنری"],
  S: ["روان‌شناس و مشاور", "معلم و استاد", "پزشک و پرستار", "مددکار اجتماعی", "مدیر منابع انسانی"],
  E: ["مدیرعامل و کارآفرین", "مدیر بازاریابی و فروش", "وکیل و مشاور حقوقی", "مدیر پروژه", "کارگزار بورس"],
  C: ["حسابدار و مدیر مالی", "کارشناس بانک و بیمه", "تحلیلگر آمار", "مدیر اداری و دفتر", "ممیز و کنترل کیفیت"],
};

type NormFn = (s: { key: string; score: number; max: number; percent: number; level?: { label: string } | null }) => { norm: string; status: string };

function baseRows(a: AttemptResult, norm: NormFn): ReportRow[] {
  return S(a).map((s) => ({
    key: s.key, title: s.title,
    score: fa(s.score),
    pct: s.percent,
    ...norm(s),
    desc: s.description ?? "",
  }));
}

export function buildReport(slug: string, a: AttemptResult): ReportView {
  const scales = S(a);
  const t = total(a);
  const row = (key: string) => scales.find((x) => x.key === key);

  // ---------------- BDI-II ----------------
  if (slug === "bdi-ii") {
    const cog = row("cog"), aff = row("aff"), som = row("som"), sh = row("selfharm");
    let badge = "افسردگی حداقل یا طبیعی (۰ تا ۱۳)", lvl: 0 | 1 | 2 | 3 = 0;
    let headline = "وضعیت خلقی در محدوده بهنجار";
    let overview = "نمره کل شما در آزمون افسردگی بک (ویرایش دوم) در محدوده طبیعی هنجار ایران قرار دارد.";
    if (t >= 14 && t <= 19) { lvl = 1; badge = "افسردگی خفیف (۱۴ تا ۱۹)"; headline = "نشانه‌های خفیف افت خلق و انرژی"; overview = "علائم خفیف دلمردگی و افت انگیزه گزارش شده است که با مشاوره پیشگیرانه قابل کنترل است."; }
    else if (t >= 20 && t <= 28) { lvl = 2; badge = "افسردگی متوسط (۲۰ تا ۲۸)"; headline = "افسردگی متوسط — نیازمند مداخله روان‌شناختی"; overview = "شدت علائم افسردگی بر خواب، تمرکز و نشاط روزانه اثر گذاشته است. مراجعه به روان‌شناس بالینی توصیه می‌شود."; }
    else if (t >= 29) { lvl = 3; badge = "افسردگی شدید (۲۹ تا ۶۳)"; headline = "افسردگی شدید — نیازمند ارزیابی تخصصی فوری"; overview = "شدت نشانه‌ها بالا است و مراجعه هم‌زمان به روان‌پزشک و روان‌شناس بالینی اکیداً توصیه می‌گردد."; }
    return {
      slug, cubeLabel: "نمره کل BDI-II", cubeScore: fa(t), cubeSub: `از ۶۳ امتیاز (${fa(Math.round((t / 63) * 100))}٪)`,
      badge, badgeLevel: lvl, headline, overview,
      warning: sh && sh.score > 0
        ? "هشدار حمایتی گویه ۹: در پرسش مربوط به افکار آسیب به خود گزینه‌ای غیرصفر انتخاب کرده‌اید. لطفاً همین امروز با اورژانس اجتماعی (۱۲۳) یا خط مشاوره بهزیستی (۱۴۸۰) تماس بگیرید."
        : undefined,
      paragraphs: [
        `بر اساس هنجار ایرانی پرسشنامه افسردگی بک-ویرایش دوم (قاسم‌زاده و همکاران، ۱۳۸۴)، نمره کل شما ${fa(t)} از ۶۳ است که در طبقه «${badge}» قرار می‌گیرد.`,
        `بُعد شناختی امتیاز ${fa(cog?.score ?? 0)}، بُعد عاطفی امتیاز ${fa(aff?.score ?? 0)} و بُعد بدنی-انگیزشی امتیاز ${fa(som?.score ?? 0)} را نشان می‌دهد.`,
      ],
      rows: baseRows(a, (s) => ({ norm: `${fa(s.percent)}٪`, status: s.percent >= 60 ? "برجسته" : (s.percent >= 35 ? "متوسط" : "طبیعی") })),
    };
  }

  // ---------------- BAI ----------------
  if (slug === "bai") {
    let badge = "اضطراب حداقل (۰ تا ۷)", lvl: 0 | 1 | 2 | 3 = 0;
    let headline = "آرامش روانی و جسمانی مطلوب";
    let overview = "نشانه‌های جسمانی و ذهنی اضطراب در هفته گذشته در محدوده طبیعی قرار دارد.";
    if (t >= 8 && t <= 15) { lvl = 1; badge = "اضطراب خفیف (۸ تا ۱۵)"; headline = "تنش و اضطراب خفیف روزمره"; overview = "برخی نشانه‌های خفیف تنش عصبی مشاهده می‌شود. تمرین‌های آرام‌سازی و مدیریت استرس توصیه می‌شود."; }
    else if (t >= 16 && t <= 25) { lvl = 2; badge = "اضطراب متوسط (۱۶ تا ۲۵)"; headline = "اضطراب متوسط — نیازمند بررسی تخصصی"; overview = "شدت علائم اضطرابی قابل توجه است و مراجعه به روان‌شناس بالینی توصیه می‌شود."; }
    else if (t >= 26) { lvl = 3; badge = "اضطراب شدید (۲۶ تا ۶۳)"; headline = "اضطراب شدید — نیازمند مداخله فوری بالینی"; overview = "سطح بالایی از برانگیختگی اضطرابی گزارش شده است. ارزیابی توسط روان‌پزشک و روان‌شناس ضروری است."; }
    return {
      slug, cubeLabel: "نمره کل BAI", cubeScore: fa(t), cubeSub: `از ۶۳ امتیاز (${fa(Math.round((t / 63) * 100))}٪)`,
      badge, badgeLevel: lvl, headline, overview,
      paragraphs: [`مجموع امتیاز شما در پرسشنامه اضطراب بک ${fa(t)} از ۶۳ است که در سطح «${badge}» دسته‌بندی می‌شود.`],
      rows: baseRows(a, (s) => ({ norm: `${fa(s.percent)}٪`, status: s.percent >= 55 ? "بالا" : (s.percent >= 30 ? "متوسط" : "طبیعی") })),
    };
  }

  // ---------------- BNQ گلاسر ----------------
  if (slug === "glasser-bnq") {
    const sorted = [...scales].sort((x, y) => y.score - x.score);
    const top = sorted[0], low = sorted[sorted.length - 1];
    return {
      slug, cubeLabel: "نیاز غالب شخصیت شما", cubeScore: fa(top?.score ?? 0), cubeSub: (top?.title ?? "").split("(")[0],
      badge: `اولویت اول: ${top?.title ?? ""}`, badgeLevel: 1,
      headline: "نیم‌رخ ژنتیکی نیازهای اساسی بر پایه نظریه انتخاب گلاسر",
      overview: `قوی‌ترین محرک رفتاری شما «${top?.title}» (${fa(top?.score ?? 0)} از ۳۵) و کم‌رنگ‌ترین نیاز فعلی «${low?.title}» (${fa(low?.score ?? 0)} از ۳۵) است.`,
      paragraphs: [`در نظریه انتخاب ویلیام گلاسر، بالاتر بودن امتیاز در ${top?.title} نشان می‌دهد بخش عمده انرژی روانی شما صرف تأمین این نیاز می‌شود.`],
      rows: baseRows(a, (s) => ({ norm: `${fa(s.score)} از ۳۵ (${fa(s.percent)}٪)`, status: s.score >= 28 ? "بسیار قوی" : (s.score >= 21 ? "متعادل" : "پایین") })),
    };
  }

  // ---------------- SCL-90-R ----------------
  if (slug === "scl-90-r") {
    const gsi = (t / 90).toFixed(2);
    const gsiN = parseFloat(gsi);
    const lvl: 0 | 1 | 2 | 3 = gsiN >= 2 ? 3 : (gsiN >= 1 ? 2 : 0);
    const badge = gsiN >= 2 ? "نشانگان شدید بالینی (GSI ≥ ۲.۰۰)" : (gsiN >= 1 ? "نشانگان قابل توجه (۱.۰۰ ≤ GSI < ۲.۰۰)" : "سلامت روان بهنجار (GSI < ۱.۰۰)");
    return {
      slug, cubeLabel: "شاخص شدت علائم (GSI)", cubeScore: fa(gsi), cubeSub: `از ۴ میانگین بیشینه`,
      badge, badgeLevel: lvl, headline: "نتایج غربالگری ۹ بُعد نشانگان روانی SCL-90-R",
      overview: `ضریب شدت علائم مرضی (GSI) برابر ${fa(gsi)} است؛ میانگین بالاتر از ۱.۰۰ در هر بُعد نیازمند بررسی تخصصی‌تر است.`,
      paragraphs: [`در چک‌لیست نشانگان روانی (SCL-90-R)، میانگین بالاتر از ۱.۰۰ در هر بُعد نیازمند بررسی تخصصی توسط روان‌شناس بالینی است.`],
      rows: baseRows(a, (s) => ({ norm: `میانگین ${fa((s.score / Math.max(1, s.max / 4)).toFixed(2))} | از ۴`, status: (s.score / Math.max(1, s.max / 4)) >= 2 ? "ناراحتی شدید" : ((s.score / Math.max(1, s.max / 4)) >= 1 ? "نیازمند توجه" : "طبیعی") })),
    };
  }

  // ---------------- Bar-On EQ ----------------
  if (slug === "baron-eq-i-90") {
    const eqStd = clamp(Math.round(100 + ((t - 270) / 45) * 15), 55, 145);
    const lvl: 0 | 1 | 2 | 3 = eqStd >= 115 ? 0 : (eqStd >= 90 ? 1 : 2);
    const badge = eqStd >= 115 ? "هوش هیجانی بسیار بالا (EQ ≥ ۱۱۵)" : (eqStd >= 90 ? "هوش هیجانی نرمال (۹۰ تا ۱۱۴)" : "نیازمند توسعه هوش هیجانی");
    return {
      slug, cubeLabel: "بهره هوش هیجانی (EQ)", cubeScore: fa(eqStd), cubeSub: `نمره خام کل: ${fa(t)} از ۴۵۰`,
      badge, badgeLevel: lvl, headline: "تحلیل ۱۵ خرده‌مقیاس و ۵ مؤلفه کلان هوش هیجانی بار-آن",
      overview: `نمره استاندارد هوش هیجانی شما (${fa(eqStd)}) در مقیاس میانگین ۱۰۰ و انحراف معیار ۱۵ محاسبه شده است.`,
      paragraphs: [`هوش هیجانی توانمندی شناخت و مدیریت هیجان‌ها در خود و روابط بین‌فردی است. نمره استاندارد کل شما برابر ${fa(eqStd)} به دست آمد.`],
      rows: baseRows(a, (s) => {
        const std = clamp(Math.round(100 + ((s.score - 18) / 4) * 15), 60, 140);
        return { norm: `EQ=${fa(std)} (خام ${fa(s.score)}/۳۰)`, status: std >= 115 ? "بسیار قوی" : (std >= 90 ? "نرمال" : "نیازمند تقویت") };
      }),
    };
  }

  // ---------------- کتل 16PF ----------------
  if (slug === "cattell-16pf-187") {
    const stenOf = (s: { score: number; max: number }) => clamp(Math.round((s.score / Math.max(1, s.max)) * 9) + 1, 1, 10);
    const st = (k: string) => { const s = row(k); return s ? stenOf(s) : 5; };
    const second = [
      { name: "برون‌گرایی", val: Math.round((st("A") + st("F") + st("H") + (11 - st("Q2"))) / 4) },
      { name: "اضطراب", val: Math.round(((11 - st("C")) + st("L") + st("O") + st("Q4")) / 4) },
      { name: "انعطاف‌پذیری", val: Math.round(((11 - st("I")) + (11 - st("M")) + st("Q1")) / 3) },
      { name: "استقلال", val: Math.round((st("E") + st("H") + st("L") + st("Q1")) / 4) },
      { name: "خویشتن‌داری", val: Math.round((st("G") + st("Q3")) / 2) },
      { name: "سازگاری", val: Math.round((st("A") + st("C") + (11 - st("L"))) / 3) },
      { name: "قدرت رهبری", val: Math.round((st("B") + st("C") + st("E") + st("G") + st("H")) / 5) },
      { name: "خلاقیت", val: Math.round((st("B") + st("M") + st("Q1") + st("Q2")) / 4) },
    ].sort((x, y) => y.val - x.val);
    const high = scales.filter((s) => stenOf(s) >= 7), low = scales.filter((s) => stenOf(s) <= 4);
    const paras: string[] = [
      ...high.map((s) => `عامل ${s.key}: ${s.description?.split(" | ")[1] ?? ""} (تراز ${fa(stenOf(s))}).`),
      ...low.map((s) => `عامل ${s.key}: ${s.description?.split(" | ")[0] ?? ""} (تراز ${fa(stenOf(s))}).`),
    ];
    return {
      slug, cubeLabel: "شاخص برتر مرتبه دوم", cubeScore: `${fa(second[0].val)} / ۱۰`, cubeSub: second[0].name,
      badge: "نیم‌رخ ۱۶ عامل مرتبه اول و ۸ عامل مرتبه دوم (Sten 1-10)", badgeLevel: 1,
      headline: "تحلیل جامع تیپ شخصیتی و شغلی بر اساس مدل ۱۶PF کتل",
      overview: "نمرات خام شما به نمرات تراز استاندارد Sten (از ۱ تا ۱۰) تبدیل شد.",
      paragraphs: paras.length ? paras : ["نیم‌رخ شما در محدوده میانی عوامل قرار دارد (بدون قطب برجسته)."],
      rows: baseRows(a, (s) => {
        const sten = stenOf(s);
        return { norm: `Sten = ${fa(sten)} از ۱۰`, status: sten >= 7 ? "قطب بالا" : (sten <= 4 ? "قطب پایین" : "میانی") };
      }),
    };
  }

  // ---------------- MCMI-III ----------------
  if (slug === "mcmi-iii-175") {
    const brOf = (s: { key: string; score: number; max: number }) => {
      if (s.key === "X") return clamp(Math.round((t / 175) * 115), 0, 100);
      return clamp(Math.round((s.score / Math.max(1, s.max)) * 105), 0, 112);
    };
    const elevated = scales.filter((s) => !["X", "Y", "Z"].includes(s.key) && brOf(s) >= 75).sort((x, y) => brOf(y) - brOf(x));
    const top = elevated[0] ?? scales[3];
    const brTop = top ? brOf(top) : 0;
    return {
      slug, cubeLabel: "بالاترین شاخص نرخ پایه (BR)", cubeScore: fa(brTop), cubeSub: top?.title ?? "",
      badge: elevated.length > 0 ? `${fa(elevated.length)} مقیاس بالای نقطه برش ۷۵` : "نیم‌رخ بالینی متعادل (BR < ۷۵)",
      badgeLevel: brTop >= 85 ? 3 : (brTop >= 75 ? 2 : 0),
      headline: "تحلیل ۲۷ مقیاس چندمحوری بالینی میلون-۳ (MCMI-III)",
      overview: "در آزمون میلون، نقطه برش BR=۷۵ نشانه وجود صفت یا نشانه بالینی و BR=۸۵ نشانه برجستگی شدید بالینی است.",
      paragraphs: elevated.length
        ? elevated.map((s) => `مقیاس ${s.title} [BR = ${fa(brOf(s))}]: ${s.description ?? ""}`)
        : ["در هیچ یک از ۲۴ مقیاس بالینی نمره نرخ پایه بالای ۷۵ مشاهده نشد."],
      rows: baseRows(a, (s) => {
        const br = brOf(s);
        return { norm: `BR = ${fa(br)} (خام ${fa(s.score)})`, status: br >= 85 ? "برجسته بالینی" : (br >= 75 ? "وجود صفت" : "زیر نقطه برش") };
      }),
    };
  }

  // ---------------- MMPI-2 ----------------
  if (slug === "mmpi-sf-370") {
    const tOf = (s: { score: number; max: number }) => clamp(Math.round(38 + (s.score / Math.max(1, s.max)) * 48), 35, 95);
    const clinical = scales.slice(3).filter((s) => tOf(s) >= 65).sort((x, y) => tOf(y) - tOf(x));
    const code = clinical.length >= 2 ? `${clinical[0].key} - ${clinical[1].key}` : (clinical.length === 1 ? clinical[0].key : "نیم‌رخ بهنجار");
    return {
      slug, cubeLabel: "کد نیم‌رخ بالینی (T ≥ ۶۵)", cubeScore: code, cubeSub: `${fa(clinical.length)} مقیاس بالای نقطه برش ۶۵`,
      badge: `نقطه برش بالینی T ≥ ۶۵ | کد نیم‌رخ: ${code}`, badgeLevel: clinical.length >= 2 ? 2 : 0,
      headline: "تفسیر جامع ۳ مقیاس اعتبار و ۱۰ مقیاس بالینی MMPI-2",
      overview: "در آزمون چندوجهی شخصیت مینه‌سوتا (MMPI-2)، نمرات خام به تراز استاندارد T تبدیل می‌شوند.",
      paragraphs: [
        `اعتبارسنجی نیم‌رخ: L=${fa(tOf(scales[0]))}، F=${fa(tOf(scales[1]))}، K=${fa(tOf(scales[2]))}.`,
        ...clinical.map((s) => `مقیاس ${s.title} [T = ${fa(tOf(s))}]: ${s.description ?? ""}`),
      ],
      rows: baseRows(a, (s) => ({ norm: `T = ${fa(tOf(s))} (خام ${fa(s.score)})`, status: tOf(s) >= 65 ? "بالینی" : "محدوده بهنجار" })),
    };
  }

  // ---------------- ریون ----------------
  if (slug === "raven-rspm-60") {
    const iq = clamp(Math.round(62 + (t / 60) * 78), 65, 145);
    const percentile = clamp(Math.round((t / 60) * 98), 1, 99);
    let badge = "هوش بسیار برتر / تیزهوش (IQ ≥ ۱۳۰)", lvl: 0 | 1 | 2 | 3 = 0;
    let headline = "توانایی استدلال انتزاعی و هوش سیال بسیار بالا";
    let overview = `شما به ${fa(t)} ماتریس از ۶۰ ماتریس پاسخ صحیح داده‌اید. بهره هوشی معادل شما ${fa(iq)} (صدک ${fa(percentile)} هنجار بزرگسالان) است.`;
    if (iq >= 115 && iq < 130) { badge = "هوش بالاتر از متوسط / برتر (۱۱۵ تا ۱۲۹)"; headline = "قدرت تحلیل منطقی و الگویابی برتر"; overview = `با ${fa(t)} پاسخ صحیح و بهره هوشی ${fa(iq)}، عملکرد شما فراتر از میانگین جامعه است.`; }
    else if (iq >= 90 && iq < 115) { lvl = 1; badge = "هوش متوسط و بهنجار (۹۰ تا ۱۱۴)"; headline = "توانایی استدلال منطقی در محدوده طبیعی"; overview = `با ${fa(t)} پاسخ صحیح و بهره هوشی ${fa(iq)}، هوش سیال شما در سطح طبیعی جامعه قرار دارد.`; }
    else if (iq < 90) { lvl = 2; badge = "هوش پایین‌تر از میانگین (IQ < ۹۰)"; headline = "پیشنهاد تمرین‌های تقویت استدلال فضایی و توجه"; overview = `تعداد پاسخ‌های صحیح شما ${fa(t)} از ۶۰ (بهره هوشی ${fa(iq)}) است. خستگی یا شتاب‌زدگی در سری‌های D و E می‌تواند بر نمره اثر بگذارد.`; }
    return {
      slug, cubeLabel: "بهره هوشی (Raven IQ)", cubeScore: fa(iq), cubeSub: `${fa(t)} از ۶۰ صحیح • صدک ${fa(percentile)}`,
      badge, badgeLevel: lvl, headline, overview,
      paragraphs: [
        `آزمون ماتریس‌های پیشرونده ریون یکی از دقیق‌ترین ابزارهای سنجش عامل هوش عمومی (g) و استدلال قیاسی است. نمره خام کل شما ${fa(t)} از ۶۰ است که معادل بهره هوشی ${fa(iq)} است.`,
        "مقایسه سری‌های A و B (ادراک و تقارن ساده) با سری‌های C، D و E (استدلال ترکیبی پیچیده) پایداری تمرکز شما را در مسائل دشوار نشان می‌دهد.",
      ],
      rows: baseRows(a, (s) => ({ norm: `${fa(s.score)} از ۱۲ صحیح (${fa(s.percent)}٪)`, status: s.score >= 10 ? "عالی" : (s.score >= 7 ? "مطلوب" : "نیازمند تمرین") })),
    };
  }

  // ---------------- MBTI ----------------
  if (slug === "mbti-88") {
    const dims = [
      { key: "EI", left: "E", right: "I", lname: "برون‌گرایی", rname: "درون‌گرایی" },
      { key: "SN", left: "S", right: "N", lname: "حسی", rname: "شهودی" },
      { key: "TF", left: "T", right: "F", lname: "تفکری", rname: "احساسی" },
      { key: "JP", left: "J", right: "P", lname: "قضاوتی", rname: "ادراکی" },
    ];
    let code4 = "";
    const rows: ReportRow[] = [];
    for (const d of dims) {
      const s = row(d.key);
      const raw = s?.score ?? 0, mx = s?.max ?? 1;
      const leftPct = Math.round((raw / Math.max(1, mx)) * 100);
      const rightPct = 100 - leftPct;
      const winner = raw * 2 >= mx ? d.left : d.right;
      const winPct = Math.max(leftPct, rightPct);
      code4 += winner;
      rows.push({
        key: d.key, title: `${d.lname} (${d.left}) در برابر ${d.rname} (${d.right})`,
        score: `${fa(raw)} به ${fa(mx - raw)}`,
        norm: `غالب: ${winner === d.left ? d.lname : d.rname} (${fa(winPct)}٪)`,
        pct: winPct,
        status: winPct >= 70 ? "ترجیح بسیار شفاف" : (winPct >= 58 ? "ترجیح متوسط" : "متعادل / مرزی"),
        desc: s?.description ?? "",
      });
    }
    const info = MBTI_TYPES[code4] ?? MBTI_TYPES.INTJ;
    return {
      slug, cubeLabel: "کد تیپ شخصیتی MBTI شما", cubeScore: code4, cubeSub: info.title,
      badge: `تیپ شخصیتی: ${code4} — ${info.title}`, badgeLevel: 0,
      headline: `تحلیل چهار ترجیح بنیادین و مسیر شغلی تیپ ${code4}`,
      overview: info.text,
      paragraphs: [
        `بر اساس پاسخ‌های شما، تیپ شخصیتی ${code4} (${info.title}) شناسایی شد. ${info.text}`,
        `مشاغل همسو با تیپ ${code4}: ${info.jobs.join("، ")}`,
      ],
      jobs: info.jobs, rows,
    };
  }

  // ---------------- گاردنر ----------------
  if (slug === "gardner-mit-80") {
    const sorted = [...scales].sort((x, y) => y.score - x.score);
    const top2jobs = [...new Set([...(GARDNER_JOBS[sorted[0]?.key ?? ""] ?? []), ...(GARDNER_JOBS[sorted[1]?.key ?? ""] ?? [])])];
    return {
      slug, cubeLabel: "هوش برتر اول شما", cubeScore: `${fa(sorted[0]?.percent ?? 0)}٪`, cubeSub: (sorted[0]?.title ?? "").split("(")[0],
      badge: `سه هوش برتر: ۱) ${(sorted[0]?.title ?? "").split("(")[0]} ۲) ${(sorted[1]?.title ?? "").split("(")[0]} ۳) ${(sorted[2]?.title ?? "").split("(")[0]}`,
      badgeLevel: 0, headline: "نقشه استعدادهای هشت‌گانه هاوارد گاردنر و مسیرهای شغلی برتر",
      overview: `برجسته‌ترین استعدادهای شما به ترتیب «${sorted[0]?.title}» (${fa(sorted[0]?.score ?? 0)} از ۵۰)، «${sorted[1]?.title}» (${fa(sorted[1]?.score ?? 0)} از ۵۰) و «${sorted[2]?.title}» (${fa(sorted[2]?.score ?? 0)} از ۵۰) است.`,
      paragraphs: [
        `هوش اول — ${sorted[0]?.title}: ${sorted[0]?.description ?? ""}`,
        `هوش دوم — ${sorted[1]?.title}: ${sorted[1]?.description ?? ""}`,
        `مشاغل پیشنهادی متناسب با ترکیب هوش‌های برتر شما: ${top2jobs.join("، ")}`,
      ],
      jobs: top2jobs,
      rows: baseRows(a, (s) => ({ norm: `${fa(s.score)} از ۵۰ (${fa(s.percent)}٪)`, status: s.score >= 40 ? "هوش غالب و ممتاز" : (s.score >= 30 ? "توانمندی مطلوب" : "در حد معمول") })),
    };
  }

  // ---------------- هالند ----------------
  if (slug === "holland-hcq-60") {
    const sorted = [...scales].sort((x, y) => y.score - x.score);
    const hcode = `${sorted[0]?.key ?? ""}${sorted[1]?.key ?? ""}${sorted[2]?.key ?? ""}`;
    const jobs = [...new Set([...(HOLLAND_JOBS[sorted[0]?.key ?? ""] ?? []), ...(HOLLAND_JOBS[sorted[1]?.key ?? ""] ?? [])])];
    return {
      slug, cubeLabel: "کد سه‌حرفی هالند (RIASEC)", cubeScore: hcode,
      cubeSub: `${(sorted[0]?.title ?? "").split("(")[0]} • ${(sorted[1]?.title ?? "").split("(")[0]}`,
      badge: `کد رغبت شغلی شما: ${hcode}`, badgeLevel: 0,
      headline: "تحلیل شش‌ضلعی شخصیت شغلی هالند و پیشنهاد مشاغل همسو",
      overview: `سه رغبت شغلی برتر شما «${sorted[0]?.title}» (${fa(sorted[0]?.score ?? 0)}/۵۰)، «${sorted[1]?.title}» (${fa(sorted[1]?.score ?? 0)}/۵۰) و «${sorted[2]?.title}» (${fa(sorted[2]?.score ?? 0)}/۵۰) است که کد ${hcode} را تشکیل می‌دهد.`,
      paragraphs: [
        `تیپ اول (${sorted[0]?.title}): ${sorted[0]?.description ?? ""}`,
        `تیپ دوم (${sorted[1]?.title}): ${sorted[1]?.description ?? ""}`,
        `مشاغل و رشته‌های پیشنهادی برای کد ${hcode}: ${jobs.join("، ")}`,
      ],
      jobs,
      rows: baseRows(a, (s) => ({ norm: `${fa(s.score)} از ۵۰ (${fa(s.percent)}٪)`, status: s.score >= 38 ? "رغبت بسیار بالا" : (s.score >= 26 ? "رغبت متوسط" : "رغبت پایین") })),
    };
  }

  // ---------------- انریچ ----------------
  if (slug === "enrich-47") {
    const pct = Math.round(((t - 47) / 188) * 100);
    let badge = "رضایت زناشویی بسیار بالا (≥ ۱۸۵)", lvl: 0 | 1 | 2 | 3 = 0;
    let headline = "پیوند زناشویی مستحکم و رضایت‌بخش";
    let overview = `نمره کل شما در پرسشنامه انریچ ${fa(t)} از ۲۳۵ (${fa(pct)}٪) است که نشان‌دهنده رضایت و هماهنگی بسیار خوب است.`;
    if (t >= 145 && t < 185) { lvl = 1; badge = "رضایت زناشویی متوسط تا خوب (۱۴۵ تا ۱۸۴)"; headline = "رضایت کلی مطلوب با زمینه‌های قابل ارتقا"; overview = `نمره کل شما ${fa(t)} از ۲۳۵ (${fa(pct)}٪) است؛ تقویت مهارت‌های گفت‌وگو در حوزه‌های زیر ۶۰٪ سودمند است.`; }
    else if (t >= 105 && t < 145) { lvl = 2; badge = "نارضایتی نسبی / تعارض متوسط (۱۰۵ تا ۱۴۴)"; headline = "نیازمند گفت‌وگوی سازنده و مشاوره زوج‌درمانی"; overview = `نمره کل ${fa(t)} از ۲۳۵ (${fa(pct)}٪) نشان‌دهنده تنش در چند حوزه مهم است. مراجعه به زوج‌درمانگر توصیه می‌شود.`; }
    else if (t < 105) { lvl = 3; badge = "نارضایتی شدید زناشویی (< ۱۰۵)"; headline = "فشار و تعارض بالا در رابطه زناشویی"; overview = `نمره کل شما ${fa(t)} از ۲۳۵ (${fa(pct)}٪) است؛ جلسات تخصصی زوج‌درمانی اکیداً پیشنهاد می‌شود.`; }
    return {
      slug, cubeLabel: "نمره کل رضایت انریچ", cubeScore: fa(t), cubeSub: `از ۲۳۵ امتیاز (${fa(pct)}٪ رضایت)`,
      badge, badgeLevel: lvl, headline, overview,
      paragraphs: [
        "پرسشنامه ۴۷ سؤالی انریچ با کلید استاندارد ۱۷ گویه مستقیم و ۳۰ گویه معکوس محاسبه شد.",
        "بررسی حوزه‌های هشت‌گانه نشان می‌دهد کدام بخش‌های زندگی مشترک نقطه قوت رابطه شماست و کدام نیازمند گفت‌وگوی همدلانه یا مشاوره خانواده است.",
      ],
      rows: baseRows(a, (s) => ({ norm: `${fa(s.percent)}٪ (${fa(s.score)} از ${fa(s.max)})`, status: s.percent >= 70 ? "رضایت بالا" : (s.percent >= 45 ? "متوسط" : "نیازمند بهبود") })),
    };
  }

  // ---------------- MES-40 ----------------
  if (slug === "mes-40") {
    let badge = "انتظارات واقع‌گرایانه از ازدواج (۸۱ تا ۱۲۰)", lvl: 0 | 1 | 2 | 3 = 0;
    let headline = "نگرش متعادل، بالغانه و واقع‌بینانه نسبت به ازدواج";
    let overview = `نمره کل شما برابر ${fa(t)} از ۲۰۰ است که در بازه طلایی «انتظارات واقع‌گرایانه» قرار می‌گیرد.`;
    if (t <= 80) { lvl = 3; badge = "انتظارات بدبینانه از ازدواج (۴۰ تا ۸۰)"; headline = "نگرش بدبینانه یا همراه با تردید"; overview = `نمره کل شما ${fa(t)} از ۲۰۰ است؛ مشاوره پیش از ازدواج بسیار کمک‌کننده خواهد بود.`; }
    else if (t > 120) { lvl = 2; badge = "انتظارات ایده‌آل‌گرایانه از ازدواج (بالای ۱۲۰)"; headline = "انتظارات آرمانی و کمال‌گرایانه"; overview = `نمره کل شما ${fa(t)} از ۲۰۰ است؛ تعدیل انتظارات در مشاوره پیش از ازدواج از سرخوردگی‌های بعدی پیشگیری می‌کند.`; }
    return {
      slug, cubeLabel: "نمره کل مقیاس MES-40", cubeScore: fa(t), cubeSub: "از ۲۰۰ امتیاز (بازه‌های ۴۰-۸۰-۱۲۰-۲۰۰)",
      badge, badgeLevel: lvl, headline, overview,
      paragraphs: [
        "بر اساس راهنمای رسمی مقیاس انتظار از ازدواج جونز و نلسون (اعتبارسنجی ایران: نیلفروشان و همکاران)، نمرات ۴۰-۸۰ بدبینانه، ۸۱-۱۲۰ واقع‌گرایانه و بالای ۱۲۰ ایده‌آل‌گرایانه است.",
        `نمره کل شما ${fa(t)} به دست آمد که در طبقه «${badge}» جای می‌گیرد.`,
      ],
      rows: baseRows(a, (s) => ({ norm: `${fa(s.percent)}٪ (${fa(s.score)} از ${fa(s.max)})`, status: s.percent >= 70 ? "بالا" : (s.percent >= 45 ? "متعادل" : "پایین") })),
    };
  }

  // ---------------- نمای عمومی (سایر ابزارها) ----------------
  const tp = a.result_payload?.total;
  return {
    slug, cubeLabel: "نمره کل", cubeScore: fa(t), cubeSub: tp?.max ? `از ${fa(tp.max)} امتیاز` : "",
    badge: tp?.label ?? a.interpretation_label ?? "کارنامه", badgeLevel: 1,
    headline: "کارنامه آزمون", overview: tp?.guidance ?? a.interpretation_guidance ?? "",
    paragraphs: [tp?.guidance ?? ""].filter(Boolean),
    rows: baseRows(a, (s) => ({ norm: `${fa(s.percent)}٪`, status: s.level?.label ?? "" })),
  };
}

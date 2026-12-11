/**
 * فاز ۱۲۷ — ترجمهٔ کامل اسناد محتوایی سایت به انگلیسی/عربی/روسی.
 *
 * شکل هر سند با «typeof سند فارسی» مهار می‌شود تا اگر فیلدی جا بماند،
 * tsc خطا بدهد. برای فارسی، خودِ شیءهای زندهٔ ماژول‌ها استفاده می‌شوند
 * (see i18n.tsx → DOCS) تا ویرایشگر صفحات عمومی پنل ادمین روی فارسی
 * همچنان اثر بگذارد؛ سایر زبان‌ها از همین پیش‌فرض‌های ترجمه‌شده می‌خوانند.
 */
import type { texts } from "./texts";
import type { psycho } from "./psycho";
import type { payRules } from "./payRules";
import type { clinics } from "./clinics";
import type { specialist } from "./specialist";
import type { general } from "./texts";

// ─────────────────────────── English ───────────────────────────
export const textsEn: typeof texts = {
  brand: "Rose Doctor",
  brandSub: "Specialized counseling & psychotherapy clinic",
  topbar: "Online booking is live — track requests with your tracking code",
  nav: [
    { id: "services", label: "Services" },
    { id: "steps", label: "Booking steps" },
    { id: "counselors", label: "Counselors" },
    { id: "academy", label: "Academy" },
    { id: "about", label: "About us" },
    { id: "faq", label: "FAQ" },
    { id: "contact", label: "Contact" },
  ],
  hero: [
    {
      title: "Calm begins with a safe conversation",
      sub: "A judgment-free space is ready for you, so you can speak with ease and move forward on your path to recovery, step by step, backed by up-to-date psychological science.",
      cta: "Start your journey",
    },
    {
      title: "Evidence-based treatment with modern technology",
      sub: "From classic psychotherapy to neurofeedback and modern assistive tools; each client's protocol is designed on a scientific assessment tailored to their situation.",
      cta: "View services",
    },
    {
      title: "In person or online — your choice",
      sub: "If you cannot attend in person, sessions are held by phone or video with the same quality and confidentiality.",
      cta: "Book online",
    },
  ],
  heroChips: [
    { icon: "🔒", label: "Fully confidential file" },
    { icon: "🧾", label: "Track with a tracking code" },
    { icon: "🕒", label: "24/7 online booking" },
  ],
  servicesTitle: "Our specialized services",
  servicesSub: "From individual psychotherapy to assessment and assistive treatment tools — all in one place, under a specialized team.",
  services: [
    { title: "Individual psychotherapy", emoji: "🌿", desc: "Deep, regular work on the roots of your issues; from anxiety and depression to personality disorders, with scientific protocols and a clear treatment plan." },
    { title: "Couples therapy", emoji: "💞", desc: "Rebuilding intimacy, reshaping conversation patterns and managing conflict for a more stable, satisfying relationship." },
    { title: "Child & adolescent counseling", emoji: "🧩", desc: "Specialized assessment and intervention for developmental, academic and emotional challenges; close cooperation with parents all the way." },
    { title: "Family & premarital counseling", emoji: "🏡", desc: "Preparation for shared life, improving family relationships and managing crises within a structured framework." },
    { title: "Neurofeedback & brain mapping", emoji: "🌊", desc: "Non-drug self-regulation training of brain waves; a boost for focus, calm and better sleep quality." },
    { title: "Augmented-reality assisted therapy", emoji: "🥽", desc: "Using VR technology alongside the main treatment for gradual exposure and skill practice in a safe environment." },
    { title: "Online & phone counseling", emoji: "📱", desc: "The same quality of in-person sessions, from anywhere in the country; ideal for busy people and cities without specialized access." },
    { title: "Psychological tests", emoji: "📋", desc: "Official administration and interpretation of personality, clinical and ability tests by an assessment expert, with a written report." },
  ],
  featuresTitle: "Why Rose Doctor?",
  featuresSub: "Four principles form the backbone of our service quality.",
  features: [
    { icon: "🔬", title: "Scientific, evidence-based approach", desc: "Our treatment protocols are built on up-to-date research and reputable international guidelines; not taste, but knowledge." },
    { icon: "🛡️", title: "Absolute confidentiality", desc: "Your file is kept in a secure system and session content is never used outside the ethical and legal framework." },
    { icon: "🤝", title: "Company to the end of the path", desc: "Intake, counselor assignment, sessions and follow-up; an intake expert answers you at every stage." },
    { icon: "📶", title: "Accessible to everyone", desc: "Round-the-clock online booking, online and phone sessions, and a network of specialists with diverse orientations." },
  ],
  stepsTitle: "Booking path in four steps",
  stepsSub: "From choosing a service to the first session; everything is transparent and trackable.",
  steps: [
    { n: "1", title: "Choose service & counselor", desc: "Pick your desired service from the list and choose your companion among suitable counselors." },
    { n: "2", title: "Pick a time from the calendar", desc: "The calendar shows each counselor's free days and hours; reserve your preferred time." },
    { n: "3", title: "Verify your mobile number", desc: "A one-time code is sent to your number to confirm your identity and hold the appointment for you." },
    { n: "4", title: "Receive your tracking code", desc: "After submission you get a tracking code and session details are announced. Counseling requests are trackable the same way." },
  ],
  counselorsTitle: "Our counselors & psychotherapists",
  counselorsSub: "Select your province on the map to see its counselors, or browse the full list page by page.",
  academyTitle: "Rose Doctor Academy",
  academySub: "Education for the public and the professional community; from personal-growth courses to specialized psychotherapist workshops.",
  academy: [
    { tag: "Public", title: "Personal growth courses", desc: "Effective communication skills, managing everyday anxiety and better habits; short workshops for daily life." },
    { tag: "Professional", title: "Psychotherapist workshops", desc: "Training in treatment protocols under the supervision of experienced professors; for psychologists, counselors and students." },
    { tag: "Online", title: "Webinars & learning content", desc: "Online sessions with specialists and written learning packages available anytime." },
  ],
  articlesTitle: "Mental health magazine",
  articlesSub: "Short, practical pieces from our treatment team.",
  articles: [
    { tag: "Anxiety", title: "When worry becomes anxiety", desc: "What separates normal worry from clinical anxiety, and when should you seek specialized help?", read: "6 min read" },
    { tag: "Couples", title: "Five common patterns of high-tension couple conversations", desc: "The cycles that wear a relationship down, and the first step out of them.", read: "8 min read" },
    { tag: "Children", title: "The language of play — a window into a child's world", desc: "Why child therapists use play, and what role parents have?", read: "5 min read" },
  ],
  aboutTitle: "About Rose Doctor",
  about: [
    "Rose Doctor works to provide specialized, standard mental health services; a place where up-to-date psychological knowledge, respect for the client's dignity and complete confidentiality are the three pillars of our work.",
    "Our team consists of licensed psychologists and counselors delivering services within scientific and ethical frameworks. Intake, assessment, counselor assignment and follow-up are all recorded and managed in a secure system.",
    "Our belief is simple: mental health care must be accessible, transparent and trustworthy. That is why we have made the service path as simple as possible — from online booking to written treatment progress reports.",
  ],
  stats: [
    { n: "10+", label: "Years of team experience" },
    { n: "20+", label: "Licensed specialists" },
    { n: "5000+", label: "Therapy & counseling sessions" },
    { n: "98%", label: "Client satisfaction" },
  ],
  testimonialsTitle: "Our clients' stories",
  testimonialsSub: "A glimpse of your feedback and trust; our greatest motivation.",
  consultTitle: "Counseling request",
  consultSub: "Fill in the form below; intake experts will call you at the earliest opportunity and give you the request's tracking code.",
  topics: ["Individual counseling", "Couples therapy", "Child & adolescent counseling", "Group therapy", "Neurofeedback", "Other"],
  slots: ["Morning", "Evening", "Any time"],
  faqTitle: "Frequently asked questions",
  faqSub: "If your question is not answered here, ask it through the counseling request form.",
  faq: [
    { q: "How does the first session go?", a: "In the first session the counselor gets to know you, clarifies your issue and goal, and offers an initial treatment map. The first session is not a place for judgment; only listening and clarification." },
    { q: "Does my information stay confidential?", a: "Yes. Your file is kept in a secure system and session content is never published or used, except for rare cases defined by law and professional ethics." },
    { q: "Are online sessions as effective as in-person ones?", a: "For many issues, online sessions are nearly as effective as in-person ones. Your counselor will assess which format suits your situation in the first session." },
    { q: "How do I cancel or move my appointment?", a: "You can change the time until a certain point before the session; just call the intake desk or follow your request via the tracking code." },
    { q: "How are session fees calculated?", a: "Fees vary by service type and the counselor's orientation. The intake expert will transparently announce all details before the first session." },
  ],
  ctaBand: {
    title: "Take the first step today",
    sub: "The first call is the beginning of change. Our intake team is ready to answer you.",
    button: "Request counseling",
  },
  appDownload: {
    label: "Mobile app",
    title: "Rose Doctor, always in your pocket",
    sub: "The Android version of the system; fully online and connected to this very website — all information is read live from the server.",
    points: [
      "Map of Rose Doctor clinics with full branch details",
      "Browse counselors and book appointments online",
      "Online chat and instant notifications on your phone",
      "Direct installation, no app stores needed",
    ],
    download: "Download installer (APK) directly",
    qrHint: "Point your phone camera at the code",
    qrSub: "Or tap “Download directly” to get the installer",
    installNote: "After downloading, if you see an “unknown source” message, allow installation — the file is downloaded directly from our own server. Compatible with Android 7 and above; version 1.0.0 (about 34 KB).",
  },
  footer: {
    phone: "۰۲۱-۰۰۰۰۰۰۰۰",
    address: "Clinic address — editable in texts.ts",
    hours: "Saturday to Thursday, 9 to 18",
  },
};

export const psychoEn: typeof psycho = {
  title: "Psychotherapy",
  intro:
    "Psychotherapy is a deep and impactful process that helps people gain a clear perspective when facing life's challenges — major changes, everyday stress, interpersonal problems and important decisions. These sessions are a chance to work at a deeper level, examine the roots of problems and find lasting solutions to improve quality of life. Psychotherapy is usually a long-term path in which a person learns to analyze their own attitudes, feelings and behaviors and to create positive change in their life.",
  treatments: [
    {
      title: "Individual therapy",
      img: "/assets/ravankar/rk-individual.jpg",
      text: "If you are dealing with stress, anxiety, depression, obsessive-compulsive problems or issues like low self-confidence, individual therapy sessions can help you. In these sessions the psychologist collaborates with you to understand yourself better and learn ways to manage problems and improve your quality of life. They can raise self-awareness, strengthen coping skills and improve your mental health.",
    },
    {
      title: "Group therapy",
      img: "/assets/ravankar/rk-group.jpg",
      text: "Some challenges are easier to manage when we talk about them alongside others. Group therapy gives you the chance to share experiences with people in similar situations and benefit from the group's support. This method is very useful for building communication skills, reducing loneliness and improving self-esteem.",
    },
    {
      title: "Couples therapy",
      img: "/assets/ravankar/rk-couple.jpg",
      text: "Emotional relationships always bring their own challenges, and sometimes we need a specialist to guide us toward better communication and conflict resolution. We help you communicate more effectively with your partner, clear up misunderstandings and bring your relationship to a healthier, more stable level.",
    },
    {
      title: "Child & adolescent therapy",
      img: "/assets/ravankar/rk-child.jpg",
      text: "Children and adolescents can also face anxiety, depression, behavioral problems or learning disorders. In a friendly, age-appropriate environment we help them understand their emotions better and learn the skills needed to manage life's challenges. Interventions include play therapy, speech therapy and social-interaction-based methods.",
    },
    {
      title: "Neurofeedback & brain-mapping therapy",
      img: "/assets/ravankar/rk-neuro.jpg",
      text: "If you are looking for a modern, scientific way to improve brain performance and manage disorders such as ADHD, anxiety and concentration problems, neurofeedback can be a good option. By recording and analyzing brain activity, it helps you improve your mental patterns and raise your cognitive performance.",
    },
    {
      title: "Augmented reality (VR) based therapy",
      img: "/assets/ravankar/rk-vr.jpg",
      text: "We use augmented-reality technology to improve cognitive performance, increase focus, enhance memory and reduce stress. Through interactive exercises and simulated environments, this method helps your brain improve its cognitive and processing skills.",
    },
  ],
  whyTitle: "Why use our psychotherapy services?",
  whyUs: [
    { icon: "/assets/ravankar/rk-why-1.png", text: "Professional, experienced psychotherapists with scientific, proven approaches" },
    { icon: "/assets/ravankar/rk-why-2.png", text: "A safe, supportive space for in-depth exploration of personal problems" },
    { icon: "/assets/ravankar/rk-why-3.png", text: "Modern methods such as neurofeedback and augmented reality (VR)" },
    { icon: "/assets/ravankar/rk-why-4.png", text: "Sessions tailored to individual, group and family needs" },
    { icon: "/assets/ravankar/rk-why-5.png", text: "Help with self-understanding and strengthening emotion-management skills" },
    { icon: "/assets/ravankar/rk-why-6.png", text: "Improving quality of life through positive, lasting change" },
  ],
};

export const payRulesEn: typeof payRules = {
  title: "Payment & refund rules",
  subtitle: "Rose Counseling Center — last revised: Aban 1404 | Using the online booking service means accepting these rules.",
  summaryTitle: "Key summary",
  summary: "An appointment is confirmed only by a successful online payment through the secure ZarinPal gateway; cancellation more than 24 hours ahead = full refund, less than 24 hours = 50% refund, no-show without notice = no refund; cancellation by the center is always = full refund. Confirmed amounts are returned to your card/account within at most 72 business hours.",
  sections: [
    {
      icon: "🧾",
      title: "1. General payment principles",
      items: [
        "The fee for each service is shown transparently on the booking page before payment and is charged after your confirmation; there are no hidden charges.",
        "Online payment is made through the secure ZarinPal gateway with cards of the SHETAB network.",
        "After a successful payment your appointment becomes “confirmed” and that time is no longer available to other clients.",
        "The booking tracking code is shown on the result page immediately after payment; keep it for future follow-ups.",
      ],
    },
    {
      icon: "🔒",
      title: "2. Payment security",
      items: [
        "The whole payment process runs on an encrypted HTTPS channel and your bank card details are entered directly in the bank gateway (ZarinPal); this data is never stored or displayed in our system.",
        "Final confirmation of every payment happens on our server side; automatic return from the gateway alone is not conclusive and failed payments are never confirmed.",
        "Every transaction has a unique ID and a repeated payment with the same ID has no effect; double charges are therefore impossible.",
      ],
    },
    {
      icon: "✅",
      title: "3. Refund terms (cancellation by the client)",
      items: [
        "Cancellation more than 24 hours before the scheduled time: the full amount is refunded.",
        "Cancellation less than 24 hours before the scheduled time: 50% of the amount is refunded.",
        "No-show at the scheduled time without prior coordination: no refund is possible.",
        "For rescheduling (moving the appointment) at least 24 hours ahead, the amount is transferred to the new appointment at no charge.",
      ],
    },
    {
      icon: "🏥",
      title: "4. Cancellation by the center",
      items: [
        "If your appointment is cancelled by the center for any reason (such as counselor illness or an emergency), the paid amount is refunded in full with no deduction, or transferred to a replacement appointment if you prefer.",
        "In that case the intake desk coordinates everything; no follow-up is needed from you.",
      ],
    },
    {
      icon: "⏱",
      title: "5. How and when refunds happen",
      items: [
        "Refund requests must be registered by phone through the intake desk or by message to the center's official number, and must include the booking tracking code.",
        "Confirmed refund amounts return to your account/card within at most 72 business hours via the same gateway (ZarinPal); depending on your card's issuing bank the deposit may take 1–3 business days.",
        "If an amount was deducted during a failed payment, the bank releases it automatically within at most 72 hours; if it takes longer, call the intake desk.",
      ],
    },
    {
      icon: "💳",
      title: "6. Failed payments",
      items: [
        "If the payment stops with an error message in the gateway, your appointment is not confirmed and you can try again.",
        "If a booking was registered with a “gateway connection failed” message, your appointment is kept in “awaiting payment” status; call the intake desk to confirm it or complete the payment again.",
      ],
    },
    {
      icon: "📄",
      title: "7. Invoice & receipt",
      items: [
        "After every successful payment an official invoice with a unique number is issued in the system and recorded in your file.",
        "The gateway's bank receipt is also available at that moment from ZarinPal.",
      ],
    },
  ],
  contactTitle: "☎ Questions or refund requests",
  contact: "For any financial question, refund request or rescheduling, call the center's intake desk during office hours; our colleagues reply within at most one business day. Contact details are at the bottom of this page (the “Contact us” section).",
  footnote: "These rules do not replace verbal agreements; in special cases (organizational contracts, group sessions) the agreed written terms apply.",
};

export const clinicsEn: typeof clinics = {
  title: "Rose Company clinic network",
  subtitle: "Click each province's marker to see the clinic's full details and its counselors.",
  cardTitleTemplate: "Rose Clinic — {province}",
  counselorsTitle: "Counselors of this clinic",
  counselorsEmpty: "No counselor is registered for this clinic yet.",
  bookBtn: "Book appointment",
  bookNote: "The “Book appointment” button is active only for counselors with a valid license; to coordinate with other counselors contact the clinic directly.",
  pickTitle: "Choose a clinic",
  pickHint: "Click a marker on the map or a province name in the list; the clinic's full details and counselors appear right here.",
  bookingCta: "Book online",
  errorText: "Error loading clinics",
};

export const specialistEn: typeof specialist = {
  bookBtn: "Book appointment",
  bookingTitle: "Choose time & service",
  infoStepTitle: "Your information",
  stepDay: "1. Choose a day",
  stepTime: "2. Choose a time",
  stepService: "3. Desired service",
  serviceLabel: "Choose service",
  noSlots: "There is no free appointment for this counselor right now.",
  noServices: "The service list could not be loaded.",
  pickHint: "First pick a day and time, then the service",
  continueBtn: "Continue & pay online",
  redirectingTitle: "Redirecting to the payment gateway…",
  redirectingSub: "After completing the payment you return to the booking result page.",
  reviewsTitle: "User reviews",
  reviewsEmpty: "No review has been recorded for this counselor yet; be the first.",
  reviewsLoadError: "Reviews could not be loaded.",
  reviewFormTitle: "Your review & rating",
  reviewFormIntro: "Only users with a paid booking can post a review; after a successful payment the dedicated review link activates on the result page — no manual code needed.",
  reviewSubmitBtn: "Submit review",
  payRulesLink: "Payment & refund rules",
  payNote: "Payment is made through the secure ZarinPal gateway; after a successful payment your appointment is confirmed.",
  notFoundTitle: "Counselor not found or inactive",
  notFoundBtn: "Back to counselors list",
};

export const generalEn: typeof general = {
  brand: textsEn.brand,
  brandSub: textsEn.brandSub,
  topbar: textsEn.topbar,
  phone: textsEn.footer.phone,
  email: "info@rosedoctor.ir",
  address: textsEn.footer.address,
  hours: textsEn.footer.hours,
  instagram: "",
  telegram: "",
  whatsapp: "",
  footerNote: "Designed for your calm 🌿",
};

// ─────────────────────────── Arabic ───────────────────────────
export const textsAr: typeof texts = {
  brand: "روز دكتور",
  brandSub: "عيادة متخصصة في الاستشارة والعلاج النفسي",
  topbar: "الحجز الإلكتروني مفعّل — تتبّع الطلبات برمز المتابعة",
  nav: [
    { id: "services", label: "الخدمات" },
    { id: "steps", label: "خطوات الحجز" },
    { id: "counselors", label: "المستشارون" },
    { id: "academy", label: "الأكاديمية" },
    { id: "about", label: "من نحن" },
    { id: "faq", label: "الأسئلة المتكررة" },
    { id: "contact", label: "التواصل" },
  ],
  hero: [
    {
      title: "الهدوء يبدأ بحوار آمن",
      sub: "جهّزنا لك مساحة بلا أحكام لتحكي بارتياح وتتقدم في طريق تعافيك خطوة بخطوة، مستندًا إلى أحدث علوم علم النفس.",
      cta: "ابدأ رحلتك",
    },
    {
      title: "علاج مبني على الأدلة مع تقنيات حديثة",
      sub: "من العلاج النفسي الكلاسيكي إلى التغذية العصبية والأدوات المساعدة الحديثة؛ يُصمَّم بروتوكول كل مراجع وفق تقييم علمي يناسب حالته.",
      cta: "استعرض الخدمات",
    },
    {
      title: "حضوريًا أو إلكترونيًا — الاختيار لك",
      sub: "إن لم تستطع الحضور شخصيًا، تُعقد الجلسات هاتفيًا أو بالفيديو بالجودة والسرية نفسيهما.",
      cta: "احجز إلكترونيًا",
    },
  ],
  heroChips: [
    { icon: "🔒", label: "ملف سري تمامًا" },
    { icon: "🧾", label: "تتبّع برمز المتابعة" },
    { icon: "🕒", label: "حجز إلكتروني ٢٤ ساعة" },
  ],
  servicesTitle: "خدماتنا المتخصصة",
  servicesSub: "من العلاج النفسي الفردي إلى أدوات التقييم والعلاج المساعد — كلها في مكان واحد تحت إشراف فريق متخصص.",
  services: [
    { title: "العلاج النفسي الفردي", emoji: "🌿", desc: "عمل عميق ومنتظم على جذور المشكلات؛ من القلق والاكتئاب إلى اضطرابات الشخصية، ببروتوكولات علمية وخطة علاج واضحة." },
    { title: "علاج الأزواج", emoji: "💞", desc: "إعادة بناء الألفة، تصحيح نمط الحوار وإدارة الخلاف لعلاقة أكثر استقرارًا ورضا." },
    { title: "استشارة الأطفال والمراهقين", emoji: "🧩", desc: "تقييم وتدخل متخصص لتحديات النمو والدراسة والمشاعر؛ مع مصافحة وثيقة للوالدين طوال المسير." },
    { title: "الاستشارة الأسرية وما قبل الزواج", emoji: "🏡", desc: "الاستعداد للحياة الزوجية، تحسين العلاقات الأسرية وإدارة الأزمات بإطار منهجي." },
    { title: "التغذية العصبية وخريطة الدماغ", emoji: "🌊", desc: "تدريب ذاتي على تنظيم أمواج الدماغ بأسلوب غير دوائي؛ مساعد للتركيز والهدوء وجودة نوم أفضل." },
    { title: "العلاج المساعد بالواقع المعزز", emoji: "🥽", desc: "توظيف تقنية الواقع الافتراضي بجانب العلاج الأساسي للتعرض التدريجي والتدريب على المهارات في بيئة آمنة." },
    { title: "الاستشارة الإلكترونية والهاتفية", emoji: "📱", desc: "جودة الجلسات الحضورية نفسها من أي مكان في البلد؛ مناسبة لمن لهم انشغال وللمدن التي تفتقر للخدمات المتخصصة." },
    { title: "الاختبارات النفسية", emoji: "📋", desc: "إجراء رسمي وتفسير اختبارات الشخصية والسريرية والقدرات بواسطة خبير تقييم مع تقرير مكتوب." },
  ],
  featuresTitle: "لماذا روز دكتور؟",
  featuresSub: "أربعة مبادئ تشكل عمود جودة خدماتنا.",
  features: [
    { icon: "🔬", title: "منهج علمي مبني على الأدلة", desc: "بروتوكولات العلاج عندنا مبنية على أحدث الأبحاث والدليل الدولية الموثوقة؛ لا هوى، بل معرفة." },
    { icon: "🛡️", title: "سرية مطلقة", desc: "يُحفظ ملفك في نظام آمن ولا يُستخدم محتوى الجلسات أبدًا خارج الإطار الأخلاقي والقانوني." },
    { icon: "🤝", title: "مرافقة حتى نهاية المسير", desc: "القبول، تعيين المستشار، الجلسات والمتابعة؛ خبير قبول يجيبك في كل المراحل." },
    { icon: "📶", title: "إتاحة للجميع", desc: "حجز إلكتروني ليل نهاري، جلسات إلكترونية وهاتفية، وشبكة من المتخصصين باتجاهات متنوعة." },
  ],
  stepsTitle: "مسار الحجز في أربع خطوات",
  stepsSub: "من اختيار الخدمة إلى الجلسة الأولى؛ كل شيء شفاف وقابل للتتبع.",
  steps: [
    { n: "١", title: "اختيار الخدمة والمستشار", desc: "اختر الخدمة المطلوبة من القائمة وانتظر رفيقك من بين المستشارين المناسبين." },
    { n: "٢", title: "اختيار الوقت من التقويم", desc: "يعرض التقويم أيام وساعات كل مستشار الفارغة؛ احجز الوقت الذي تريده." },
    { n: "٣", title: "تأكيد رقم الهاتف", desc: "يُرسل رمز لمرة واحدة إلى رقمك لقطعية هويتك وحجز الموعد لك." },
    { n: "٤", title: "استلام رمز المتابعة", desc: "بعد التسجيل تحصل على رمز متابعة وتُعلن تفاصيل الجلسة. طلبات الاستشارة قابلة للتتبع بنفس الطريقة." },
  ],
  counselorsTitle: "مستشارونا ومعالجونا",
  counselorsSub: "اختر محافظتك على الخريطة لرؤية مستشاريها، أو تصفح القائمة الكاملة صفحة بصفحة.",
  academyTitle: "أكاديمية روز دكتور",
  academySub: "تعليم لعامة الناس وللمجتمع المهني؛ من دورات النمو الفردي إلى ورشات المعالجين المتخصصة.",
  academy: [
    { tag: "عام", title: "دورات النمو الفردي", desc: "مهارات التواصل الفعّال، إدارة القلق اليومي وتحسين العادات؛ ورشات قصيرة للحياة اليومية." },
    { tag: "تخصصي", title: "ورشات المعالجين النفسيين", desc: "تدريب على بروتوكولات العلاج بإشراف أساتذة مجرب؛ لعلماء النفس والمستشارين وطلاب هذا المجال." },
    { tag: "إلكتروني", title: "الندوات والمحتوى التعليمي", desc: "لقاءات إلكترونية مع المتخصصين وحزم تعليمية مكتوبة متاحة في أي وقت." },
  ],
  articlesTitle: "مجلة الصحة النفسية",
  articlesSub: "كتابات قصيرة وعملية من فريق العلاج عندنا.",
  articles: [
    { tag: "القلق", title: "حين يصبح القلق اضطرابًا", desc: "ما الفرق بين القلق الطبيعي والاضطراب السريري، ومتى نطلب المساعدة المتخصصة؟", read: "٦ دقائق قراءة" },
    { tag: "الأزواج", title: "خمسة أنماط شائعة للحوارات المتوترة بين الزوجين", desc: "دورات ترهق العلاقة والخطوة الأولى للخروج منها.", read: "٨ دقائق قراءة" },
    { tag: "الأطفال", title: "لغة اللعب، نافذة عالم الطفل", desc: "لماذا يستعمل معالجو الأطفال اللعب، وما دور الوالدين؟", read: "٥ دقائق قراءة" },
  ],
  aboutTitle: "عن روز دكتور",
  about: [
    "يعمل روز دكتور لتقديم خدمات متخصصة وموحدة للصحة النفسية؛ مجموعة يكون فيها علم النفس الحديث واحترام كرامة المراجع والسرية التامة ثلاثية العمل الأساسية عندنا.",
    "يتكون فريقنا من علماء نفس ومستشارين مرخصين يقدمون الخدمات ضمن أطر علمية وأخلاقية. القبول والتقييم وتعيين المستشار والمتابعة، كلها تُسجل وتُدار في نظام آمن.",
    "إيماننا بسيط: رعاية الصحة النفسية يجب أن تكون متاحة وشفافة وموثوقة. لهذا جعلنا مسار الخدمات أبسط ما يمكن — من الحجز الإلكتروني إلى التقرير المكتوب لتقدم العلاج.",
  ],
  stats: [
    { n: "+١٠", label: "سنة خبرة لفريق العلاج" },
    { n: "+٢٠", label: "متخصص مرخص" },
    { n: "+٥٠٠٠", label: "جلسة علاج واستشارة" },
    { n: "٪٩٨", label: "رضا المراجعين" },
  ],
  testimonialsTitle: "روايات مراجعينا",
  testimonialsSub: "لمحة من ملاحظاتك وثقتك؛ أكبر دافع عندنا.",
  consultTitle: "طلب استشارة",
  consultSub: "املأ النموذج التالي؛ يتصل بك خبراء القبول في أقرب فرصة وتحصل على رمز متابعة الطلب.",
  topics: ["استشارة فردية", "علاج الأزواج", "استشارة طفل ومراهق", "علاج جماعي", "التغذية العصبية", "أخرى"],
  slots: ["الصباح", "المساء", "أي وقت"],
  faqTitle: "الأسئلة المتكررة",
  faqSub: "إن لم يكن جواب سؤالك هنا، اسأله عبر نموذج طلب الاستشارة.",
  faq: [
    { q: "كيف تسير الجلسة الأولى؟", a: "في الجلسة الأولى يتعرف بك المستشار، ويوضح مشكلتك وهدفك، ويقدم خريطة علاج أولية. الجلسة الأولى ليست مكانًا للأحكام؛ فقط إنصات وتوضيح." },
    { q: "هل تبقى معلوماتي سرية؟", a: "نعم. يُحفظ ملفك في نظام آمن ولا يُنشر محتوى الجلسات ولا يُستخدم في أي مكان إلا في الاستثناءات النادرة المنصوص عليها في القانون وأخلاقيات المهنة." },
    { q: "هل للجلسة الإلكترونية فعالية الجلسة الحضورية؟", a: "لمسائل كثيرة، للجلسات الإلكترونية فعالية قريبة من الحضورية. يقيّم المستشار في الجلسة الأولى أي صيغة تناسب حالتك." },
    { q: "كيف ألغي أو أغير موعدي؟", a: "حتى وقت محدد قبل الجلسة يمكن تغيير الوقت؛ اتصل بالقبول فقط أو تتبع طلبك برمز المتابعة." },
    { q: "كيف تُحسب تكاليف الجلسات؟", a: "تختلف التكلفة حسب نوع الخدمة واتجاه المستشار. يعلن خبير القبول بكل شفافية كل التفاصيل قبل الجلسة الأولى." },
  ],
  ctaBand: {
    title: "خذ الخطوة الأولى اليوم",
    sub: "المكالمة الأولى بداية التغيير. فريق القبول عندنا جاهز للإجابة.",
    button: "اطلب استشارة",
  },
  appDownload: {
    label: "تطبيق الهاتف",
    title: "روز دكتور دائمًا في جيبك",
    sub: "نسخة أندرويد من النظام؛ إلكترونية تمامًا ومتصلة بهذا الموقع نفسه — كل المعلومات تُقرأ مباشرة من الخادم.",
    points: [
      "خريطة عيادات روز دكتور بتفاصيل كاملة لكل فرع",
      "تصفح المستشارين وحجز المواعيد إلكترونيًا",
      "محادثة إلكترونية وإشعارات فورية على الهاتف",
      "تثبيت مباشر دون حاجة لمتاجر التطبيقات",
    ],
    download: "تنزيل ملف التثبيت (APK) مباشرة",
    qrHint: "وجّه كاميرا الهاتف إلى الرمز",
    qrSub: "أو انقر «تنزيل مباشرة» للحصول على ملف التثبيت",
    installNote: "بعد التنزيل، إن رأيت رسالة «مصدر غير معروف» اسمح بالتثبيت — يُنزَّل الملف مباشرة من خادم النظام نفسه. متوافق مع أندرويد ٧ وما فوق؛ النسخة ١.٠.٠ (نحو ٣٤ كيلوبايت).",
  },
  footer: {
    phone: "۰۲۱-۰۰۰۰۰۰۰۰",
    address: "عنوان العيادة — قابل للتعديل في texts.ts",
    hours: "السبت إلى الخميس، ٩ إلى ١٨",
  },
};

export const psychoAr: typeof psycho = {
  title: "العلاج النفسي",
  intro: "العلاج النفسي عملية عميقة وفعّالة تساعد الأشخاص على إيجاد رؤية واضحة عند مواجهة تحديات الحياة، من التغييرات الكبيرة إلى ضغوط اليوم العادي والمشكلات بين الأشخاص والقرارات المصيرية. هذه الجلسات فرصة للعمل على مستوى أعمق، وفحص جذور المشكلات، وإيجاد حلول مستدامة لتحسين جودة الحياة. يُسلك العلاج النفسي عادة على المدى الطويل، ويتعلم الفرد فيه كيف يحلل اتجاهاته ومشاعره وسلوكه ويحدث تغييرات إيجابية في حياته.",
  treatments: [
    {
      title: "العلاج الفردي",
      img: "/assets/ravankar/rk-individual.jpg",
      text: "إن كنت تعاني من الضغط أو القلق أو الاكتئاب أو الوسواس أو مشكلات كنقص الثقة بالنفس، فيمكن لجلسات العلاج الفردي أن تساعدك. يتعاون معك عالم النفس فيها لتفهم نفسك أفضل وتتعلم طرقًا لإدارة المشكلات وتحسين جودة حياتك، وتساهم في رفع الوعي الذاتي وتعزيز مهارات المواجهة وتحسين صحتك النفسية.",
    },
    {
      title: "العلاج الجماعي",
      img: "/assets/ravankar/rk-group.jpg",
      text: "تسهل إدارة بعض التحديات حين نحاورها بين أشخاص آخرين. تمنحك جلسات العلاج الجماعي فرصة مشاركة التجارب مع أشخاص في حالات مشابهة والاستفادة من دعم المجموعة، وهي مفيدة جدًا لتنمية مهارات التواصل وتقليل الشعور بالوحدة وتحسين تقدير الذات.",
    },
    {
      title: "علاج الأزواج",
      img: "/assets/ravankar/rk-couple.jpg",
      text: "للعلاقات العاطفية تحدياتها دائمًا، وقد نحتاج أحيانًا إلى متخصص يرشدنا نحو تحسين التواصل وحل الخلافات. نساعدك على تواصل أكثر فعالية مع شريكك، ورفع سوء الفهم، ووصول علاقتكما إلى مستوى أكثر صحة واستقرارًا.",
    },
    {
      title: "علاج الطفل والمراهق",
      img: "/assets/ravankar/rk-child.jpg",
      text: "قد يواجه الأطفال والمراهقون أيضًا القلق والاكتئاب والمشكلات السلوكية أو صعوبات التعلم. نساعدهم في بيئة ودية مناسبة لأعمارهم على فهم مشاعرهم أفضل وتعلم مهارات مواجهة تحديات الحياة، وتشمل التدخلات العلاج باللعب وعلاج النطق والأساليب المبنية على التفاعل الاجتماعي.",
    },
    {
      title: "العلاج بالتغذية العصبية وخريطة الدماغ",
      img: "/assets/ravankar/rk-neuro.jpg",
      text: "إن كنت تبحث عن طريقة حديثة وعلمية لتحسين أداء الدماغ وإدارة اضطرابات مثل فرط الحركة والقلق ومشكلات التركيز، فالتغذية العصبية خيار مناسب. بتسجيل النشاط الدماغي وتحليله تساعدك على تحسين أنماطك الذهنية ورفع أدائك المعرفي.",
    },
    {
      title: "العلاجات المبنية على الواقع المعزز (VR)",
      img: "/assets/ravankar/rk-vr.jpg",
      text: "نستخدم تقنية الواقع المعزز لتحسين الأداء المعرفي ورفع التركيز وتحسين الذاكرة وتخفيض الضغط. تساعد هذه الطريقة دماغك، عبر تمارين تفاعلية وبيئات محاكاة، على تحسين مهاراته المعرفية والمعالجية.",
    },
  ],
  whyTitle: "لماذا تستخدم خدمات العلاج النفسي عندنا؟",
  whyUs: [
    { icon: "/assets/ravankar/rk-why-1.png", text: "معالجون نفسيون محترفون مجربون بمناهج علمية مثبتة" },
    { icon: "/assets/ravankar/rk-why-2.png", text: "مساحة آمنة وداعمة لفحص المشكلات الشخصية بعمق" },
    { icon: "/assets/ravankar/rk-why-3.png", text: "استخدام أساليب حديثة كالتغذية العصبية والواقع المعزز (VR)" },
    { icon: "/assets/ravankar/rk-why-4.png", text: "جلسات تناسب الاحتياجات الفردية والجماعية والأسرية" },
    { icon: "/assets/ravankar/rk-why-5.png", text: "مساعدة على فهم الذات أفضل وتقوية مهارات إدارة المشاعر" },
    { icon: "/assets/ravankar/rk-why-6.png", text: "تحسين جودة الحياة عبر تغييرات إيجابية مستدامة" },
  ],
};

export const payRulesAr: typeof payRules = {
  title: "قواعد الدفع واسترداد المبالغ",
  subtitle: "مركز روز للاستشارة — آخر مراجعة: آبان ١٤٠٤ | استخدام خدمة الحجز الإلكتروني يعني قبول هذه القواعد.",
  summaryTitle: "الملخص المهم",
  summary: "لا تُقطع الموعد إلا بدفع إلكتروني ناجح عبر بوابة زرين بال الآمنة؛ الإلغاء قبل أكثر من ٢٤ ساعة = استرداد كامل، أقل من ٢٤ ساعة = استرداد ٥٠٪، عدم الحضور دون إشعار = بلا استرداد؛ الإلغاء من المركز دائمًا = استرداد كامل. تعود المبالغ المؤكدة إلى بطاقتك/حسابك بحد أقصى ٧٢ ساعة عمل.",
  sections: [
    {
      icon: "🧾",
      title: "١. المبادئ العامة للدفع",
      items: [
        "يُعرض مبلغ كل خدمة بشفافية في صفحة الحجز قبل الدفع ويُدفع بعد تأكيدك؛ لا توجد أي رسوم خفية.",
        "يتم الدفع الإلكتروني عبر بوابة زرين بال الآمنة وببطاقات شبكة شتاب.",
        "بعد نجاح الدفع يصبح موعدك «قطعيًا» ويخرج ذلك الوقت من متناول المراجعين الآخرين.",
        "يُعرض رمز تتبع الحجز فورًا بعد الدفع في صفحة النتيجة؛ احتفظ به للمتابعات اللاحقة.",
      ],
    },
    {
      icon: "🔒",
      title: "٢. أمان الدفع",
      items: [
        "تجري عملية الدفع كاملة عبر قناة HTTPS مشفرة وتُدخل بيانات بطاقتك البنكية مباشرة في بوابة البنك (زرين بال)؛ لا تُحفظ هذه البيانات ولا تُعرض في نظامنا أبدًا.",
        "يتم التأكيد النهائي لكل دفع على خادم نظامنا؛ العودة الآلية من البوابة وحدها ليست ملاك قطعية ولا تُقطع المدفوعات الفاشلة.",
        "لكل معاملة معرّف فريد والدفع المكرر بالمعرف نفسه بلا أثر؛ لذا لا يوجد احتمال خصم مبلغ مضاعف.",
      ],
    },
    {
      icon: "✅",
      title: "٣. شروط الاسترداد (الإلغاء من المراجع)",
      items: [
        "إلغاء الموعد قبل أكثر من ٢٤ ساعة من الوقت المحدد: يُسترد المبلغ كاملًا.",
        "إلغاء الموعد قبل أقل من ٢٤ ساعة: يُسترد ٥٠٪ من المبلغ.",
        "عدم الحضور في الوقت المحدد دون تنسيق مسبق: لا يمكن استرداد المبلغ.",
        "عند طلب تغيير الوقت (نقل الموعد) ٢٤ ساعة قبلًا على الأقل، يُنقل المبلغ إلى الموعد الجديد دون أي خصم.",
      ],
    },
    {
      icon: "🏥",
      title: "٤. الإلغاء من المركز",
      items: [
        "إن أُلغي موعدك من المركز لأي سبب (كمرض المستشار أو حالة طارئة)، يُسترد المبلغ المدفوع كاملًا دون أي خصم، أو يُنقل إلى موعد بديل إن رغبت.",
        "يقوم القبول بكل التنسيق اللازم ولا حاجة إلى متابعة منك.",
      ],
    },
    {
      icon: "⏱",
      title: "٥. طريقة الاسترداد ومدته",
      items: [
        "يجب تسجيل طلب الاسترداد هاتفيًا عبر القبول أو برسالة إلى الرقم الرسمي للمركز، ويعبّي معه رمز تتبع الحجز.",
        "تعود المبالغ المؤكدة إلى حسابك/بطاقتك بحد أقصى ٧٢ ساعة عمل عبر البوابة نفسها (زرين بال)؛ وقد يستغرق الإيداع ١ إلى ٣ أيام عمل حسب بنك إصدار البطاقة.",
        "إن خُصم مبلغ في دفع فاشل، يحرره البنك آليًا خلال ٧٢ ساعة بحد أقصى؛ إن تجاوز المدة فاتصل بالقبول.",
      ],
    },
    {
      icon: "💳",
      title: "٦. الدفع الفاشل",
      items: [
        "إن توقف الدفع في البوابة برسالة خطأ، لا يُقطع موعدك ويمكنك المحاولة مجددًا.",
        "إن سُجل الحجز برسالة «فشل الاتصال بالبوابة»، يبقى موعدك بحالة «بانتظار الدفع»؛ اتصل بالقبول لقطعيه أو أعد الدفع.",
      ],
    },
    {
      icon: "📄",
      title: "٧. الفاتورة والإيصال",
      items: [
        "بعد كل دفع ناجح تُصدر فاتورة رسمية برقم فريد في النظام وتُسجل في ملفك.",
        "إيصال البوابة البنكي متاح في اللحظة نفسها من زرين بال.",
      ],
    },
  ],
  contactTitle: "☎ استفسار أو طلب استرداد",
  contact: "لأي استفسار مالي أو طلب استرداد أو نقل موعد، اتصل بقسم القبول في ساعات العمل؛ يجيبك زملاؤنا خلال يوم عمل بحد أقصى. وسائل التواصل في أسفل هذه الصفحة (قسم «اتصل بنا»).",
  footnote: "لا تُغني هذه القواعد عن الاتفاقات الشفهية؛ في الحالات الخاصة (العقود المؤسسية، الجلسات الجماعية) يكون الشروط المكتوبة المتفق عليها هي الملاك.",
};

export const clinicsAr: typeof clinics = {
  title: "شبكة عيادات شركة روز",
  subtitle: "انقر على علامة كل محافظة لعرض التفاصيل الكاملة للعيادة ومستشاريها.",
  cardTitleTemplate: "عيادة روز — محافظة {province}",
  counselorsTitle: "مستشارو هذه العيادة",
  counselorsEmpty: "لم يُسجل أي مستشار لهذه العيادة بعد.",
  bookBtn: "حجز موعد",
  bookNote: "زر «حجز موعد» مفعّل فقط للمستشارين أصحاب الترخيص الصالح؛ للتنسيق مع مستشارين آخرين اتصل بالعيادة نفسها.",
  pickTitle: "اختر عيادة",
  pickHint: "انقر على علامة في الخريطة أو اسم محافظة من القائمة؛ تُعرض بطاقة تفاصيل العيادة الكاملة ومستشاروها هنا.",
  bookingCta: "احجز إلكترونيًا",
  errorText: "خطأ في جلب العيادات",
};

export const specialistAr: typeof specialist = {
  bookBtn: "حجز موعد",
  bookingTitle: "اختيار الوقت والخدمة",
  infoStepTitle: "معلوماتك",
  stepDay: "١. اختر اليوم",
  stepTime: "٢. اختر الساعة",
  stepService: "٣. الخدمة المطلوبة",
  serviceLabel: "اختيار الخدمة",
  noSlots: "لا يوجد موعد فارغ لهذا المستشار حاليًا.",
  noServices: "لم يُحمَّل قائمة الخدمات.",
  pickHint: "اختر اليوم والساعة أولًا ثم الخدمة",
  continueBtn: "المتابعة والدفع الإلكتروني",
  redirectingTitle: "جارٍ الانتقال إلى بوابة الدفع…",
  redirectingSub: "بعد إتمام الدفع تعود إلى صفحة نتيجة الحجز.",
  reviewsTitle: "آراء المستخدمين",
  reviewsEmpty: "لم يُسجل أي رأي لهذا المستشار بعد؛ كن الأول.",
  reviewsLoadError: "لم تُحمَّل الآراء.",
  reviewFormTitle: "رأيك وتقييمك",
  reviewFormIntro: "يمكن فقط لمستخدمي الحجز المدفوع تسجيل رأي؛ بعد نجاح الدفع يُفعَّل رابط تسجيل الرأي الخاص في صفحة النتيجة ولا حاجة لإدخال رمز يدوي.",
  reviewSubmitBtn: "إرسال الرأي",
  payRulesLink: "قواعد الدفع واسترداد المبالغ",
  payNote: "يتم الدفع عبر بوابة زرين بال الآمنة؛ بعد نجاح الدفع يُقطع موعدك.",
  notFoundTitle: "المستشار غير موجود أو غير مفعّل",
  notFoundBtn: "العودة إلى قائمة المستشارين",
};

export const generalAr: typeof general = {
  brand: textsAr.brand,
  brandSub: textsAr.brandSub,
  topbar: textsAr.topbar,
  phone: textsAr.footer.phone,
  email: "info@rosedoctor.ir",
  address: textsAr.footer.address,
  hours: textsAr.footer.hours,
  instagram: "",
  telegram: "",
  whatsapp: "",
  footerNote: "مصمم لهدوئك 🌿",
};

// ─────────────────────────── Russian ───────────────────────────
export const textsRu: typeof texts = {
  brand: "Роуз Доктор",
  brandSub: "Специализированная клиника консультирования и психотерапии",
  topbar: "Онлайн-запись работает — отслеживайте заявки по трек-коду",
  nav: [
    { id: "services", label: "Услуги" },
    { id: "steps", label: "Этапы записи" },
    { id: "counselors", label: "Консультанты" },
    { id: "academy", label: "Академия" },
    { id: "about", label: "О нас" },
    { id: "faq", label: "Частые вопросы" },
    { id: "contact", label: "Контакты" },
  ],
  hero: [
    {
      title: "Спокойствие начинается с безопасного разговора",
      sub: "Здесь для вас создано пространство без осуждения, чтобы вы могли говорить спокойно и продвигаться по пути выздоровления шаг за шагом, опираясь на современную психологическую науку.",
      cta: "Начать путь",
    },
    {
      title: "Лечение, основанное на доказательствах, с современными технологиями",
      sub: "От классической психотерапии до нейрофидбека и современных вспомогательных инструментов; протокол каждого клиента строится на научной оценке с учётом его ситуации.",
      cta: "Посмотреть услуги",
    },
    {
      title: "Лично или онлайн — выбор за вами",
      sub: "Если у вас нет возможности прийти лично, сессии проводятся по телефону или видео с тем же качеством и конфиденциальностью.",
      cta: "Записаться онлайн",
    },
  ],
  heroChips: [
    { icon: "🔒", label: "Полностью конфиденциальное дело" },
    { icon: "🧾", label: "Отслеживание по трек-коду" },
    { icon: "🕒", label: "Онлайн-запись 24/7" },
  ],
  servicesTitle: "Наши специализированные услуги",
  servicesSub: "От индивидуальной психотерапии до инструментов оценки и вспомогательного лечения — всё в одном месте, под руководством профильной команды.",
  services: [
    { title: "Индивидуальная психотерапия", emoji: "🌿", desc: "Глубокая и регулярная работа с корнями проблем; от тревоги и депрессии до расстройств личности — по научным протоколам и с ясным планом лечения." },
    { title: "Парная терапия", emoji: "💞", desc: "Восстановление близости, перестройка стиля общения и управление конфликтом для более устойчивых и удовлетворяющих отношений." },
    { title: "Консультирование детей и подростков", emoji: "🧩", desc: "Специализированная оценка и вмешательство при трудностях развития, учёбы и эмоций; тесное сотрудничество с родителями на всём пути." },
    { title: "Семейное и добрачное консультирование", emoji: "🏡", desc: "Подготовка к совместной жизни, улучшение семейных отношений и управление кризисами в структурированном формате." },
    { title: "Нейрофидбек и картирование мозга", emoji: "🌊", desc: "Немедикаментозное обучение саморегуляции мозговых волн; поддержка концентрации, спокойствия и качества сна." },
    { title: "Терапия с дополненной реальностью", emoji: "🥽", desc: "Применение VR-технологий вместе с основным лечением для постепенной экспозиции и тренировки навыков в безопасной среде." },
    { title: "Онлайн и телефонное консультирование", emoji: "📱", desc: "То же качество очных сессий из любой точки страны; подходит занятым людям и городам без специализированного доступа." },
    { title: "Психологические тесты", emoji: "📋", desc: "Официальное проведение и интерпретация тестов личности, клинических и способностей специалистом по оценке с письменным отчётом." },
  ],
  featuresTitle: "Почему Роуз Доктор?",
  featuresSub: "Четыре принципа составляют основу качества наших услуг.",
  features: [
    { icon: "🔬", title: "Научный подход на основе доказательств", desc: "Наши лечебные протоколы опираются на актуальные исследования и признанные международные руководства; не вкус, а знание." },
    { icon: "🛡️", title: "Безусловная конфиденциальность", desc: "Ваше дело хранится в защищённой системе, и содержание сессий никогда не используется вне этических и правовых рамок." },
    { icon: "🤝", title: "Сопровождение до конца пути", desc: "Приём, назначение консультанта, сессии и наблюдение; специалист приёма отвечает вам на каждом этапе." },
    { icon: "📶", title: "Доступность для всех", desc: "Круглосуточная онлайн-запись, онлайн и телефонные сессии, сеть специалистов разных направлений." },
  ],
  stepsTitle: "Путь записи в четыре шага",
  stepsSub: "От выбора услуги до первой сессии; всё прозрачно и отслеживаемо.",
  steps: [
    { n: "1", title: "Выбор услуги и консультанта", desc: "Выберите нужную услугу из списка и подберите себе сопровождающего среди подходящих консультантов." },
    { n: "2", title: "Выбор времени в календаре", desc: "Календарь показывает свободные дни и часы каждого консультанта; забронируйте удобное время." },
    { n: "3", title: "Подтверждение номера телефона", desc: "Одноразовый код отправляется на ваш номер для подтверждения личности и удержания записи за вами." },
    { n: "4", title: "Получение трек-кода", desc: "После отправки вы получаете трек-код, и детали сессии сообщаются вам. Заявки на консультацию отслеживаются так же." },
  ],
  counselorsTitle: "Наши консультанты и психотерапевты",
  counselorsSub: "Выберите провинцию на карте, чтобы увидеть её консультантов, или листайте полный список постранично.",
  academyTitle: "Академия Роуз Доктор",
  academySub: "Обучение для широкой публики и профессионального сообщества; от курсов личностного роста до специализированных воркшопов психотерапевтов.",
  academy: [
    { tag: "Публичный", title: "Курсы личностного роста", desc: "Навыки эффективного общения, управление повседневной тревогой и полезные привычки; короткие воркшопы для повседневной жизни." },
    { tag: "Профессиональный", title: "Воркшопы психотерапевтов", desc: "Обучение лечебным протоколам под наблюдением опытных преподавателей; для психологов, консультантов и студентов." },
    { tag: "Онлайн", title: "Вебинары и обучающие материалы", desc: "Онлайн-встречи со специалистами и письменные обучающие пакеты, доступные в любое время." },
  ],
  articlesTitle: "Журнал психического здоровья",
  articlesSub: "Короткие и практичные материалы от нашей лечебной команды.",
  articles: [
    { tag: "Тревога", title: "Когда беспокойство становится тревогой", desc: "Чем отличается нормальное беспокойство от клинической тревоги и когда обращаться за помощью?", read: "6 мин чтения" },
    { tag: "Пары", title: "Пять частых моделей напряжённых разговоров в паре", desc: "Циклы, которые изнашивают отношения, и первый шаг выхода из них.", read: "8 мин чтения" },
    { tag: "Дети", title: "Язык игры — окно в мир ребёнка", desc: "Почему детские терапевты используют игру и какую роль играют родители?", read: "5 мин чтения" },
  ],
  aboutTitle: "О Роуз Доктор",
  about: [
    "Роуз Доктор работает для предоставления специализированных и стандартизированных услуг психического здоровья; это место, где современные психологические знания, уважение к достоинству клиента и полная конфиденциальность — три опоры нашей работы.",
    "Наша команда состоит из лицензированных психологов и консультантов, оказывающих услуги в научных и этических рамках. Приём, оценка, назначение консультанта и наблюдение — всё фиксируется и управляется в защищённой системе.",
    "Наша вера проста: забота о психическом здоровье должна быть доступной, прозрачной и надёжной. Поэтому мы сделали путь услуг максимально простым — от онлайн-записи до письменного отчёта о прогрессе лечения.",
  ],
  stats: [
    { n: "10+", label: "лет опыта команды" },
    { n: "20+", label: "лицензированных специалистов" },
    { n: "5000+", label: "сессий терапии и консультаций" },
    { n: "98%", label: "удовлетворённость клиентов" },
  ],
  testimonialsTitle: "Истории наших клиентов",
  testimonialsSub: "Часть ваших отзывов и доверия; наша главная мотивация.",
  consultTitle: "Заявка на консультацию",
  consultSub: "Заполните форму ниже; специалисты приёма свяжутся с вами при первой возможности и дадут трек-код заявки.",
  topics: ["Индивидуальное консультирование", "Парная терапия", "Консультации детей и подростков", "Групповая терапия", "Нейрофидбек", "Другое"],
  slots: ["Утро", "Вечер", "Любое время"],
  faqTitle: "Частые вопросы",
  faqSub: "Если здесь нет ответа на ваш вопрос, задайте его через форму заявки на консультацию.",
  faq: [
    { q: "Как проходит первая сессия?", a: "На первой сессии консультант знакомится с вами, проясняет вашу проблему и цель и предлагает начальную карту лечения. Первая сессия — не место для осуждения; только слушание и ясность." },
    { q: "Останется ли моя информация конфиденциальной?", a: "Да. Ваше дело хранится в защищённой системе, и содержание сессий нигде не публикуется и не используется, кроме редких исключений, определённых законом и профессиональной этикой." },
    { q: "Так ли эффективны онлайн-сессии, как очные?", a: "Для многих проблем онлайн-сессии почти так же эффективны, как очные. Консультант на первой сессии оценит, какой формат вам подходит." },
    { q: "Как отменить или перенести запись?", a: "До определённого момента перед сессией время можно изменить; просто позвоните на приём или отследите заявку по трек-коду." },
    { q: "Как рассчитывается стоимость сессий?", a: "Стоимость зависит от типа услуги и направления консультанта. Специалист приёма до первой сессии открыто сообщит все детали." },
  ],
  ctaBand: {
    title: "Сделайте первый шаг уже сегодня",
    sub: "Первый звонок — начало перемен. Наша команда приёма готова ответить вам.",
    button: "Заявка на консультацию",
  },
  appDownload: {
    label: "Мобильное приложение",
    title: "Роуз Доктор всегда в вашем кармане",
    sub: "Android-версия системы; полностью онлайн и подключена к этому же сайту — все данные читаются с сервера в реальном времени.",
    points: [
      "Карта клиник Роуз Доктор с полными данными филиалов",
      "Просмотр консультантов и онлайн-запись",
      "Онлайн-чат и мгновенные уведомления на телефоне",
      "Прямая установка без магазинов приложений",
    ],
    download: "Скачать установочный файл (APK) напрямую",
    qrHint: "Наведите камеру телефона на код",
    qrSub: "Или нажмите «Скачать напрямую» для установки",
    installNote: "После скачивания, если увидите сообщение «неизвестный источник», разрешите установку — файл скачивается напрямую с нашего сервера. Совместимо с Android 7 и выше; версия 1.0.0 (около 34 КБ).",
  },
  footer: {
    phone: "۰۲۱-۰۰۰۰۰۰۰۰",
    address: "Адрес клиники — редактируется в texts.ts",
    hours: "Суббота — четверг, 9–18",
  },
};

export const psychoRu: typeof psycho = {
  title: "Психотерапия",
  intro: "Психотерапия — глубокий и действенный процесс, который помогает людям обрести ясный взгляд при столкновении с жизненными вызовами: большими переменами, повседневным стрессом, межличностными проблемами и важными решениями. Эти сессии — возможность работать на более глубоком уровне, изучать корни проблем и находить устойчивые решения для улучшения качества жизни. Психотерапия обычно идёт долгосрочно, и человек учится анализировать свои установки, чувства и поведение и создавать позитивные перемены в своей жизни.",
  treatments: [
    {
      title: "Индивидуальная терапия",
      img: "/assets/ravankar/rk-individual.jpg",
      text: "Если вы сталкиваетесь со стрессом, тревогой, депрессией, навязчивыми состояниями или такими проблемами, как неуверенность в себе, индивидуальные терапевтические сессии могут помочь. Психолог сотрудничает с вами, чтобы вы лучше поняли себя и освоили способы управления проблемами и повышения качества жизни. Сессии повышают самосознание, укрепляют навыки совладания и улучшают психическое здоровье.",
    },
    {
      title: "Групповая терапия",
      img: "/assets/ravankar/rk-group.jpg",
      text: "Некоторые вызовы легче контролировать, когда мы обсуждаем их вместе с другими. Групповая терапия даёт возможность делиться опытом с людьми в схожих ситуациях и получать поддержку группы. Этот метод очень полезен для развития навыков общения, снижения одиночества и укрепления самооценки.",
    },
    {
      title: "Парная терапия",
      img: "/assets/ravankar/rk-couple.jpg",
      text: "Эмоциональные отношения всегда несут свои вызовы, и иногда нам нужен специалист, который поможет улучшить общение и разрешить разногласия. Мы помогаем вам наладить более эффективный контакт с партнёром, устранить недопонимание и вывести отношения на более здоровый и устойчивый уровень.",
    },
    {
      title: "Терапия детей и подростков",
      img: "/assets/ravankar/rk-child.jpg",
      text: "Дети и подростки тоже могут сталкиваться с тревогой, депрессией, поведенческими проблемами или трудностями обучения. В дружелюбной, соответствующей возрасту среде мы помогаем им лучше понимать свои эмоции и осваивать навыки преодоления жизненных трудностей. Вмешательства включают игровую терапию, логопедию и методы на основе социального взаимодействия.",
    },
    {
      title: "Терапия на основе нейрофидбека и картирования мозга",
      img: "/assets/ravankar/rk-neuro.jpg",
      text: "Если вы ищете современный научный способ улучшить работу мозга и справляться с расстройствами вроде СДВГ, тревоги и проблем концентрации, нейрофидбек может стать хорошим вариантом. Записывая и анализируя мозговую активность, метод помогает улучшить мысленные паттерны и поднять когнитивную работоспособность.",
    },
    {
      title: "Терапия с дополненной реальностью (VR)",
      img: "/assets/ravankar/rk-vr.jpg",
      text: "Мы применяем технологии дополненной реальности для улучшения когнитивной работы, повышения концентрации, улучшения памяти и снижения стресса. Через интерактивные упражнения и симулированные среды метод помогает мозгу улучшить когнитивные и обработочные навыки.",
    },
  ],
  whyTitle: "Почему стоит воспользоваться нашими психотерапевтическими услугами?",
  whyUs: [
    { icon: "/assets/ravankar/rk-why-1.png", text: "Профессиональные опытные психотерапевты с научными, доказанными подходами" },
    { icon: "/assets/ravankar/rk-why-2.png", text: "Безопасное поддерживающее пространство для глубокого изучения личных проблем" },
    { icon: "/assets/ravankar/rk-why-3.png", text: "Современные методы, такие как нейрофидбек и дополненная реальность (VR)" },
    { icon: "/assets/ravankar/rk-why-4.png", text: "Сессии с учётом индивидуальных, групповых и семейных потребностей" },
    { icon: "/assets/ravankar/rk-why-5.png", text: "Помощь в самопознании и укреплении навыков управления эмоциями" },
    { icon: "/assets/ravankar/rk-why-6.png", text: "Повышение качества жизни через позитивные устойчивые перемены" },
  ],
};

export const payRulesRu: typeof payRules = {
  title: "Правила оплаты и возврата средств",
  subtitle: "Консультационный центр Роуз — последняя редакция: абан 1404 | Использование сервиса онлайн-записи означает согласие с этими правилами.",
  summaryTitle: "Главное кратко",
  summary: "Запись подтверждается только успешной онлайн-оплатой через защищённый шлюз ZarinPal; отмена более чем за 24 часа = полный возврат, менее чем за 24 часа = 50% возврата, неявка без уведомления = без возврата; отмена центром — всегда полный возврат. Подтверждённые суммы возвращаются на вашу карту/счёт максимум в течение 72 рабочих часов.",
  sections: [
    {
      icon: "🧾",
      title: "1. Общие принципы оплаты",
      items: [
        "Стоимость каждой услуги прозрачно отображается на странице записи до оплаты и списывается после вашего подтверждения; скрытых платежей нет.",
        "Онлайн-оплата проходит через защищённый шлюз ZarinPal картами сети SHETAB.",
        "После успешной оплаты ваша запись становится «подтверждённой», и это время больше не доступно другим клиентам.",
        "Трек-код записи показывается на странице результата сразу после оплаты; сохраните его для дальнейшего отслеживания.",
      ],
    },
    {
      icon: "🔒",
      title: "2. Безопасность оплаты",
      items: [
        "Весь процесс оплаты идёт по зашифрованному каналу HTTPS, данные вашей банковской карты вводятся непосредственно в банковском шлюзе (ZarinPal); эти данные никогда не сохраняются и не отображаются в нашей системе.",
        "Финальное подтверждение каждой оплаты выполняется на сервере нашей системы; автоматический возврат со шлюза сам по себе не является основанием, и неудачные платежи не подтверждаются.",
        "У каждой транзакции уникальный идентификатор, повторная оплата с тем же идентификатором недействительна; двойное списание исключено.",
      ],
    },
    {
      icon: "✅",
      title: "3. Условия возврата (отмена клиентом)",
      items: [
        "Отмена более чем за 24 часа до назначенного времени: возврат полной суммы.",
        "Отмена менее чем за 24 часа до назначенного времени: возврат 50% суммы.",
        "Неявка в назначенное время без предварительного согласования: возврат невозможен.",
        "При переносе записи минимум за 24 часа сумма переводится на новую запись без вычетов.",
      ],
    },
    {
      icon: "🏥",
      title: "4. Отмена центром",
      items: [
        "Если ваша запись отменяется центром по любой причине (например, болезнь консультанта или чрезвычайная ситуация), оплаченная сумма возвращается полностью без каких-либо вычетов либо переносится на замену по вашему желанию.",
        "В этом случае всё согласует приём; от вас не требуется ничего отслеживать.",
      ],
    },
    {
      icon: "⏱",
      title: "5. Порядок и срок возврата",
      items: [
        "Заявку на возврат нужно подать по телефону через приём или сообщением на официальный номер центра, указав трек-код записи.",
        "Подтверждённые суммы возвращаются на ваш счёт/карту максимум в течение 72 рабочих часов через тот же шлюз (ZarinPal); в зависимости от банка-эмитента зачисление может занять 1–3 рабочих дня.",
        "Если сумма была списана при неудачной оплате, банк автоматически освобождает её максимум в течение 72 часов; если дольше — позвоните на приём.",
      ],
    },
    {
      icon: "💳",
      title: "6. Неудачные платежи",
      items: [
        "Если оплата прервалась ошибкой в шлюзе, ваша запись не подтверждается, и вы можете повторить попытку.",
        "Если запись создана с сообщением «сбой подключения к шлюзу», она остаётся в статусе «ожидание оплаты»; позвоните на приём для подтверждения или оплатите снова.",
      ],
    },
    {
      icon: "📄",
      title: "7. Счёт и квитанция",
      items: [
        "После каждой успешной оплаты в системе оформляется официальный счёт с уникальным номером и вносится в ваше дело.",
        "Банковская квитанция шлюза также доступна в тот же момент от ZarinPal.",
      ],
    },
  ],
  contactTitle: "☎ Вопросы или заявка на возврат",
  contact: "По любому финансовому вопросу, заявке на возврат или перенос записи звоните на приём центра в рабочие часы; наши коллеги отвечают максимум в течение одного рабочего дня. Контакты внизу этой страницы (раздел «Связаться с нами»).",
  footnote: "Эти правила не заменяют устные договорённости; в особых случаях (корпоративные договоры, групповые сессии) действуют письменно согласованные условия.",
};

export const clinicsRu: typeof clinics = {
  title: "Сеть клиник компании Роуз",
  subtitle: "Нажмите на маркер провинции, чтобы увидеть полные данные клиники и её консультантов.",
  cardTitleTemplate: "Клиника Роуз — {province}",
  counselorsTitle: "Консультанты этой клиники",
  counselorsEmpty: "Для этой клиники пока не зарегистрировано консультантов.",
  bookBtn: "Записаться",
  bookNote: "Кнопка «Записаться» активна только для консультантов с действующей лицензией; для согласования с другими консультантами свяжитесь напрямую с клиникой.",
  pickTitle: "Выберите клинику",
  pickHint: "Нажмите маркер на карте или название провинции в списке; полная карточка клиники и её консультанты появятся прямо здесь.",
  bookingCta: "Записаться онлайн",
  errorText: "Ошибка загрузки клиник",
};

export const specialistRu: typeof specialist = {
  bookBtn: "Записаться",
  bookingTitle: "Выбор времени и услуги",
  infoStepTitle: "Ваши данные",
  stepDay: "1. Выберите день",
  stepTime: "2. Выберите время",
  stepService: "3. Нужная услуга",
  serviceLabel: "Выбор услуги",
  noSlots: "Сейчас у этого консультанта нет свободных записей.",
  noServices: "Список услуг не загружен.",
  pickHint: "Сначала выберите день и время, затем услугу",
  continueBtn: "Продолжить и оплатить онлайн",
  redirectingTitle: "Переход к платёжному шлюзу…",
  redirectingSub: "После завершения оплаты вы вернётесь на страницу результата записи.",
  reviewsTitle: "Отзывы пользователей",
  reviewsEmpty: "Для этого консультанта пока нет отзывов; станьте первым.",
  reviewsLoadError: "Не удалось загрузить отзывы.",
  reviewFormTitle: "Ваш отзыв и оценка",
  reviewFormIntro: "Отзыв могут оставить только пользователи с оплаченной записью; после успешной оплаты специальная ссылка активируется на странице результата — ручной код не нужен.",
  reviewSubmitBtn: "Отправить отзыв",
  payRulesLink: "Правила оплаты и возврата",
  payNote: "Оплата проходит через защищённый шлюз ZarinPal; после успешной оплаты запись подтверждается.",
  notFoundTitle: "Консультант не найден или неактивен",
  notFoundBtn: "Вернуться к списку консультантов",
};

export const generalRu: typeof general = {
  brand: textsRu.brand,
  brandSub: textsRu.brandSub,
  topbar: textsRu.topbar,
  phone: textsRu.footer.phone,
  email: "info@rosedoctor.ir",
  address: textsRu.footer.address,
  hours: textsRu.footer.hours,
  instagram: "",
  telegram: "",
  whatsapp: "",
  footerNote: "Создано для вашего спокойствия 🌿",
};

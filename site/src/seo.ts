// فاز ۱۰۱ — سئوی فنی صفحه‌به‌صفحه (بند WEB-04 سند تحویل و پذیرش فنی)
//
// وابستگی جدید ندارد: در واکنش به هر صفحه، title/description/canonical/
// Open Graph/Twitter Card و دادهٔ ساخت‌یافتهٔ JSON-LD را در <head> به‌روز
// می‌کند. مبنی همهٔ نشانی‌ها https://rosedoctor.ir است (پس از فعال‌شدن TLS
// روی همان دامنه — rosepsy-server-tls.ps1). کراولرهایی که JS اجرا می‌کنند
// (Googlebot و Bingbot از ۲۰۲۳ به بعد) متاهای صفحه را همین‌جا می‌خوانند.
const SITE_BASE_URL = "https://rosedoctor.ir";
const DEFAULT_DESCRIPTION =
  "کلینیک مشاوره و روان‌درمانی رز دکتر — روان‌درمانی، مشاوره فردی و گروهی با تیمی از مشاوران متخصص، در محیطی امن و محرمانه.";

function upsertMeta(attr: "name" | "property", key: string, content: string): void {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

function upsertCanonical(href: string): void {
  let el = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!el) {
    el = document.createElement("link");
    el.setAttribute("rel", "canonical");
    document.head.appendChild(el);
  }
  el.setAttribute("href", href);
}

// دادهٔ ساخت‌یافتهٔ صفحه؛ هر صفحه عنصر #page-jsonld را «جایگزین» می‌کند تا
// از نشت دادهٔ صفحهٔ قبل جلوگیری شود (ایده‌پوتیت نسبت به اجرای دوباره اثر).
function upsertJsonLd(data: SeoInput["jsonLd"]): void {
  const existing = document.getElementById("page-jsonld");
  if (existing) existing.remove();
  if (!data) return;
  const script = document.createElement("script");
  script.type = "application/ld+json";
  script.id = "page-jsonld";
  script.textContent = JSON.stringify(data);
  document.head.appendChild(script);
}

export interface SeoInput {
  /** عنوان کامل صفحه (همان که در تب و نتایج جست‌وجو دیده می‌شود) */
  title: string;
  description?: string;
  /** مسیر صفحه مثل /clinics — canonical از روی آن ساخته می‌شود */
  path?: string;
  /** صفحات خصوصی (نتیجهٔ پرداخت، سبد، دوره‌های من) ایندکس نشوند */
  noindex?: boolean;
  /** اسکیمای schema.org صفحه (Course، MedicalBusiness، BreadcrumbList و…) */
  jsonLd?: Record<string, unknown> | Record<string, unknown>[];
}

export function applySeo(input: SeoInput): void {
  const { title, description, path = "/", noindex = false, jsonLd } = input;
  const url = `${SITE_BASE_URL}${path === "/" ? "/" : path}`;
  const desc = description ?? DEFAULT_DESCRIPTION;
  const robots = noindex ? "noindex, nofollow" : "index, follow";

  document.title = title;
  upsertMeta("name", "description", desc);
  upsertMeta("name", "robots", robots);
  upsertCanonical(url);
  upsertMeta("property", "og:title", title);
  upsertMeta("property", "og:description", desc);
  upsertMeta("property", "og:url", url);
  upsertMeta("property", "og:type", "website");
  upsertMeta("property", "og:locale", "fa_IR");
  upsertMeta("property", "og:site_name", "رز دکتر");
  upsertMeta("name", "twitter:card", "summary");
  upsertMeta("name", "twitter:title", title);
  upsertMeta("name", "twitter:description", desc);
  upsertJsonLd(jsonLd);
}

export interface ServiceFaqItem {
  question: string;
  answer: string;
}

export interface BuildServiceJsonLdInput {
  path: string;
  name: string;
  description: string;
  faq?: ServiceFaqItem[];
}

export function buildServiceJsonLd(input: BuildServiceJsonLdInput): Record<string, unknown> {
  const baseUrl = "https://rosedoctor.ir";
  const normalizedPath = input.path === "/" ? "/" : input.path;
  const pageUrl = `${baseUrl}${normalizedPath}`;

  const graph: Record<string, unknown>[] = [
    {
      "@type": "MedicalClinic",
      "@id": `${baseUrl}/#clinic`,
      name: "کلینیک‌های روانشناسی و مشاوره رز دکتر",
      url: baseUrl,
      telephone: "+98-21-91691506",
      medicalSpecialty: "Psychiatry",
    },
    {
      "@type": "MedicalWebPage",
      "@id": `${pageUrl}#webpage`,
      url: pageUrl,
      name: input.name,
      description: input.description,
      inLanguage: "fa-IR",
      about: { "@id": `${baseUrl}/#clinic` },
    },
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "صفحه اصلی", item: `${baseUrl}/` },
        { "@type": "ListItem", position: 2, name: input.name, item: pageUrl },
      ],
    },
  ];

  if (input.faq && input.faq.length > 0) {
    graph.push({
      "@type": "FAQPage",
      mainEntity: input.faq.map((item) => ({
        "@type": "Question",
        name: item.question,
        acceptedAnswer: { "@type": "Answer", text: item.answer },
      })),
    });
  }

  return { "@context": "https://schema.org", "@graph": graph };
}
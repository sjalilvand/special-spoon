// فاز ۸۴ — Provider محتوای عمومی: واکشی یک‌بارهٔ سندهای منتشرشده از API و
// bump کردن نسخه تا اپ با متن‌های ویرایش‌شدهٔ ادمین دوباره رندر شود.
// اگر API در دسترس نبود یا سندی منتشر نشده بود، نسخه bump نمی‌شود (بدون فلش).
import { createContext, useContext, useEffect, useState } from "react";
import { fetchAndApplySiteContent } from "./content/override";

const SiteContentVersion = createContext(0);

export function SiteContentProvider({ children }: { children: React.ReactNode }) {
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let alive = true;
    // فاز ۱۲۰ — پس از انتشار جدید، تبِ باز هم محتوای تازه می‌گیرد:
    // refetch هنگام بازگشت به تب (visibility) + هر ۹۰ ثانیه در پس‌زمینه
    const refresh = () => {
      fetchAndApplySiteContent().then((changed) => {
        if (alive && changed) setVersion((v) => v + 1);
      });
    };
    refresh();
    const onVis = () => {
      if (document.visibilityState === "visible") refresh();
    };
    document.addEventListener("visibilitychange", onVis);
    const timer = window.setInterval(refresh, 90_000);
    return () => {
      alive = false;
      document.removeEventListener("visibilitychange", onVis);
      window.clearInterval(timer);
    };
  }, []);
  return <SiteContentVersion.Provider value={version}>{children}</SiteContentVersion.Provider>;
}

/** نسخهٔ فعلی محتوا — مصرف‌کننده‌ها فقط برای رندر مجدد به آن گوش می‌دهند */
export function useSiteContentVersion(): number {
  return useContext(SiteContentVersion);
}

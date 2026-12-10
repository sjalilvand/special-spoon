// تزریق خودکار لوگوی رسمی مرکز مشاوره رز به صفحه ورود و هدر سامانه
(function initRoseBrandEnhancer() {
  const ROSE_LOGO_SVG = `
    <div id="rose-brand-banner" style="
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      margin-bottom: 18px;
      padding: 14px 18px;
      border-radius: 20px;
      background: linear-gradient(135deg, #DF6674 0%, #EE8994 55%, #F6C3AC 100%);
      color: #ffffff;
      box-shadow: 0 12px 26px -6px rgba(223, 102, 116, 0.45), inset 0 1px 0 rgba(255,255,255,0.45);
      text-align: center;
    ">
      <div style="display:flex; align-items:center; gap:12px; justify-content:center;">
        <div style="
          width: 48px; height: 48px; border-radius: 16px;
          background: #ffffff; display: flex; align-items: center; justify-content: center;
          box-shadow: 0 6px 14px rgba(0,0,0,0.12);
        ">
          <svg width="30" height="34" viewBox="0 0 36 42" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M18 3C10.5 3 5 7.5 5 14V26C5 33.5 10.8 39 18 39C25.2 39 31 33.5 31 26V15C31 9.5 26 6 20.5 6C15.5 6 12 9 12 13.5C12 17.5 15 20 18.8 20C22 20 24.5 17.8 24.5 15C24.5 12.8 22.8 11.2 20.6 11.2" stroke="#DF6674" stroke-width="3.6" stroke-linecap="round"/>
            <path d="M5 21C8.5 24.5 13.5 26 18.5 26C24 26 28.5 23.8 31 20.5" stroke="#DF6674" stroke-width="3.2" stroke-linecap="round"/>
          </svg>
        </div>
        <div style="text-align: right;">
          <div style="font-size: 1.25rem; font-weight: 900; letter-spacing: -0.01em; line-height: 1.3;">
            مرکز مشاوره رز
          </div>
          <div style="font-size: 0.78rem; opacity: 0.95; font-weight: 500;">
            برای هر گره‌ای یه رز کنارته
          </div>
        </div>
      </div>
    </div>
  `;

  function injectBrandElements() {
    const passInput = document.querySelector('input[type="password"]');
    if (passInput) {
      const loginCard = passInput.closest('.MuiPaper-root');
      if (loginCard && !document.getElementById('rose-brand-banner')) {
        loginCard.insertAdjacentHTML('afterbegin', ROSE_LOGO_SVG);
      }
    }
  }

  const observer = new MutationObserver(() => injectBrandElements());
  window.addEventListener('DOMContentLoaded', () => {
    injectBrandElements();
    observer.observe(document.body, { childList: true, subtree: true });
  });
  setTimeout(injectBrandElements, 300);
})();

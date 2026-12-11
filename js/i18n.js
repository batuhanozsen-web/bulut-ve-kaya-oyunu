// Dil desteği (Türkçe / İngilizce). Kaynak metinler Türkçe yazılır; t('…') İngilizce
// seçiliyse sözlükteki karşılığı döndürür. {ad} biçimindeki yer tutucular doldurulur.
window.I18N = (() => {
  let lang = 'tr';
  const EN = {}; // i18n-en.js doldurur

  function t(tr, params) {
    let s = lang === 'en' && EN[tr] != null ? EN[tr] : tr;
    if (params) for (const k in params) s = s.split('{' + k + '}').join(params[k]);
    return s;
  }

  // HTML'de data-i18n taşıyan öğeler: ilk Türkçe içerik saklanır, dile göre değiştirilir
  function applyDom(root = document) {
    root.querySelectorAll('[data-i18n]').forEach(el => {
      if (el.dataset.tr == null) el.dataset.tr = el.innerHTML.trim();
      el.innerHTML = t(el.dataset.tr);
    });
    root.querySelectorAll('[data-i18n-label]').forEach(el => {
      if (el.dataset.trLabel == null) el.dataset.trLabel = el.getAttribute('aria-label') || '';
      el.setAttribute('aria-label', t(el.dataset.trLabel));
    });
    document.documentElement.lang = lang;
  }

  return {
    t,
    EN,
    applyDom,
    get lang() { return lang; },
    set(l) { lang = l === 'en' ? 'en' : 'tr'; applyDom(); },
    get speechLang() { return lang === 'en' ? 'en-US' : 'tr-TR'; },
  };
})();
window.t = window.I18N.t;

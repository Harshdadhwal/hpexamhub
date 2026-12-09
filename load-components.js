// load-components.js

function resolvePath(relativePath) {
  const currentPath = window.location.pathname;
  const depth = currentPath.split('/').length - 2; // -2 accounts for '' and the file
  const prefix = '../'.repeat(Math.max(0, depth));
  return prefix + relativePath;
}

function ensureSheetLoader(callback) {
  if (window.SheetDB) {
    callback();
    return;
  }
  const loadScript = (src, cb) => {
    const existing = document.querySelector('script[src="' + src + '"]');
    if (existing) {
      existing.addEventListener('load', cb);
      return;
    }
    const s = document.createElement('script');
    s.src = src;
    s.onload = cb;
    s.onerror = cb;
    document.head.appendChild(s);
  };

  if (!window.HPEXAMHUB_CONFIG) {
    loadScript('/assets/sheet-config.js', () => loadScript('/assets/sheet-db.js', callback));
  } else {
    loadScript('/assets/sheet-db.js', callback);
  }
}

document.addEventListener("DOMContentLoaded", () => {
  const headerPath = resolvePath("assets/header.html");
  const footerPath = resolvePath("assets/footer.html");
  const headerEl = document.getElementById("header-placeholder");
  const footerEl = document.getElementById("footer-placeholder");

  const headerPromise = headerEl
    ? fetch(headerPath).then(res => res.text()).then(data => { headerEl.innerHTML = data; })
    : Promise.resolve();

  const footerPromise = footerEl
    ? fetch(footerPath).then(res => res.text()).then(data => { footerEl.innerHTML = data; })
    : Promise.resolve();

  Promise.all([headerPromise, footerPromise]).then(() => {
    window.dispatchEvent(new Event('hpexamhub:componentsLoaded'));
    ensureSheetLoader(() => {
      if (window.SheetDB && window.SheetDB.applyDynamicLinks) {
        window.SheetDB.applyDynamicLinks();
      }
    });
  });
});

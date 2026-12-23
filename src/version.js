// Версия приложения: единственный источник правды для окна «О программе», проверки обновлений и сборки APK.
(function (root, factory) { const api = factory(); if (typeof module === 'object' && module.exports) module.exports = api; else root.EA_VERSION = api.version, root.EA_APP = api; })(typeof self !== 'undefined' ? self : this, function () {
  return { version: '3.17.0', repo: 'sannin30-creator/ElectronicsAcademy' };
});

(function(){ try { var f = function(){ var e = document.getElementById('verTxt'); if (e) e.textContent = (window.EA_VERSION || '3.3'); }; if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', f); else f(); } catch (e) { /* не критично */ } })();

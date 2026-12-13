// Версия приложения: единственный источник правды для окна «О программе», проверки обновлений и сборки APK.
(function (root, factory) { const api = factory(); if (typeof module === 'object' && module.exports) module.exports = api; else root.EA_VERSION = api.version, root.EA_APP = api; })(typeof self !== 'undefined' ? self : this, function () {
  return { version: '3.3.0', repo: 'sannin30-creator/ElectronicsAcademy' };
});

(function () {
  try {
    var saved = localStorage.getItem('suksma_theme');
    if (saved === 'dark') document.documentElement.classList.add('dark');
  } catch (e) {}
})();

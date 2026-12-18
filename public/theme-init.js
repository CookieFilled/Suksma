(function () {
  try {
    var saved = localStorage.getItem('suksma_theme');
    if (saved !== 'light') document.documentElement.classList.add('dark');
  } catch (e) {}
})();

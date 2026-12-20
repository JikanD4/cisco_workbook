/* Dissuasion des raccourcis d'inspection sur la version hébergée.
   Ce script ne protège pas le code source contre sa récupération. */
(() => {
  'use strict';
  const { protocol, hostname } = window.location;
  if (!['http:', 'https:'].includes(protocol)) return;
  // Conserver l'accès développeur sur fichier local et serveur de test local.
  const host = hostname.toLowerCase().replace(/\.$/, '');
  if (host === 'localhost' || host.endsWith('.localhost') ||
      /^127\./.test(host) || host === '[::1]' || host === '::1' ||
      host === '0.0.0.0') return;
  window.addEventListener('keydown', (event) => {
    const key = String(event.key || '').toLowerCase();
    const windowsInspect = event.ctrlKey && event.shiftKey && !event.altKey &&
      !event.metaKey && ['i', 'j', 'c', 'k'].includes(key);
    const windowsSource = event.ctrlKey && !event.shiftKey && !event.altKey &&
      !event.metaKey && key === 'u';
    const macInspect = event.metaKey && event.altKey && !event.ctrlKey &&
      !event.shiftKey && ['i', 'j', 'c', 'k', 'u'].includes(key);
    if (key === 'f12' || windowsInspect || windowsSource || macInspect) {
      event.preventDefault();
    }
  }, { capture: true, passive: false });
})();

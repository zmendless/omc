// Visit counting with GoatCounter (goatcounter.com): free, no cookies, no personal data, so the
// page needs no consent banner. It answers the one question the site has: do the visitors who
// scan the poster go on to open the join form?
//
// Counted: each page visit, and each tap on a join button, named by where it was (nav, hero,
// grade, cta), so the GoatCounter dashboard shows which button people actually use.
//
// Off until CODE is set: create a free site at goatcounter.com, then put its code here
// (for https://omc.goatcounter.com the code is 'omc'). Until then nothing loads or is sent.
const CODE = 'mendless';

export function wireCount() {
  if (!CODE) return;
  const s = document.createElement('script');
  s.async = true;
  s.src = 'https://gc.zgo.at/count.js';
  s.dataset.goatcounter = `https://${CODE}.goatcounter.com/count`;
  document.head.append(s);

  // the grade check adds its join link later, so taps are caught here rather than bound per link
  document.addEventListener('click', (e) => {
    const a = e.target.closest?.('[data-join]');
    if (!a) return;
    const where = a.closest('nav') ? 'nav' : a.closest('.hero') ? 'hero' : a.closest('#grade') ? 'grade' : 'cta';
    window.goatcounter?.count?.({ path: `katil-${where}`, title: `katıl (${where})`, event: true });
  });
}

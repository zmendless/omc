// The Google Form link lives here, once. Until it exists, the join buttons say so instead of
// going nowhere: the ones that point at the join section (nav, hero, grade check) simply take
// the visitor there, and the join section's own button says the form is coming.
export const FORM_URL = 'https://docs.google.com/forms/d/e/1FAIpQLSe2jBO-kmg2xvZBm7XuaY13E9ZYNVkyNeuUVlJ1nUOs7rBZkw/viewform';

let toast, timer;
function say(text) {
  if (!toast) {
    toast = document.createElement('div');
    toast.className = 'toast';
    toast.setAttribute('role', 'status');
    toast.addEventListener('click', () => toast.classList.remove('show'));   // a tap puts it away
    document.body.append(toast);
  }
  toast.textContent = text;
  toast.classList.add('show');
  clearTimeout(timer);
  timer = setTimeout(() => toast.classList.remove('show'), 5000);
}

export function wireJoin(root = document) {
  const buttons = root.querySelectorAll('[data-join]');
  if (FORM_URL) {
    buttons.forEach((a) => { a.href = FORM_URL; a.target = '_blank'; a.rel = 'noopener'; });
    return;
  }
  buttons.forEach((a) => {
    if (a.getAttribute('href') === '#katil') return;   // an ordinary link to the join section
    if (a.dataset.wired) return;
    a.dataset.wired = '1';
    if (a.hasAttribute('data-join-main')) {
      a.setAttribute('data-pending', '');               // no breathing ring until the form is live
      a.closest('.cta')?.querySelector('.soon')?.removeAttribute('hidden');
    }
    a.addEventListener('click', (e) => {
      e.preventDefault();
      say('başvuru formu yakında eklenecek.');
    });
  });
}

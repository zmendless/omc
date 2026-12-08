// The feedback form (questions, suggestions, problems) is a Google Form, built by
// form/create-feedback-form.gs. Its share link lives here, once. The feedback links in the page
// start hidden and only appear once this is set, so visitors never meet a link that goes nowhere.
export const FEEDBACK_URL = 'https://docs.google.com/forms/d/e/1FAIpQLSe4qpXdGb_z_TEKt2clLyY3dRE_0e4lhp_hY96Bs1bkJhGKNg/viewform';

export function wireFeedback(root = document) {
  if (!FEEDBACK_URL) return;
  root.querySelectorAll('[data-feedback]').forEach((a) => {
    a.href = FEEDBACK_URL;
    a.target = '_blank';
    a.rel = 'noopener';
    a.hidden = false;
  });
}

/**
 * Teach Today — Login screen & onboarding tour
 * Shows a welcome/login screen on first visit, then a short guided tour.
 */
(function () {
  'use strict';

  const LOGIN_DONE_KEY = 'teachToday.loginDone';
  const TOUR_DONE_KEY  = 'teachToday.tourDone';

  const STEPS = [
    {
      icon: '📚',
      title: 'Welcome to Teach Today!',
      body: 'This app generates structured literacy lessons in seconds and keeps student records as you teach. Here\'s a quick tour to get you started.'
    },
    {
      icon: '👥',
      title: 'Start with a Group',
      body: 'A <strong>Group</strong> is a teaching group — like "Blue Group" or "Red Group." Each group has its own students, substep, and lesson history. Tap <strong>Home</strong> in the header to create your first group.'
    },
    {
      icon: '🪜',
      title: 'Substeps Drive Everything',
      body: 'Each group has a current <strong>substep</strong> (like 1.1, 2.3, or 7.2). The app automatically loads the right sounds, word lists, dictation, and passages for that substep — no manual lookup needed.'
    },
    {
      icon: '▶️',
      title: 'Build a Lesson & Teach',
      body: 'From <strong>Home</strong>, select a group → tap <strong>Build lesson</strong> → tap <strong>Start teaching</strong>. Walk through all 10 lesson sections. When you\'re done, hit <strong>Wrap Up</strong> to save records.'
    }
  ];

  let currentStep = 0;

  function readPreference(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  }

  function savePreference(key) {
    try { localStorage.setItem(key, '1'); } catch { /* The welcome controls remain usable. */ }
  }

  /* ── Initialise after DOM is ready ───────────────────────── */
  function init() {
    setupLoginScreen();
    setupTour();
  }

  /* ── Login screen ─────────────────────────────────────────── */
  function setupLoginScreen() {
    const screen   = document.getElementById('ttLoginScreen');
    const btnSignIn    = document.getElementById('ttLoginSignIn');
    const btnContinue  = document.getElementById('ttLoginContinue');
    const userBadge    = document.getElementById('ttFirebaseUserBadge');
    const status       = document.getElementById('ttLoginStatus');

    if (!screen) return;

    // Hide immediately if already visited before
    if (readPreference(LOGIN_DONE_KEY)) {
      screen.classList.add('tt-hidden');
      return;
    }

    function showStatus(message, error = false) {
      if (!status) return;
      status.textContent = message;
      status.hidden = !message;
      status.classList.toggle('is-error', error);
    }

    // Start authentication from the original tap, while Safari still permits
    // the popup. Keep the welcome screen available if Google is unavailable.
    btnSignIn?.addEventListener('click', async () => {
      if (btnSignIn.disabled) return;
      btnSignIn.disabled = true;
      showStatus('Opening Google sign-in…');
      try {
        const result = await window.ttFirebaseSignIn?.({ fromWelcome: true });
        if (result?.ok) dismissLogin(screen);
        else showStatus(result?.message || 'Sign-in is unavailable. Try again or continue without signing in.', !result?.retry);
      } catch {
        showStatus('Sign-in did not finish. Try again or continue without signing in.', true);
      } finally {
        btnSignIn.disabled = false;
      }
    });

    // "Continue without signing in" — just dismiss
    btnContinue?.addEventListener('click', () => dismissLogin(screen));

    // Auto-dismiss if Firebase restores a signed-in session
    if (userBadge && userBadge.nodeType === 1) {
      const dismissWhenSignedIn = () => {
        if (!userBadge.hidden) dismissLogin(screen);
      };
      const obs = new MutationObserver(dismissWhenSignedIn);
      obs.observe(userBadge, { attributes: true, attributeFilter: ['hidden'] });
      dismissWhenSignedIn();
    }
  }

  function dismissLogin(screen) {
    if (screen.classList.contains('tt-hidden')) return;
    screen.classList.add('tt-hidden');
    savePreference(LOGIN_DONE_KEY);
    // Offer the tour if never seen
    if (!readPreference(TOUR_DONE_KEY)) {
      setTimeout(showTour, 420);
    }
  }

  /* ── Onboarding tour ──────────────────────────────────────── */
  function setupTour() {
    const closeBtn = document.getElementById('ttOnboardingClose');
    const skipBtn  = document.getElementById('ttOnboardingSkip');
    const nextBtn  = document.getElementById('ttOnboardingNext');

    closeBtn?.addEventListener('click', dismissTour);
    skipBtn?.addEventListener('click',  dismissTour);
    nextBtn?.addEventListener('click',  advanceStep);

    // Close on backdrop click
    const overlay = document.getElementById('ttOnboarding');
    overlay?.addEventListener('click', (e) => {
      if (e.target === overlay || e.target.classList.contains('tt-onboarding-backdrop')) {
        dismissTour();
      }
    });

    // Keyboard: Escape closes, Right arrow advances
    document.addEventListener('keydown', (e) => {
      const overlay = document.getElementById('ttOnboarding');
      if (!overlay || overlay.hasAttribute('hidden')) return;
      if (e.key === 'Escape')      dismissTour();
      if (e.key === 'ArrowRight')  advanceStep();
    });
  }

  function showTour() {
    currentStep = 0;
    renderStep();
    const el = document.getElementById('ttOnboarding');
    if (el) el.removeAttribute('hidden');
  }

  function renderStep() {
    const step = STEPS[currentStep];
    if (!step) { dismissTour(); return; }

    const icon  = document.getElementById('ttOnboardingIcon');
    const title = document.getElementById('ttOnboardingTitle');
    const body  = document.getElementById('ttOnboardingBody');
    const dots  = document.getElementById('ttOnboardingDots');
    const next  = document.getElementById('ttOnboardingNext');

    if (icon)  icon.textContent = step.icon;
    if (title) title.textContent = step.title;
    if (body)  body.innerHTML   = step.body;

    if (dots) {
      dots.innerHTML = STEPS.map((_, i) =>
        `<span class="tt-onboarding-dot${i === currentStep ? ' active' : ''}"></span>`
      ).join('');
    }

    if (next) {
      next.textContent = currentStep === STEPS.length - 1 ? '✓ Got it!' : 'Next →';
    }
  }

  function advanceStep() {
    if (currentStep < STEPS.length - 1) {
      currentStep++;
      renderStep();
    } else {
      dismissTour();
    }
  }

  function dismissTour() {
    const el = document.getElementById('ttOnboarding');
    if (el) el.setAttribute('hidden', '');
    savePreference(TOUR_DONE_KEY);
  }

  /* ── Boot ─────────────────────────────────────────────────── */
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

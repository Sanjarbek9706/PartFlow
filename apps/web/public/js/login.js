import { api } from './api.js';
import { LANGS, applyStatic, getLang, setLang, t, tError } from './i18n.js';

const $ = (id) => document.getElementById(id);
let signupMode = 'off';

// Faqat o'z saytimizdagi yo'lga qaytaramiz (open redirect bo'lmasin)
function nextUrl() {
  const n = new URLSearchParams(location.search).get('next') || '/';
  return n.startsWith('/') && !n.startsWith('//') && !n.startsWith('/login') ? n : '/';
}

function setMsg(id, text, kind = 'err') {
  $(id).className = `msg ${kind}`;
  $(id).textContent = text;
}

// ---------- til ----------
function renderLang() {
  $('lang').innerHTML = Object.entries(LANGS)
    .map(([k, name]) => `<button type="button" data-lang="${k}" class="${k === getLang() ? 'active' : ''}">${name}</button>`).join('');
}
$('lang').addEventListener('click', (e) => {
  const l = e.target.closest('button')?.dataset.lang;
  if (!l) return;
  setLang(l);
  renderLang();
  renderSignupNote();
  setTitle();
});
const setTitle = () => { document.title = `PartFlow — ${t(location.hash === '#signup' ? 'signup.title' : 'auth.login')}`; };

// ---------- ko'rinishlar: #login / #signup ----------
function showView() {
  const signup = location.hash === '#signup' && signupMode !== 'off';
  $('login-form').hidden = signup;
  $('signup-form').hidden = !signup;
  $('pending-card').hidden = true;
  setTitle();
  (signup ? $('su-username') : $('username')).focus();
}
window.addEventListener('hashchange', showView);

function renderSignupNote() {
  $('signup-note').textContent = t(signupMode === 'approval' ? 'signup.noteApproval' : 'signup.noteOpen');
  $('to-signup-line').hidden = signupMode === 'off';
  // Ro'yxatdan o'tish ochiq bo'lsa, "adminga murojaat qiling" yozuvi kerak emas
  $('login-help').hidden = signupMode !== 'off';
}

// ---------- kirish ----------
$('login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = $('btn-login');
  if (!$('username').value.trim() || !$('password').value) return setMsg('login-msg', t('auth.fillBoth'));
  btn.disabled = true;
  try {
    await api.login($('username').value, $('password').value);
    location.replace(nextUrl());
  } catch (err) {
    setMsg('login-msg', tError(err));
    $('password').value = '';
    $('password').focus();
  } finally {
    btn.disabled = false;
  }
});

// ---------- ro'yxatdan o'tish ----------
$('signup-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const username = $('su-username').value.trim();
  const password = $('su-password').value;
  if (!username || !password) return setMsg('signup-msg', t('auth.fillBoth'));
  if (password !== $('su-repeat').value) return setMsg('signup-msg', t('auth.mismatch'));
  const btn = $('btn-signup');
  btn.disabled = true;
  try {
    const r = await api.signup({ username, name: $('su-name').value.trim(), password });
    if (r.pending) {
      // approval rejimi: admin tasdiqlaguncha kira olmaydi
      $('signup-form').hidden = true;
      $('pending-card').hidden = false;
      $('signup-form').reset();
    } else {
      location.replace(nextUrl());
    }
  } catch (err) {
    setMsg('signup-msg', tError(err));
  } finally {
    btn.disabled = false;
  }
});

$('pending-back').addEventListener('click', () => {
  location.hash = '#login';
  showView();
});

// ---------- ishga tushirish ----------
applyStatic();
renderLang();
// Allaqachon kirgan bo'lsa — to'g'ridan-to'g'ri ichkariga
api.me().then(() => location.replace(nextUrl())).catch(async () => {
  try { signupMode = (await api.authConfig()).signup; } catch { signupMode = 'off'; }
  renderSignupNote();
  showView();
});

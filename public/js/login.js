import { api } from './modules/api.js';

// Redireciona se já logado
api.me().then(u => {
  if (u?.id) window.location.href = '/app.html';
}).catch(() => {});

// Habilita Google se disponível
fetch('/auth/google', { method: 'HEAD' }).then(r => {
  if (r.status < 400) document.getElementById('googleArea').style.display = '';
}).catch(() => {});

// Erros de URL
const params = new URLSearchParams(location.search);
if (params.get('erro') === 'google') mostrarErro('Falha no login com Google. Tente novamente.');

const emailEl = document.getElementById('email');
const senhaEl = document.getElementById('senha');
const btnLogin = document.getElementById('btnLogin');
const erroEl = document.getElementById('loginErro');

function mostrarErro(msg) {
  erroEl.textContent = msg;
  erroEl.classList.add('visivel');
}

async function fazerLogin() {
  const email = emailEl.value.trim();
  const senha = senhaEl.value;
  erroEl.classList.remove('visivel');
  if (!email || !senha) { mostrarErro('Preencha e-mail e senha.'); return; }
  btnLogin.disabled = true;
  btnLogin.textContent = 'Entrando...';
  try {
    await api.login(email, senha);
    window.location.href = '/app.html';
  } catch (err) {
    mostrarErro(err.message || 'Erro ao entrar. Verifique suas credenciais.');
    btnLogin.disabled = false;
    btnLogin.textContent = 'Entrar';
  }
}

btnLogin.addEventListener('click', fazerLogin);
senhaEl.addEventListener('keydown', e => { if (e.key === 'Enter') fazerLogin(); });
emailEl.addEventListener('keydown', e => { if (e.key === 'Enter') senhaEl.focus(); });

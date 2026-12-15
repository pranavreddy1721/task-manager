// Already signed in? Go straight to the dashboard.
if (localStorage.getItem("token")) {
  window.location.href = "dashboard.html";
}

const card = document.getElementById("card");
const panes = {
  login: document.getElementById("loginPane"),
  register: document.getElementById("registerPane"),
};

// ---------- Login / register switching ----------
// `mode` is what the visitor asked for; `shown` is what the card is laid out for.
// The two differ for the first half of the wave animation.
let mode = window.location.hash === "#register" ? "register" : "login";
let shown = mode;
let phase = "idle"; // idle | out | in

function paint() {
  card.className = `access-card is-${shown} phase-${phase}`;
  Object.keys(panes).forEach((name) => {
    const on = name === mode && name === shown && phase !== "out";
    panes[name].classList.toggle("on", on);
    panes[name].setAttribute("aria-hidden", String(!on));
  });
}

const goToWave = window.createWave(document.getElementById("wave"), mode, {
  onMidpoint() { shown = mode; phase = "in"; paint(); },
  onSettled() { phase = "idle"; paint(); },
});

function switchTo(next) {
  if (next === mode) return;
  mode = next;
  phase = "out";
  history.replaceState(null, "", next === "register" ? "#register" : window.location.pathname);
  paint();
  goToWave(next);
}

document.querySelectorAll("[data-mode]").forEach((btn) => {
  btn.addEventListener("click", () => switchTo(btn.dataset.mode));
});
window.addEventListener("hashchange", () => switchTo(window.location.hash === "#register" ? "register" : "login"));
paint();

// ---------- Password show/hide ----------
document.querySelectorAll("[data-toggle]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const input = document.getElementById(btn.dataset.toggle);
    const reveal = input.type === "password";
    input.type = reveal ? "text" : "password";
    btn.setAttribute("aria-label", reveal ? "Hide password" : "Show password");
  });
});

// ---------- Password rules shown while typing ----------
const regPassword = document.getElementById("regPassword");
const passwordHint = document.getElementById("passwordHint");
const rules = {
  length: (v) => v.length >= 8,
  letter: (v) => /[A-Za-z]/.test(v),
  number: (v) => /[0-9]/.test(v),
};
regPassword.addEventListener("input", () => {
  passwordHint.hidden = !regPassword.value;
  passwordHint.querySelectorAll("[data-rule]").forEach((el) => {
    el.classList.toggle("ok", rules[el.dataset.rule](regPassword.value));
  });
});

function setMessage(el, text, type = "error") {
  el.textContent = text;
  el.classList.toggle("success", type === "success");
}

function goToDashboard() {
  setTimeout(() => { window.location.href = "dashboard.html"; }, 600);
}

// ---------- Login ----------
document.getElementById("loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const msg = document.getElementById("loginMsg");
  const btn = document.getElementById("loginBtn");
  setMessage(msg, "");

  const email = document.getElementById("loginEmail").value.trim();
  const password = document.getElementById("loginPassword").value;
  if (!email || !password) return setMessage(msg, "Enter your email and password.");

  btn.disabled = true;
  btn.textContent = "Signing in...";
  try {
    const data = await apiRequest("/auth/login", "POST", { email, password }, false);
    saveSession(data);
    setMessage(msg, "Signed in. Taking you to your tasks...", "success");
    goToDashboard();
  } catch (error) {
    // 401 is deliberately vague about which field was wrong; anything else (rate limit, offline) is passed on
    setMessage(msg, error.status === 401 ? "Incorrect email or password." : error.message);
    btn.disabled = false;
    btn.textContent = "Sign in";
  }
});

// ---------- Register ----------
document.getElementById("registerForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const msg = document.getElementById("registerMsg");
  const btn = document.getElementById("registerBtn");
  setMessage(msg, "");

  const name = document.getElementById("regName").value.trim();
  const email = document.getElementById("regEmail").value.trim();
  const password = regPassword.value;

  if (!name || !email || !password) return setMessage(msg, "Please fill in all fields.");
  if (!Object.values(rules).every((check) => check(password))) {
    return setMessage(msg, "Password needs 8+ characters, a letter and a number.");
  }

  btn.disabled = true;
  btn.textContent = "Creating account...";
  try {
    const data = await apiRequest("/auth/register", "POST", { name, email, password }, false);
    saveSession(data);
    setMessage(msg, "Account created. Taking you to your tasks...", "success");
    goToDashboard();
  } catch (error) {
    setMessage(msg, error.message);
    btn.disabled = false;
    btn.textContent = "Create account";
  }
});

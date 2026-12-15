// Fetch wrapper: attaches the JWT (if any), parses the JSON reply and throws an Error
// carrying the server's message when the request fails.
async function apiRequest(endpoint, method = "GET", body = null, useAuth = true) {
  const headers = { "Content-Type": "application/json" };

  if (useAuth) {
    const token = localStorage.getItem("token");
    if (token) headers["Authorization"] = `Bearer ${token}`;
  }

  const config = { method, headers };
  if (body) config.body = JSON.stringify(body);

  const response = await fetch(`${window.APP_CONFIG.API_BASE_URL}${endpoint}`, config);

  let data = {};
  try {
    data = await response.json();
  } catch (e) {
    // the server answered with something that isn't JSON
  }

  if (!response.ok) {
    const error = new Error(data.message || "Something went wrong");
    error.status = response.status;
    throw error;
  }

  return data;
}

function saveSession(data) {
  localStorage.setItem("token", data.token);
  localStorage.setItem("user", JSON.stringify({ name: data.name, email: data.email }));
}

function clearSession() {
  localStorage.removeItem("token");
  localStorage.removeItem("user");
}

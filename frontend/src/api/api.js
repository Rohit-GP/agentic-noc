const API_URL =
  import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

async function request(endpoint, options = {}) {
  const token = localStorage.getItem("access_token");

  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_URL}${endpoint}`, {
    ...options,
    headers,
  });

  if (!response.ok) {
    let message = "Request failed";

    try {
      const data = await response.json();
      message =
        typeof data.detail === "string"
          ? data.detail
          : Array.isArray(data.detail)
          ? data.detail.map((d) => d.msg).join(", ")
          : message;
    } catch {
      // Ignore invalid JSON responses
    }

    const error = new Error(message);
    error.status = response.status;
    throw error;
  }

  if (response.status === 204) {
    return null;
  }

  return response.json();
}


// ===============================
// AUTH
// ===============================

export const login = (email, password) =>
  request("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({
      email,
      password,
    }),
  });

export const register = (name, email, password, role = "USER") =>
  request("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({ name, email, password, role }),
  });

export const getMe = () => request("/api/auth/me");

export const logout = () => request("/api/auth/logout", { method: "POST" });

// ===============================
// USERS / SETTINGS
// ===============================

export const updateMyProfile = (name, email, password) =>
  request("/api/users/me", {
    method: "PATCH",
    body: JSON.stringify({ name, email, ...(password ? { password } : {}) }),
  });

export const getUsers = () => request("/api/users");

export const updateUserRole = (userId, role) =>
  request(`/api/users/${userId}/role`, {
    method: "PATCH",
    body: JSON.stringify({ role }),
  });


// ===============================
// TARGETS
// ===============================

export const getTargets = () =>
  request("/api/targets");

export const getTarget = (targetId) =>
  request(`/api/targets/${targetId}`);

export const createTarget = (name, identifier, type = "SERVER") =>
  request("/api/targets", {
    method: "POST",
    body: JSON.stringify({ name, identifier, type }),
  });


// ===============================
// DIAGNOSIS JOBS
// ===============================

export const getDiagnosisJobs = () =>
  request("/api/diagnosis-jobs");

export const getUserDiagnosisJobs = (userId) =>
  request(`/api/diagnosis-jobs/user/${userId}`);

export const getDiagnosisJob = (jobId) =>
  request(`/api/diagnosis-jobs/${jobId}`);

export const createDiagnosis = (targetId) =>
  request("/api/diagnosis-jobs", {
    method: "POST",
    body: JSON.stringify({
      target_id: Number(targetId),
    }),
  });

export const getEvidence = (jobId) =>
  request(`/api/diagnosis-jobs/${jobId}/evidence`);

export const getHypotheses = (jobId) =>
  request(`/api/diagnosis-jobs/${jobId}/hypotheses`);


// ===============================
// APPROVAL
// ===============================

export const submitApproval = (
  jobId,
  decision,
  remediationAction
) =>
  request(`/api/diagnosis-jobs/${jobId}/approval`, {
    method: "POST",
    body: JSON.stringify({
      decision,
      remediation_action: remediationAction,
    }),
  });


// ===============================
// WEBSOCKET
// ===============================

export function createJobSocket(jobId) {
  const wsProtocol =
    window.location.protocol === "https:" ? "wss:" : "ws:";

  const backendHost =
    new URL(API_URL).host;

  const token = localStorage.getItem("access_token");
  const query = token ? `?token=${encodeURIComponent(token)}` : "";
  return new WebSocket(`${wsProtocol}//${backendHost}/ws/jobs/${jobId}${query}`);
}

// ===============================
// TOKEN HELPERS
// ===============================

export const setToken = (token) => localStorage.setItem("access_token", token);
export const clearToken = () => localStorage.removeItem("access_token");
export const hasToken = () => Boolean(localStorage.getItem("access_token"));

export { API_URL };

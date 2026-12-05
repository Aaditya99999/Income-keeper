const STORAGE_KEYS = {
  API_URL: 'ledgerflow_api_url',
  ACCESS_TOKEN: 'ledgerflow_access_token',
};

export function getApiConfig() {
  return {
    apiUrl: (localStorage.getItem(STORAGE_KEYS.API_URL) || '').trim(),
    accessToken: localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN) || '',
  };
}

export function saveApiConfig(apiUrl, accessToken) {
  localStorage.setItem(STORAGE_KEYS.API_URL, String(apiUrl || '').trim());
  localStorage.setItem(STORAGE_KEYS.ACCESS_TOKEN, String(accessToken || '').trim());
}

export function clearApiConfig() {
  localStorage.removeItem(STORAGE_KEYS.API_URL);
  localStorage.removeItem(STORAGE_KEYS.ACCESS_TOKEN);
}

async function callBackend(action, payload = {}, overrideConfig = null) {
  const config = overrideConfig || getApiConfig();
  if (!config.apiUrl) {
    throw new Error('Backend API URL is not configured. Go to Settings to connect Google Sheets.');
  }

  let response;
  try {
    response = await fetch(config.apiUrl, {
      method: 'POST',
      headers: {
        // text/plain avoids CORS preflight OPTIONS requests in Google Apps Script Web Apps
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify({
        action,
        token: config.accessToken || '',
        ...payload,
      }),
    });
  } catch (networkErr) {
    throw new Error(
      'Unable to reach Google Apps Script backend. Check your API URL and internet connection.'
    );
  }

  if (!response.ok) {
    throw new Error(`Backend returned HTTP ${response.status}`);
  }

  let json;
  try {
    json = await response.json();
  } catch {
    throw new Error(
      'Invalid response from Apps Script. Ensure Web App access is set properly and deployed.'
    );
  }

  if (!json.success) {
    throw new Error(json.message || 'Backend operation failed.');
  }

  return json;
}

export const api = {
  ping: (overrideConfig) => callBackend('ping', {}, overrideConfig),
  initDatabase: (overrideConfig) => callBackend('init', {}, overrideConfig),
  getBootstrap: () => callBackend('getBootstrap'),
  createSource: (payload) => callBackend('createSource', payload),
  updateSource: (payload) => callBackend('updateSource', payload),
  archiveSource: (payload) => callBackend('archiveSource', payload),
  addIncome: (payload) => callBackend('addIncome', payload),
  updateIncome: (payload) => callBackend('updateIncome', payload),
  deleteIncome: (payload) => callBackend('deleteIncome', payload),
  addExpense: (payload) => callBackend('addExpense', payload),
  updateExpense: (payload) => callBackend('updateExpense', payload),
  deleteExpense: (payload) => callBackend('deleteExpense', payload),
  updateSettings: (settings) => callBackend('updateSettings', { settings }),
};

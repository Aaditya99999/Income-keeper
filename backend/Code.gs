/**
 * Personal Income & Expense Tracker - Google Apps Script Backend
 *
 * Database: Google Sheets (4 sheets: IncomeSources, IncomeTransactions, Expenses, Settings)
 * Security: Optional ACCESS_TOKEN in Script Properties (recommended for private personal use).
 * Transport: JSON via doPost (text/plain to avoid CORS preflight) and doGet.
 */

const SHEETS = {
  SOURCES: 'IncomeSources',
  INCOME: 'IncomeTransactions',
  EXPENSES: 'Expenses',
  SETTINGS: 'Settings',
};

const HEADERS = {
  [SHEETS.SOURCES]: [
    'source_id',
    'source_name',
    'expected_income',
    'start_date',
    'end_date',
    'description',
    'color',
    'icon',
    'created_at',
    'updated_at',
    'archived',
  ],
  [SHEETS.INCOME]: [
    'transaction_id',
    'source_id',
    'amount',
    'transaction_date',
    'description',
    'created_at',
    'updated_at',
    'earning_name',
    'end_date',
  ],
  [SHEETS.EXPENSES]: [
    'expense_id',
    'expense_title',
    'amount',
    'expense_date',
    'source_id',
    'category',
    'description',
    'created_at',
    'updated_at',
  ],
  [SHEETS.SETTINGS]: ['setting_key', 'setting_value'],
};

const DEFAULT_SETTINGS = {
  currency: 'INR',
  theme: 'light',
  default_category: 'Food',
  allow_overdraft: 'false',
};

const VALID_CATEGORIES = [
  'Food',
  'Travel',
  'Shopping',
  'Bills',
  'Entertainment',
  'Health',
  'Education',
  'Other',
];

/**
 * Helper to run once from Apps Script editor if you want to set an access token
 * via code, or set ACCESS_TOKEN in Project Settings -> Script Properties.
 */
function configureAccessToken(token) {
  if (!token || String(token).trim().length < 6) {
    throw new Error('Access token must be at least 6 characters.');
  }
  PropertiesService.getScriptProperties().setProperty('ACCESS_TOKEN', String(token).trim());
}

/**
 * HTTP GET handler - supports ping, getBootstrap, getDashboard, getSources, etc.
 */
function doGet(e) {
  const params = (e && e.parameter) || {};
  const action = params.action || 'ping';
  return handleRequest_(action, params);
}

/**
 * HTTP POST handler - expects JSON body (sent as text/plain to avoid CORS preflight).
 */
function doPost(e) {
  try {
    const raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    const body = JSON.parse(raw);
    const action = body.action || '';
    return handleRequest_(action, body);
  } catch (err) {
    return jsonResponse_(false, 'Invalid JSON request body: ' + err.message);
  }
}

/**
 * Central request router with authentication, locking, and error handling.
 */
function handleRequest_(action, payload) {
  try {
    if (!verifyAccessToken_(payload.token)) {
      return jsonResponse_(false, 'Unauthorized: Invalid or missing access token.');
    }

    if (action === 'ping') {
      return jsonResponse_(true, 'Connected to Google Apps Script backend.', {
        timestamp: new Date().toISOString(),
        tokenConfigured: Boolean(getConfiguredToken_()),
      });
    }

    const lock = LockService.getScriptLock();
    lock.waitLock(15000);
    try {
      ensureDatabaseInitialized_();

      switch (action) {
        case 'init':
          return jsonResponse_(true, 'Database initialized successfully.', {
            tokenConfigured: Boolean(getConfiguredToken_()),
          });

        case 'getBootstrap':
          return jsonResponse_(true, 'Data loaded successfully.', buildBootstrapData_());

        case 'getDashboard':
          return jsonResponse_(true, 'Dashboard loaded.', buildBootstrapData_().dashboard);

        case 'getSources':
          return jsonResponse_(true, 'Income sources loaded.', buildBootstrapData_().sources);

        case 'createSource':
          return createSource_(payload);

        case 'updateSource':
          return updateSource_(payload);

        case 'archiveSource':
          return archiveSource_(payload);

        case 'getIncomeTransactions':
          return jsonResponse_(true, 'Income transactions loaded.', readSheetObjects_(SHEETS.INCOME));

        case 'addIncome':
          return addIncome_(payload);

        case 'updateIncome':
          return updateIncome_(payload);

        case 'deleteIncome':
          return deleteIncome_(payload);

        case 'getExpenses':
          return jsonResponse_(true, 'Expenses loaded.', readSheetObjects_(SHEETS.EXPENSES));

        case 'addExpense':
          return addExpense_(payload);

        case 'updateExpense':
          return updateExpense_(payload);

        case 'deleteExpense':
          return deleteExpense_(payload);

        case 'getReports':
          return jsonResponse_(true, 'Reports generated.', buildReportsData_(payload));

        case 'getSettings':
          return jsonResponse_(true, 'Settings loaded.', getSettingsMap_());

        case 'updateSettings':
          return updateSettings_(payload);

        default:
          return jsonResponse_(false, 'Unknown action: ' + action);
      }
    } finally {
      lock.releaseLock();
    }
  } catch (err) {
    return jsonResponse_(false, err.message || 'Unexpected server error.');
  }
}

/* ============================================================================
 * Authentication & Idempotency Helpers
 * ========================================================================== */

function getConfiguredToken_() {
  return PropertiesService.getScriptProperties().getProperty('ACCESS_TOKEN') || '';
}

function verifyAccessToken_(providedToken) {
  const expected = getConfiguredToken_();
  if (!expected) {
    return true; // No token configured yet
  }
  const actual = String(providedToken || '');
  if (actual.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) {
    diff |= expected.charCodeAt(i) ^ actual.charCodeAt(i);
  }
  return diff === 0;
}

function checkAndMarkRequestId_(requestId) {
  if (!requestId) return false;
  const cache = CacheService.getScriptCache();
  const key = 'req_' + String(requestId);
  if (cache.get(key)) {
    return true;
  }
  cache.put(key, '1', 120);
  return false;
}

/* ============================================================================
 * Database Initialization & Sheet Utilities
 * ========================================================================== */

function getSpreadsheet_() {
  return SpreadsheetApp.getActiveSpreadsheet();
}

function syncSheetHeaders_(sheet, sheetName) {
  const expectedHeaders = HEADERS[sheetName];
  if (!sheet || !expectedHeaders) return;
  const lastRow = sheet.getLastRow();
  if (lastRow === 0) {
    sheet.appendRow(expectedHeaders);
    sheet.getRange(1, 1, 1, expectedHeaders.length).setFontWeight('bold');
    sheet.setFrozenRows(1);
    return;
  }
  const lastCol = sheet.getLastColumn();
  const currentHeaders =
    lastCol > 0 ? sheet.getRange(1, 1, 1, lastCol).getValues()[0].map((h) => String(h).trim()) : [];
  const missing = expectedHeaders.filter((h) => currentHeaders.indexOf(h) === -1);
  if (missing.length > 0) {
    const startCol = currentHeaders.length + 1;
    sheet.getRange(1, startCol, 1, missing.length).setValues([missing]).setFontWeight('bold');
  }
}

function ensureDatabaseInitialized_() {
  const ss = getSpreadsheet_();
  Object.keys(HEADERS).forEach((sheetName) => {
    let sheet = ss.getSheetByName(sheetName);
    if (!sheet) {
      sheet = ss.insertSheet(sheetName);
    }
    syncSheetHeaders_(sheet, sheetName);
  });

  // Ensure default settings exist
  const settingsSheet = ss.getSheetByName(SHEETS.SETTINGS);
  const existing = getSettingsMap_();
  Object.keys(DEFAULT_SETTINGS).forEach((key) => {
    if (existing[key] === undefined) {
      settingsSheet.appendRow([key, DEFAULT_SETTINGS[key]]);
    }
  });
}

function readSheetObjects_(sheetName) {
  const ss = getSpreadsheet_();
  const sheet = ss.getSheetByName(sheetName);
  if (!sheet || sheet.getLastRow() <= 1) return [];

  const tz = ss.getSpreadsheetTimeZone() || 'Asia/Kolkata';
  const values = sheet.getDataRange().getValues();
  const headers = values[0].map((h) => String(h).trim());
  const rows = [];

  for (let i = 1; i < values.length; i++) {
    const row = values[i];
    if (row.every((cell) => cell === '' || cell === null)) continue;
    const obj = {};
    for (let c = 0; c < headers.length; c++) {
      const key = headers[c];
      let val = row[c];
      if (val instanceof Date) {
        if (key.indexOf('date') !== -1 && key !== 'created_at' && key !== 'updated_at') {
          val = Utilities.formatDate(val, tz, 'yyyy-MM-dd');
        } else {
          val = val.toISOString();
        }
      }
      obj[key] = val;
    }
    rows.push(obj);
  }
  return rows;
}

function findRowIndexById_(sheet, idColumnIndex, idValue) {
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return -1;
  const ids = sheet.getRange(2, idColumnIndex + 1, lastRow - 1, 1).getValues();
  for (let i = 0; i < ids.length; i++) {
    if (String(ids[i][0]) === String(idValue)) {
      return i + 2; // 1-based sheet row index
    }
  }
  return -1;
}

function writeRowAsTextDate_(sheet, rowIndex, rowValues) {
  const range = sheet.getRange(rowIndex, 1, 1, rowValues.length);
  range.setValues([rowValues]);
}

function appendRowObject_(sheetName, obj) {
  const ss = getSpreadsheet_();
  const sheet = ss.getSheetByName(sheetName);
  syncSheetHeaders_(sheet, sheetName);
  const headers = HEADERS[sheetName];
  const rowValues = headers.map((h) => (obj[h] !== undefined ? obj[h] : ''));
  sheet.appendRow(rowValues);
}

function updateRowObject_(sheetName, rowIndex, obj) {
  const ss = getSpreadsheet_();
  const sheet = ss.getSheetByName(sheetName);
  syncSheetHeaders_(sheet, sheetName);
  const headers = HEADERS[sheetName];
  const rowValues = headers.map((h) => (obj[h] !== undefined ? obj[h] : ''));
  writeRowAsTextDate_(sheet, rowIndex, rowValues);
}

/* ============================================================================
 * Validation & Formatting Helpers
 * ========================================================================== */

function round2_(num) {
  return Math.round((Number(num) + Number.EPSILON) * 100) / 100;
}

function parsePositiveAmount_(val, fieldName) {
  const num = Number(val);
  if (!isFinite(num) || num <= 0) {
    throw new Error(fieldName + ' must be a positive number.');
  }
  const rounded = round2_(num);
  if (rounded <= 0) {
    throw new Error(fieldName + ' must be at least 0.01.');
  }
  return rounded;
}

function parseOptionalNonNegativeAmount_(val, fieldName) {
  if (val === '' || val === null || val === undefined) return 0;
  const num = Number(val);
  if (!isFinite(num) || num < 0) {
    throw new Error(fieldName + ' must be zero or a positive number.');
  }
  return round2_(num);
}

function validateDateString_(val, fieldName) {
  const str = String(val || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    throw new Error(fieldName + ' must be a valid YYYY-MM-DD date.');
  }
  return str;
}

function todayDateString_() {
  const ss = getSpreadsheet_();
  const tz = ss.getSpreadsheetTimeZone() || 'Asia/Kolkata';
  return Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
}

function computeSourceStatus_(startDate, endDate, todayStr) {
  if (todayStr < startDate) return 'upcoming';
  if (todayStr > endDate) return 'completed';
  return 'active';
}

function isTruthy_(val) {
  return val === true || String(val).toLowerCase() === 'true';
}

/* ============================================================================
 * Core Balance & Bootstrap Computation (Single Source of Truth)
 * ========================================================================== */

function buildBootstrapData_() {
  const rawSources = readSheetObjects_(SHEETS.SOURCES);
  const rawIncome = readSheetObjects_(SHEETS.INCOME);
  const rawExpenses = readSheetObjects_(SHEETS.EXPENSES);
  const settings = getSettingsMap_();
  const todayStr = todayDateString_();
  const monthPrefix = todayStr.slice(0, 7);

  const incomeBySource = {};
  const expenseBySource = {};
  let totalIncome = 0;
  let totalExpenses = 0;
  let todayExpenses = 0;
  let monthExpenses = 0;

  const incomeTransactions = rawIncome.map((tx) => {
    const amount = round2_(Number(tx.amount) || 0);
    totalIncome = round2_(totalIncome + amount);
    incomeBySource[tx.source_id] = round2_((incomeBySource[tx.source_id] || 0) + amount);
    return {
      ...tx,
      amount,
      transaction_date: String(tx.transaction_date || ''),
      earning_name: String(tx.earning_name || ''),
      end_date: String(tx.end_date || ''),
    };
  });

  const expenses = rawExpenses.map((exp) => {
    const amount = round2_(Number(exp.amount) || 0);
    const expDate = String(exp.expense_date || '');
    totalExpenses = round2_(totalExpenses + amount);
    expenseBySource[exp.source_id] = round2_((expenseBySource[exp.source_id] || 0) + amount);
    if (expDate === todayStr) todayExpenses = round2_(todayExpenses + amount);
    if (expDate.slice(0, 7) === monthPrefix) monthExpenses = round2_(monthExpenses + amount);
    return {
      ...exp,
      amount,
      expense_date: expDate,
    };
  });

  const sources = rawSources.map((src) => {
    const received = incomeBySource[src.source_id] || 0;
    const spent = expenseBySource[src.source_id] || 0;
    const balance = round2_(received - spent);
    const archived = isTruthy_(src.archived);
    const startDate = String(src.start_date || '');
    const endDate = String(src.end_date || '');
    return {
      ...src,
      expected_income: round2_(Number(src.expected_income) || 0),
      start_date: startDate,
      end_date: endDate,
      archived,
      status: computeSourceStatus_(startDate, endDate, todayStr),
      received_income: received,
      total_expenses: spent,
      remaining_balance: balance,
    };
  });

  const activeCount = sources.filter((s) => !s.archived && s.status === 'active').length;
  const upcomingCount = sources.filter((s) => !s.archived && s.status === 'upcoming').length;
  const completedCount = sources.filter((s) => !s.archived && s.status === 'completed').length;
  const totalSourcesCount = sources.filter((s) => !s.archived).length;

  return {
    sources,
    incomeTransactions,
    expenses,
    settings,
    dashboard: {
      totalIncome,
      totalExpenses,
      remainingBalance: round2_(totalIncome - totalExpenses),
      totalSources: totalSourcesCount,
      activeSources: activeCount,
      upcomingSources: upcomingCount,
      completedSources: completedCount,
      todayExpenses,
      monthExpenses,
      todayDate: todayStr,
    },
    tokenConfigured: Boolean(getConfiguredToken_()),
  };
}

function getSourceBalanceMap_() {
  const data = buildBootstrapData_();
  const map = {};
  data.sources.forEach((s) => {
    map[s.source_id] = s;
  });
  return { map, settings: data.settings };
}

/* ============================================================================
 * Income Source Operations
 * ========================================================================== */

function createSource_(payload) {
  if (checkAndMarkRequestId_(payload.request_id)) {
    return jsonResponse_(false, 'Duplicate submission detected.');
  }

  const name = String(payload.source_name || '').trim();
  if (!name) throw new Error('Income source name is required.');

  const expectedIncome = parseOptionalNonNegativeAmount_(payload.expected_income, 'Expected income');
  const startDate = validateDateString_(payload.start_date, 'Start date');
  const endDate = validateDateString_(payload.end_date, 'End date');
  if (endDate < startDate) {
    throw new Error('End date must be on or after start date.');
  }

  const now = new Date().toISOString();
  const newSource = {
    source_id: 'src_' + Utilities.getUuid().slice(0, 12),
    source_name: name,
    expected_income: expectedIncome,
    start_date: startDate,
    end_date: endDate,
    description: String(payload.description || '').trim(),
    color: String(payload.color || '#2563eb').trim(),
    icon: String(payload.icon || 'Briefcase').trim(),
    created_at: now,
    updated_at: now,
    archived: 'false',
  };

  appendRowObject_(SHEETS.SOURCES, newSource);
  return jsonResponse_(true, 'Income source created successfully.', buildBootstrapData_());
}

function updateSource_(payload) {
  const sourceId = String(payload.source_id || '').trim();
  if (!sourceId) throw new Error('source_id is required.');

  const ss = getSpreadsheet_();
  const sheet = ss.getSheetByName(SHEETS.SOURCES);
  const rowIndex = findRowIndexById_(sheet, 0, sourceId);
  if (rowIndex === -1) throw new Error('Income source not found.');

  const existing = readSheetObjects_(SHEETS.SOURCES).find((s) => s.source_id === sourceId);
  const name = String(payload.source_name || '').trim();
  if (!name) throw new Error('Income source name is required.');

  const expectedIncome = parseOptionalNonNegativeAmount_(payload.expected_income, 'Expected income');
  const startDate = validateDateString_(payload.start_date, 'Start date');
  const endDate = validateDateString_(payload.end_date, 'End date');
  if (endDate < startDate) {
    throw new Error('End date must be on or after start date.');
  }

  const updated = {
    source_id: sourceId,
    source_name: name,
    expected_income: expectedIncome,
    start_date: startDate,
    end_date: endDate,
    description: String(payload.description || '').trim(),
    color: String(payload.color || existing.color || '#2563eb').trim(),
    icon: String(payload.icon || existing.icon || 'Briefcase').trim(),
    created_at: existing.created_at,
    updated_at: new Date().toISOString(),
    archived: isTruthy_(existing.archived) ? 'true' : 'false',
  };

  updateRowObject_(SHEETS.SOURCES, rowIndex, updated);
  return jsonResponse_(true, 'Income source updated successfully.', buildBootstrapData_());
}

function archiveSource_(payload) {
  const sourceId = String(payload.source_id || '').trim();
  if (!sourceId) throw new Error('source_id is required.');

  const ss = getSpreadsheet_();
  const sheet = ss.getSheetByName(SHEETS.SOURCES);
  const rowIndex = findRowIndexById_(sheet, 0, sourceId);
  if (rowIndex === -1) throw new Error('Income source not found.');

  const existing = readSheetObjects_(SHEETS.SOURCES).find((s) => s.source_id === sourceId);
  const hasIncome = readSheetObjects_(SHEETS.INCOME).some((t) => t.source_id === sourceId);
  const hasExpenses = readSheetObjects_(SHEETS.EXPENSES).some((e) => e.source_id === sourceId);

  // If no transactions exist and permanent delete requested, delete row; otherwise archive safely
  if (!hasIncome && !hasExpenses && payload.hardDeleteIfEmpty === true) {
    sheet.deleteRow(rowIndex);
    return jsonResponse_(true, 'Empty income source deleted.', buildBootstrapData_());
  }

  const updated = {
    ...existing,
    archived: payload.archived === false ? 'false' : 'true',
    updated_at: new Date().toISOString(),
  };
  updateRowObject_(SHEETS.SOURCES, rowIndex, updated);
  const msg =
    updated.archived === 'true'
      ? 'Income source archived safely (transaction history preserved).'
      : 'Income source restored.';
  return jsonResponse_(true, msg, buildBootstrapData_());
}

/* ============================================================================
 * Income Transaction Operations
 * ========================================================================== */

function addIncome_(payload) {
  if (checkAndMarkRequestId_(payload.request_id)) {
    return jsonResponse_(false, 'Duplicate submission detected.');
  }

  const sourceId = String(payload.source_id || '').trim();
  const { map } = getSourceBalanceMap_();
  const source = map[sourceId];
  if (!source) throw new Error('Selected income source does not exist.');
  if (source.archived) throw new Error('Cannot add income to an archived source.');

  const amount = parsePositiveAmount_(payload.amount, 'Amount');
  const txDate = validateDateString_(payload.transaction_date, 'Transaction date');
  const endDateRaw = String(payload.end_date || '').trim();
  const endDate = endDateRaw ? validateDateString_(endDateRaw, 'End date') : '';
  if (endDate && endDate < txDate) {
    throw new Error('End date cannot be before date received.');
  }
  const now = new Date().toISOString();

  const tx = {
    transaction_id: 'inc_' + Utilities.getUuid().slice(0, 12),
    source_id: sourceId,
    amount,
    transaction_date: txDate,
    description: String(payload.description || '').trim(),
    created_at: now,
    updated_at: now,
    earning_name: String(payload.earning_name || '').trim(),
    end_date: endDate,
  };

  appendRowObject_(SHEETS.INCOME, tx);
  return jsonResponse_(true, 'Income added successfully.', buildBootstrapData_());
}

function updateIncome_(payload) {
  const txId = String(payload.transaction_id || '').trim();
  if (!txId) throw new Error('transaction_id is required.');

  const ss = getSpreadsheet_();
  const sheet = ss.getSheetByName(SHEETS.INCOME);
  const rowIndex = findRowIndexById_(sheet, 0, txId);
  if (rowIndex === -1) throw new Error('Income transaction not found.');

  const existing = readSheetObjects_(SHEETS.INCOME).find((t) => t.transaction_id === txId);
  const newSourceId = String(payload.source_id || '').trim();
  const newAmount = parsePositiveAmount_(payload.amount, 'Amount');
  const txDate = validateDateString_(payload.transaction_date, 'Transaction date');
  const endDateRaw = String(payload.end_date || '').trim();
  const endDate = endDateRaw ? validateDateString_(endDateRaw, 'End date') : '';
  if (endDate && endDate < txDate) {
    throw new Error('End date cannot be before date received.');
  }

  const { map, settings } = getSourceBalanceMap_();
  if (!map[newSourceId]) throw new Error('Selected income source does not exist.');

  // Check if reducing/moving this income would violate overdraft rule on the old source
  const allowOverdraft = isTruthy_(settings.allow_overdraft);
  if (!allowOverdraft) {
    const oldSource = map[existing.source_id];
    const oldAmount = round2_(Number(existing.amount) || 0);
    if (existing.source_id === newSourceId) {
      const projectedBalance = round2_(oldSource.remaining_balance - oldAmount + newAmount);
      if (projectedBalance < 0) {
        throw new Error(
          'Cannot reduce income below already spent expenses (' + oldSource.total_expenses + ').'
        );
      }
    } else if (oldSource) {
      const projectedOldBalance = round2_(oldSource.remaining_balance - oldAmount);
      if (projectedOldBalance < 0) {
        throw new Error(
          'Cannot move income away from "' +
            oldSource.source_name +
            '" because expenses already depend on this balance.'
        );
      }
    }
  }

  const updated = {
    transaction_id: txId,
    source_id: newSourceId,
    amount: newAmount,
    transaction_date: txDate,
    description: String(payload.description || '').trim(),
    created_at: existing.created_at,
    updated_at: new Date().toISOString(),
    earning_name: String(payload.earning_name || '').trim(),
    end_date: endDate,
  };

  updateRowObject_(SHEETS.INCOME, rowIndex, updated);
  return jsonResponse_(true, 'Income transaction updated.', buildBootstrapData_());
}

function deleteIncome_(payload) {
  const txId = String(payload.transaction_id || '').trim();
  if (!txId) throw new Error('transaction_id is required.');

  const ss = getSpreadsheet_();
  const sheet = ss.getSheetByName(SHEETS.INCOME);
  const rowIndex = findRowIndexById_(sheet, 0, txId);
  if (rowIndex === -1) throw new Error('Income transaction not found.');

  const existing = readSheetObjects_(SHEETS.INCOME).find((t) => t.transaction_id === txId);
  const { map, settings } = getSourceBalanceMap_();
  const allowOverdraft = isTruthy_(settings.allow_overdraft);

  if (!allowOverdraft && map[existing.source_id]) {
    const projectedBalance = round2_(
      map[existing.source_id].remaining_balance - (Number(existing.amount) || 0)
    );
    if (projectedBalance < 0) {
      throw new Error(
        'Cannot delete this income because expenses have already been deducted from its balance.'
      );
    }
  }

  sheet.deleteRow(rowIndex);
  return jsonResponse_(true, 'Income transaction deleted.', buildBootstrapData_());
}

/* ============================================================================
 * Expense Operations
 * ========================================================================== */

function addExpense_(payload) {
  if (checkAndMarkRequestId_(payload.request_id)) {
    return jsonResponse_(false, 'Duplicate submission detected.');
  }

  const title = String(payload.expense_title || '').trim();
  if (!title) throw new Error('Expense title is required.');

  const amount = parsePositiveAmount_(payload.amount, 'Expense amount');
  const expenseDate = validateDateString_(payload.expense_date, 'Expense date');
  const sourceId = String(payload.source_id || '').trim();
  const category = String(payload.category || 'Other').trim();
  if (VALID_CATEGORIES.indexOf(category) === -1) {
    throw new Error('Invalid expense category.');
  }

  const { map, settings } = getSourceBalanceMap_();
  const source = map[sourceId];
  if (!source) throw new Error('Selected income source does not exist.');
  if (source.archived) throw new Error('Cannot deduct expense from an archived source.');

  const allowOverdraft = isTruthy_(settings.allow_overdraft);
  if (!allowOverdraft && amount > source.remaining_balance) {
    throw new Error(
      'Insufficient balance in "' +
        source.source_name +
        '". Available: ' +
        source.remaining_balance.toFixed(2)
    );
  }

  const now = new Date().toISOString();
  const expense = {
    expense_id: 'exp_' + Utilities.getUuid().slice(0, 12),
    expense_title: title,
    amount,
    expense_date: expenseDate,
    source_id: sourceId,
    category,
    description: String(payload.description || '').trim(),
    created_at: now,
    updated_at: now,
  };

  appendRowObject_(SHEETS.EXPENSES, expense);
  return jsonResponse_(true, 'Expense added successfully.', buildBootstrapData_());
}

function updateExpense_(payload) {
  const expenseId = String(payload.expense_id || '').trim();
  if (!expenseId) throw new Error('expense_id is required.');

  const ss = getSpreadsheet_();
  const sheet = ss.getSheetByName(SHEETS.EXPENSES);
  const rowIndex = findRowIndexById_(sheet, 0, expenseId);
  if (rowIndex === -1) throw new Error('Expense not found.');

  const existing = readSheetObjects_(SHEETS.EXPENSES).find((e) => e.expense_id === expenseId);
  const title = String(payload.expense_title || '').trim();
  if (!title) throw new Error('Expense title is required.');

  const newAmount = parsePositiveAmount_(payload.amount, 'Expense amount');
  const expenseDate = validateDateString_(payload.expense_date, 'Expense date');
  const newSourceId = String(payload.source_id || '').trim();
  const category = String(payload.category || 'Other').trim();
  if (VALID_CATEGORIES.indexOf(category) === -1) {
    throw new Error('Invalid expense category.');
  }

  const { map, settings } = getSourceBalanceMap_();
  const targetSource = map[newSourceId];
  if (!targetSource) throw new Error('Selected income source does not exist.');

  const allowOverdraft = isTruthy_(settings.allow_overdraft);
  if (!allowOverdraft) {
    const availableForTarget =
      existing.source_id === newSourceId
        ? round2_(targetSource.remaining_balance + (Number(existing.amount) || 0))
        : targetSource.remaining_balance;

    if (newAmount > availableForTarget) {
      throw new Error(
        'Insufficient balance in "' +
          targetSource.source_name +
          '". Available: ' +
          availableForTarget.toFixed(2)
      );
    }
  }

  const updated = {
    expense_id: expenseId,
    expense_title: title,
    amount: newAmount,
    expense_date: expenseDate,
    source_id: newSourceId,
    category,
    description: String(payload.description || '').trim(),
    created_at: existing.created_at,
    updated_at: new Date().toISOString(),
  };

  updateRowObject_(SHEETS.EXPENSES, rowIndex, updated);
  return jsonResponse_(true, 'Expense updated successfully.', buildBootstrapData_());
}

function deleteExpense_(payload) {
  const expenseId = String(payload.expense_id || '').trim();
  if (!expenseId) throw new Error('expense_id is required.');

  const ss = getSpreadsheet_();
  const sheet = ss.getSheetByName(SHEETS.EXPENSES);
  const rowIndex = findRowIndexById_(sheet, 0, expenseId);
  if (rowIndex === -1) throw new Error('Expense not found.');

  sheet.deleteRow(rowIndex);
  return jsonResponse_(true, 'Expense deleted and balance restored.', buildBootstrapData_());
}

/* ============================================================================
 * Reports & Settings
 * ========================================================================== */

function buildReportsData_(payload) {
  const data = buildBootstrapData_();
  const startDate = payload.start_date ? validateDateString_(payload.start_date, 'Start date') : '';
  const endDate = payload.end_date ? validateDateString_(payload.end_date, 'End date') : '';

  const filteredIncome = data.incomeTransactions.filter((t) => {
    if (startDate && t.transaction_date < startDate) return false;
    if (endDate && t.transaction_date > endDate) return false;
    return true;
  });

  const filteredExpenses = data.expenses.filter((e) => {
    if (startDate && e.expense_date < startDate) return false;
    if (endDate && e.expense_date > endDate) return false;
    return true;
  });

  const totalIncome = round2_(filteredIncome.reduce((sum, t) => sum + t.amount, 0));
  const totalExpenses = round2_(filteredExpenses.reduce((sum, e) => sum + e.amount, 0));

  return {
    totalIncome,
    totalExpenses,
    netBalance: round2_(totalIncome - totalExpenses),
    incomeCount: filteredIncome.length,
    expenseCount: filteredExpenses.length,
  };
}

function getSettingsMap_() {
  const rows = readSheetObjects_(SHEETS.SETTINGS);
  const map = { ...DEFAULT_SETTINGS };
  rows.forEach((r) => {
    if (r.setting_key) {
      map[String(r.setting_key)] = String(r.setting_value);
    }
  });
  return map;
}

function updateSettings_(payload) {
  const ss = getSpreadsheet_();
  const sheet = ss.getSheetByName(SHEETS.SETTINGS);
  const updates = payload.settings || {};
  const allowedKeys = Object.keys(DEFAULT_SETTINGS);

  const values = sheet.getDataRange().getValues();
  const keyToRow = {};
  for (let i = 1; i < values.length; i++) {
    keyToRow[String(values[i][0])] = i + 1;
  }

  Object.keys(updates).forEach((key) => {
    if (allowedKeys.indexOf(key) === -1) return;
    const val = String(updates[key]);
    if (keyToRow[key]) {
      sheet.getRange(keyToRow[key], 2).setValue(val);
    } else {
      sheet.appendRow([key, val]);
    }
  });

  return jsonResponse_(true, 'Settings updated successfully.', getSettingsMap_());
}

function jsonResponse_(success, message, data) {
  const output = {
    success: Boolean(success),
    message: String(message || ''),
    data: data !== undefined ? data : null,
  };
  return ContentService.createTextOutput(JSON.stringify(output)).setMimeType(
    ContentService.MimeType.JSON
  );
}

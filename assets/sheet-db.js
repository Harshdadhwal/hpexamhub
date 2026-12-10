/**
 * HP Exam Hub - Google Sheets Static CMS Loader (/assets/sheet-db.js)
 * Fetches live CSV data from a public Google Sheet (via gviz CSV or Publish-to-Web CSV),
 * merges updates over local /data/*.json fallbacks, caches in sessionStorage,
 * and dynamically hydrates current affairs, daily quizzes, mock tests, govt jobs, books, papers, links, and settings.
 */
(function (window) {
  'use strict';

  var CONFIG = window.HPEXAMHUB_CONFIG || {};
  var CACHE_PREFIX = 'hpexamhub_sheet_v4_';
  var lastFetchMeta = {};

  function extractSheetId(input) {
    var val = String(input || '').trim();
    if (!val) return '';
    var m = val.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]{15,})/);
    if (m && m[1]) return m[1];
    var qm = val.match(/[?&](?:key|id)=([a-zA-Z0-9_-]{15,})/);
    if (qm && qm[1]) return qm[1];
    return val.split('/')[0].split('?')[0].trim();
  }

  function parseBoolean(val, defaultVal) {
    if (val === true || val === false) return val;
    var s = String(val === undefined || val === null ? '' : val).trim().toLowerCase();
    if (s === 'true' || s === 'yes' || s === '1') return true;
    if (s === 'false' || s === 'no' || s === '0') return false;
    return defaultVal;
  }

  function parseCSV(text) {
    if (!text) return [];
    var rows = [];
    var row = [];
    var field = '';
    var inQuotes = false;

    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      var next = text[i + 1];

      if (inQuotes) {
        if (ch === '"' && next === '"') {
          field += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          field += ch;
        }
      } else {
        if (ch === '"') {
          inQuotes = true;
        } else if (ch === ',') {
          row.push(field.trim());
          field = '';
        } else if (ch === '\r' && next === '\n') {
          row.push(field.trim());
          rows.push(row);
          row = [];
          field = '';
          i++;
        } else if (ch === '\n' || ch === '\r') {
          row.push(field.trim());
          rows.push(row);
          row = [];
          field = '';
        } else {
          field += ch;
        }
      }
    }
    if (field.length > 0 || row.length > 0) {
      row.push(field.trim());
      rows.push(row);
    }

    if (rows.length < 2) return [];
    var headers = rows[0].map(function (h) {
      return h.replace(/^\uFEFF/, '').trim();
    });

    var result = [];
    for (var r = 1; r < rows.length; r++) {
      var cells = rows[r];
      if (!cells || cells.every(function (c) { return c === ''; })) continue;
      var obj = {};
      for (var c = 0; c < headers.length; c++) {
        if (headers[c]) {
          obj[headers[c]] = cells[c] !== undefined ? cells[c] : '';
        }
      }
      result.push(obj);
    }
    return result;
  }

  function getSheetCsvUrl(tabKey, overrideSheetId) {
    var pubUrls = CONFIG.publishedCsvUrls || {};
    if (!overrideSheetId && pubUrls[tabKey]) {
      return pubUrls[tabKey];
    }
    var rawId = overrideSheetId || CONFIG.googleSheetId || '';
    var sheetId = extractSheetId(rawId);
    if (!sheetId) return null;
    var tabName = (CONFIG.tabs && CONFIG.tabs[tabKey]) || tabKey;
    return 'https://docs.google.com/spreadsheets/d/' + encodeURIComponent(sheetId) +
      '/gviz/tq?tqx=out:csv&headers=1&sheet=' + encodeURIComponent(tabName);
  }

  function shouldBypassCache(options) {
    if (options && options.bypassCache) return true;
    return window.location.search.indexOf('refresh=1') !== -1;
  }

  function getCached(key, options) {
    if (shouldBypassCache(options)) return null;
    try {
      var raw = sessionStorage.getItem(CACHE_PREFIX + key);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      var maxAgeMs = ((CONFIG.cacheMinutes || 5) * 60 * 1000);
      if (Date.now() - parsed.ts > maxAgeMs) return null;
      return parsed.data;
    } catch (e) {
      return null;
    }
  }

  function setCached(key, data) {
    try {
      sessionStorage.setItem(CACHE_PREFIX + key, JSON.stringify({ ts: Date.now(), data: data }));
    } catch (e) {
      // Ignore storage quota errors
    }
  }

  async function fetchSheetTab(tabKey, overrideSheetId, options) {
    var url = getSheetCsvUrl(tabKey, overrideSheetId);
    var resolvedId = extractSheetId(overrideSheetId || CONFIG.googleSheetId || '');
    if (!url) {
      lastFetchMeta[tabKey] = {
        ok: false,
        reason: 'NO_SHEET_ID',
        message: 'googleSheetId is blank in /assets/sheet-config.js'
      };
      return null;
    }

    var cacheKey = (resolvedId || 'default') + '_' + tabKey;
    var cached = getCached(cacheKey, options);
    if (cached) {
      lastFetchMeta[tabKey] = { ok: true, cached: true, url: url, rowCount: cached.length };
      return cached;
    }

    try {
      var res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) {
        lastFetchMeta[tabKey] = {
          ok: false,
          reason: 'HTTP_' + res.status,
          url: url,
          message: 'Google Sheets returned HTTP ' + res.status + ' (make sure the tab exists)'
        };
        throw new Error('HTTP ' + res.status);
      }
      var csv = await res.text();
      if (!csv || csv.trim().charAt(0) === '<') {
        lastFetchMeta[tabKey] = {
          ok: false,
          reason: 'NOT_PUBLIC_OR_HTML',
          url: url,
          message: 'Google returned HTML instead of CSV. Ensure Share is "Anyone with the link" (Viewer).'
        };
        return null;
      }
      var rows = parseCSV(csv);
      var headers = rows.length ? Object.keys(rows[0]) : [];
      lastFetchMeta[tabKey] = {
        ok: true,
        cached: false,
        url: url,
        sheetId: resolvedId,
        rowCount: rows.length,
        headers: headers
      };
      if (rows.length > 0) {
        setCached(cacheKey, rows);
      }
      return rows;
    } catch (err) {
      if (!lastFetchMeta[tabKey]) {
        lastFetchMeta[tabKey] = {
          ok: false,
          reason: 'NETWORK_OR_CORS',
          url: url,
          message: err.message
        };
      }
      console.warn('[SheetDB] Could not load tab "' + tabKey + '":', err.message);
      return null;
    }
  }

  async function fetchLocalJson(path) {
    try {
      var res = await fetch(path);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return await res.json();
    } catch (err) {
      console.warn('[SheetDB] Could not load fallback JSON "' + path + '":', err.message);
      return null;
    }
  }

  async function getSettings() {
    var base = Object.assign({}, CONFIG.monetization || {});
    var sheetRows = await fetchSheetTab('settings');
    if (sheetRows && sheetRows.length) {
      sheetRows.forEach(function (row) {
        var settingKey = row.key || row.setting || row.name || row.d;
        var settingVal = row.value !== undefined ? row.value : (Object.values(row)[1]);
        if (settingKey) {
          var keyClean = String(settingKey).trim();
          var valClean = settingVal;
          var lower = String(valClean === undefined || valClean === null ? '' : valClean).trim().toLowerCase();
          if (lower === 'true') valClean = true;
          else if (lower === 'false') valClean = false;
          if (keyClean === 'upiId' && (lower === 'yourname@okicici' || lower === 'yourupi@okicici' || lower === 'example@okicici')) {
            valClean = '';
          }
          base[keyClean] = valClean;
        }
      });
    }
    return base;
  }

  function mergeArrayByKey(localArr, sheetArr, keyField) {
    var merged = [];
    var map = {};
    (localArr || []).forEach(function (item) {
      var k = item[keyField];
      var copy = Object.assign({}, item);
      map[k] = copy;
      merged.push(copy);
    });
    (sheetArr || []).forEach(function (row) {
      var k = row[keyField];
      if (!k) return;
      if (map[k]) {
        Object.keys(row).forEach(function (prop) {
          if (row[prop] !== undefined && row[prop] !== '') {
            map[k][prop] = row[prop];
          }
        });
      } else {
        var copy = Object.assign({}, row);
        map[k] = copy;
        merged.unshift(copy);
      }
    });
    return merged;
  }

  function parseQuestionRow(q, idx) {
    var correctIdx = parseInt(q.correct_index, 10);
    if (isNaN(correctIdx)) {
      var letter = String(q.correct_index || 'A').trim().toUpperCase();
      correctIdx = { A: 0, B: 1, C: 2, D: 3 }[letter] || 0;
    }
    return {
      id: q.question_id || ('sq_' + idx),
      section: q.section || 'General',
      text: q.question_text,
      options: [q.option_a, q.option_b, q.option_c, q.option_d].filter(function (x) { return x !== undefined && x !== ''; }),
      correct: correctIdx,
      explanation: q.explanation || ''
    };
  }

  async function getCurrentAffairs() {
    var sheetRows = await fetchSheetTab('currentAffairs');
    if (!sheetRows || !sheetRows.length) return [];
    return sheetRows
      .filter(function (item) {
        return (item.id || item.title) && parseBoolean(item.active, true);
      })
      .sort(function (a, b) {
        return String(b.date || '').localeCompare(String(a.date || ''));
      });
  }

  async function getDailyQuizzes() {
    var sheetQuizzes = await fetchSheetTab('dailyQuizzes');
    var sheetQuestions = await fetchSheetTab('questions');

    var quizzes = (sheetQuizzes || [])
      .filter(function (q) { return q.quiz_id && parseBoolean(q.active, true); })
      .map(function (q) {
        return {
          id: q.quiz_id,
          quiz_id: q.quiz_id,
          title: q.title || q.quiz_id,
          date: q.date || '',
          category: q.category || 'Daily Quiz',
          description: q.description || '',
          durationMinutes: Number(q.duration_minutes) || 10,
          questions: []
        };
      });

    var quizMap = {};
    quizzes.forEach(function (qz) { quizMap[qz.id] = qz; });

    if (sheetQuestions && sheetQuestions.length) {
      sheetQuestions.forEach(function (q, idx) {
        if (!q.question_text) return;
        var isQuizExam = (q.exam_id === 'daily-quiz' || q.exam_id === 'current-affairs');
        var target = quizMap[q.test_id];
        if (!target && isQuizExam && q.test_id) {
          // Auto-create daily quiz card if owner added questions under exam_id='daily-quiz' or 'current-affairs' without a daily_quizzes row
          target = {
            id: q.test_id,
            quiz_id: q.test_id,
            title: q.test_id.replace(/-/g, ' ').replace(/\b\w/g, function (c) { return c.toUpperCase(); }),
            date: '',
            category: q.section || 'Daily Quiz',
            description: 'Daily practice questions from Google Sheets.',
            durationMinutes: 10,
            questions: []
          };
          quizMap[q.test_id] = target;
          quizzes.unshift(target);
        }
        if (!target) return;
        var qObj = parseQuestionRow(q, idx);
        var existingIdx = target.questions.findIndex(function (item) { return item.id === qObj.id; });
        if (existingIdx !== -1) target.questions[existingIdx] = qObj;
        else target.questions.push(qObj);
      });
    }

    return quizzes.sort(function (a, b) {
      return String(b.date || '').localeCompare(String(a.date || ''));
    });
  }

  function groupQuestionsIntoSections(flatList) {
    var order = ['Hindi', 'English', 'Numerical Ability', 'General Awareness'];
    var map = {};
    var keys = [];
    (flatList || []).forEach(function (q) {
      var sec = q.section || 'General';
      if (!map[sec]) {
        map[sec] = [];
        keys.push(sec);
      }
      map[sec].push(q);
    });
    keys.sort(function (a, b) {
      var ia = order.indexOf(a);
      var ib = order.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return 0;
    });
    return keys.map(function (sec) {
      return { name: sec, title: sec, questions: map[sec] };
    });
  }

  async function getTestQuestionsFromSheet(examId, testId, fallbackJsonUrl) {
    var sheetQuestions = await fetchSheetTab('questions');
    var matchedSheet = [];
    if (sheetQuestions && sheetQuestions.length) {
      sheetQuestions.forEach(function (q, idx) {
        if (q.exam_id === examId && q.test_id === testId && q.question_text) {
          matchedSheet.push(parseQuestionRow(q, idx));
        }
      });
    }

    if (matchedSheet.length > 0) {
      return {
        source: 'google-sheet',
        durationMinutes: 120,
        flatQuestions: matchedSheet,
        sections: groupQuestionsIntoSections(matchedSheet)
      };
    }

    if (fallbackJsonUrl) {
      var pyq = await fetchLocalJson(fallbackJsonUrl);
      if (pyq && Array.isArray(pyq.sections)) {
        var flat = [];
        var secs = pyq.sections.map(function (sec) {
          var secTitle = sec.title || sec.name || 'General';
          var qs = (sec.questions || []).map(function (q, idx) {
            var item = {
              id: q.id || ('pyq_' + (flat.length + 1) + '_' + idx),
              section: secTitle,
              text: q.text,
              options: q.options || [],
              correct: Number(q.correct) || 0,
              explanation: q.explanation || ''
            };
            flat.push(item);
            return item;
          });
          return { name: secTitle, title: secTitle, questions: qs };
        });
        return {
          source: 'local',
          durationMinutes: Number(pyq.duration) || 120,
          flatQuestions: flat,
          sections: secs
        };
      }
    }

    return { source: 'local', durationMinutes: 120, flatQuestions: [], sections: [] };
  }

  async function getJbt2025Bundle() {
    var res = await getTestQuestionsFromSheet(
      'hp-jbt',
      'jbt-2025-full',
      '/entrance-exams/jbt/jbt-papers/pyq-2025.json'
    );
    var sheetTests = await fetchSheetTab('mockTests');
    var title = 'HP JBT 2025 Full Solved Paper (' + res.flatQuestions.length + ' Qs)';
    var subtitle = 'Hindi, English, Numerical Ability & General Awareness (Full 120-min Paper)';
    var duration = res.durationMinutes || 120;

    if (sheetTests && sheetTests.length) {
      var row = sheetTests.find(function (t) { return t.test_id === 'jbt-2025-full'; });
      if (row) {
        if (row.title) title = row.title;
        if (row.subtitle) subtitle = row.subtitle;
        if (row.duration_minutes) duration = Number(row.duration_minutes) || duration;
      }
    }

    return {
      id: 'jbt-2025-full',
      examId: 'hp-jbt',
      examName: 'HP JBT Entrance',
      category: 'Teaching Exams',
      source: res.source,
      title: title,
      subtitle: subtitle,
      durationMinutes: duration,
      totalQuestions: res.flatQuestions.length,
      flatQuestions: res.flatQuestions,
      questions: res.flatQuestions,
      sections: res.sections
    };
  }

  async function getJbt2025FlatQuestions() {
    var jbtBundle = await getJbt2025Bundle();
    return (jbtBundle.questions || []).map(function (q, idx) {
      return {
        exam_id: 'hp-jbt',
        test_id: 'jbt-2025-full',
        question_id: q.id || ('jbt2025_' + (idx + 1)),
        section: q.section || 'General',
        question_text: q.text,
        option_a: (q.options && q.options[0]) || '',
        option_b: (q.options && q.options[1]) || '',
        option_c: (q.options && q.options[2]) || '',
        option_d: (q.options && q.options[3]) || '',
        correct_index: q.correct,
        explanation: q.explanation || '',
        id: q.id || ('jbt2025_' + (idx + 1)),
        text: q.text,
        options: q.options || [],
        correct: q.correct
      };
    });
  }

  async function getBooks(examTag) {
    var local = await fetchLocalJson('/data/books.json') || [];
    var sheetRows = await fetchSheetTab('books');
    if (sheetRows && sheetRows.length) {
      sheetRows = sheetRows.map(function (b) {
        var copy = Object.assign({}, b);
        if (copy.affiliate_url && (copy.affiliate_url.indexOf('B000000000') !== -1 || copy.affiliate_url.indexOf('YOUR_TAG') !== -1)) {
          delete copy.affiliate_url;
        }
        return copy;
      });
    }
    var rows = (sheetRows && sheetRows.length) ? mergeArrayByKey(local, sheetRows, 'id') : local;
    var active = rows.filter(function (b) {
      return parseBoolean(b.active, true);
    });
    if (examTag) {
      var tagLower = examTag.toLowerCase();
      var matched = active.filter(function (b) {
        return (b.exam_tags || '').toLowerCase().indexOf(tagLower) !== -1 ||
          (b.exam_tags || '').toLowerCase().indexOf('all') !== -1;
      });
      if (matched.length) return matched;
    }
    return active;
  }

  async function getJobs() {
    var local = await fetchLocalJson('/data/jobs.json') || [];
    var sheetRows = await fetchSheetTab('jobs');
    var rows = (sheetRows && sheetRows.length) ? mergeArrayByKey(local, sheetRows, 'id') : local;
    return rows.filter(function (j) {
      return parseBoolean(j.active, true);
    });
  }

  async function getPapers() {
    var local = await fetchLocalJson('/data/papers.json') || [];
    var sheetRows = await fetchSheetTab('papers');
    var rows = (sheetRows && sheetRows.length) ? mergeArrayByKey(local, sheetRows, 'id') : local;
    return rows.filter(function (p) {
      return parseBoolean(p.active, true);
    });
  }

  async function getLinks() {
    var local = await fetchLocalJson('/data/links.json') || [];
    var sheetRows = await fetchSheetTab('links');
    var rows = (sheetRows && sheetRows.length) ? mergeArrayByKey(local, sheetRows, 'key') : local;

    var settings = await getSettings();
    var map = {};
    rows.forEach(function (item) {
      if (item.key) map[item.key] = item;
    });
    if (settings.telegramUrl) {
      map.telegram_channel = Object.assign({}, map.telegram_channel || { key: 'telegram_channel', label: 'Telegram Channel', category: 'social', active: 'true' }, { url: settings.telegramUrl });
    }
    if (settings.sponsorUrl) {
      map.sponsor_link = Object.assign({}, map.sponsor_link || { key: 'sponsor_link', label: settings.sponsorCta || 'Education Partner', category: 'sponsor', active: 'true' }, { url: settings.sponsorUrl });
    }
    return Object.keys(map).map(function (k) { return map[k]; });
  }

  async function getLinksMap() {
    var list = await getLinks();
    var map = {};
    list.forEach(function (item) {
      if (item.key) map[item.key] = item;
    });
    return map;
  }

  async function applyDynamicLinks(rootEl) {
    var scope = rootEl || document;
    var els = scope.querySelectorAll('[data-sheet-link]');
    if (!els.length) return;
    var linkMap = await getLinksMap();
    els.forEach(function (el) {
      var key = el.getAttribute('data-sheet-link');
      var entry = linkMap[key];
      if (!entry) return;
      var isActive = parseBoolean(entry.active, true);
      if (!isActive) {
        if (el.getAttribute('data-sheet-hide-inactive') === 'true') {
          el.classList.add('hidden');
        }
        return;
      }
      if (entry.url && entry.url !== '#') {
        el.setAttribute('href', entry.url);
        if (/^https?:\/\//i.test(entry.url) && entry.url.indexOf('hpexamhub.in') === -1) {
          el.setAttribute('target', entry.target || '_blank');
          el.setAttribute('rel', 'noopener noreferrer');
        }
      }
      if (el.getAttribute('data-sheet-label') === 'true' && entry.label) {
        el.textContent = entry.label;
      }
    });
  }

  async function getMockTestsBundle() {
    var local = await fetchLocalJson('/data/mock-tests.json') || { exams: [] };
    var examList = JSON.parse(JSON.stringify(local.exams || []));

    // Attach 2025 JBT Full Paper (prefers Sheet questions over local JSON)
    var jbtBundle = await getJbt2025Bundle();
    if (jbtBundle.questions && jbtBundle.questions.length) {
      var jbtExam = examList.find(function (ex) { return ex.id === 'hp-jbt'; });
      if (jbtExam) {
        var existingFullIdx = (jbtExam.tests || []).findIndex(function (t) { return t.id === 'jbt-2025-full'; });
        var fullObj = {
          id: 'jbt-2025-full',
          number: (jbtExam.tests || []).length + 1,
          title: jbtBundle.title,
          subtitle: jbtBundle.subtitle,
          durationMinutes: jbtBundle.durationMinutes || 120,
          questions: jbtBundle.questions
        };
        if (existingFullIdx !== -1) jbtExam.tests[existingFullIdx] = fullObj;
        else jbtExam.tests.push(fullObj);
      }
    }

    var sheetExams = await fetchSheetTab('exams');
    var sheetTests = await fetchSheetTab('mockTests');
    var sheetQuestions = await fetchSheetTab('questions');

    if ((!sheetExams || !sheetExams.length) && (!sheetTests || !sheetTests.length) && (!sheetQuestions || !sheetQuestions.length)) {
      return { source: 'local', exams: examList };
    }

    var examMap = {};
    examList.forEach(function (ex) { examMap[ex.id] = ex; });

    if (sheetExams && sheetExams.length) {
      sheetExams.forEach(function (e) {
        if (!e.exam_id) return;
        var isActive = parseBoolean(e.active, true);
        if (examMap[e.exam_id]) {
          examMap[e.exam_id]._inactive = !isActive;
          if (e.name) examMap[e.exam_id].name = e.name;
          if (e.category) examMap[e.exam_id].category = e.category;
          if (e.description) examMap[e.exam_id].description = e.description;
          if (e.badge) examMap[e.exam_id].badge = e.badge;
          if (e.duration_minutes) examMap[e.exam_id].durationMinutes = Number(e.duration_minutes) || examMap[e.exam_id].durationMinutes;
          if (e.negative_marking !== undefined && e.negative_marking !== '') examMap[e.exam_id].negativeMarking = Number(e.negative_marking) || 0;
        } else if (isActive) {
          var created = {
            id: e.exam_id,
            name: e.name || e.exam_id,
            category: e.category || 'HP Govt Exam',
            description: e.description || '',
            badge: e.badge || 'Mock Tests',
            durationMinutes: Number(e.duration_minutes) || 30,
            negativeMarking: Number(e.negative_marking) || 0,
            tests: []
          };
          examMap[created.id] = created;
          examList.push(created);
        }
      });
      examList = examList.filter(function (ex) { return !ex._inactive; });
    }

    var testMap = {};
    examList.forEach(function (ex) {
      (ex.tests || []).forEach(function (t) {
        testMap[ex.id + '::' + t.id] = t;
        testMap[t.id] = t;
      });
    });

    if (sheetTests && sheetTests.length) {
      sheetTests.forEach(function (t) {
        if (!t.exam_id || !t.test_id) return;
        var parent = examMap[t.exam_id];
        if (!parent || parent._inactive) return;
        var isActive = parseBoolean(t.active, true);
        var existing = testMap[t.exam_id + '::' + t.test_id];
        if (existing) {
          existing._inactive = !isActive;
          if (t.test_number) existing.number = Number(t.test_number) || existing.number;
          if (t.title) existing.title = t.title;
          if (t.subtitle) existing.subtitle = t.subtitle;
          if (t.duration_minutes) existing.durationMinutes = Number(t.duration_minutes) || existing.durationMinutes;
        } else if (isActive) {
          var newTest = {
            id: t.test_id,
            number: Number(t.test_number) || ((parent.tests || []).length + 1),
            title: t.title || ('Mock Test ' + ((parent.tests || []).length + 1)),
            subtitle: t.subtitle || '',
            durationMinutes: Number(t.duration_minutes) || parent.durationMinutes || 30,
            questions: []
          };
          parent.tests = parent.tests || [];
          parent.tests.push(newTest);
          testMap[t.exam_id + '::' + t.test_id] = newTest;
          testMap[t.test_id] = newTest;
        }
      });
      examList.forEach(function (ex) {
        ex.tests = (ex.tests || []).filter(function (t) { return !t._inactive; })
          .sort(function (a, b) { return (a.number || 0) - (b.number || 0); });
      });
    }

    if (sheetQuestions && sheetQuestions.length) {
      sheetQuestions.forEach(function (q, idx) {
        if (q.exam_id === 'daily-quiz' || q.exam_id === 'current-affairs' || !q.question_text) return;
        var parentExam = examMap[q.exam_id];
        var target = testMap[q.exam_id + '::' + q.test_id] || testMap[q.test_id];
        // Auto-create test inside active exam if owner added a new test_id directly in questions tab
        if (!target && parentExam && !parentExam._inactive && q.test_id) {
          target = {
            id: q.test_id,
            number: (parentExam.tests || []).length + 1,
            title: q.test_id.replace(/-/g, ' ').replace(/\b\w/g, function (c) { return c.toUpperCase(); }),
            subtitle: 'Questions loaded live from Google Sheets',
            durationMinutes: parentExam.durationMinutes || 30,
            questions: []
          };
          parentExam.tests = parentExam.tests || [];
          parentExam.tests.push(target);
          testMap[q.exam_id + '::' + q.test_id] = target;
          testMap[q.test_id] = target;
        }
        if (!target) return;
        var qObj = parseQuestionRow(q, idx);
        target.questions = target.questions || [];
        if (qObj.id === 'q1' && target.id === 'police-1' && qObj.text === 'Which river is known as Askini in Vedic texts?') {
          var hasPol1 = target.questions.some(function (item) { return item.id === 'pol1_1'; });
          if (hasPol1) return;
        }
        var existingQIdx = target.questions.findIndex(function (item) { return item.id === qObj.id; });
        if (existingQIdx !== -1) {
          target.questions[existingQIdx] = qObj;
        } else {
          target.questions.push(qObj);
        }
      });
    }

    return { source: 'google-sheet', exams: examList };
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  async function renderRecommendedBooks(containerId, examTag, heading) {
    var el = document.getElementById(containerId);
    if (!el) return;
    var books = await getBooks(examTag);
    if (!books.length) return;

    var cards = books.slice(0, 4).map(function (b) {
      return (
        '<div class="bg-white border border-gray-200 rounded-xl p-4 flex flex-col justify-between hover:shadow-md transition">' +
          '<div>' +
            '<div class="flex items-center justify-between gap-2 mb-2">' +
              '<span class="bg-blue-100 text-blue-800 text-xs font-semibold px-2.5 py-0.5 rounded-full">' + escapeHtml(b.category || 'HP Exam Guide') + '</span>' +
              (b.price ? '<span class="text-xs font-bold text-green-700">' + escapeHtml(b.price) + '</span>' : '') +
            '</div>' +
            '<h4 class="font-bold text-gray-900 text-base mb-1">' + escapeHtml(b.title) + '</h4>' +
            '<p class="text-xs text-gray-500 mb-2">By ' + escapeHtml(b.author || 'Standard Publication') + '</p>' +
            '<p class="text-sm text-gray-600 mb-4">' + escapeHtml(b.description || '') + '</p>' +
          '</div>' +
          '<a href="' + escapeHtml(b.affiliate_url || '#') + '" target="_blank" rel="noopener noreferrer sponsored" ' +
            'class="block w-full text-center bg-yellow-400 hover:bg-yellow-500 text-black font-bold py-2 px-3 rounded-lg text-sm transition">' +
            'Check Latest Price →' +
          '</a>' +
        '</div>'
      );
    }).join('');

    el.innerHTML =
      '<div class="bg-blue-50 border border-blue-100 rounded-xl p-6">' +
        '<div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">' +
          '<div>' +
            '<h3 class="text-2xl font-bold text-blue-800">📚 ' + escapeHtml(heading || 'Recommended Standard Books') + '</h3>' +
            '<p class="text-sm text-gray-600">Trusted reference books for Himachal Pradesh competitive exam preparation.</p>' +
          '</div>' +
        '</div>' +
        '<div class="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">' + cards + '</div>' +
      '</div>';
  }

  async function renderSupportWidget(containerId) {
    var el = document.getElementById(containerId);
    if (!el) return;
    var s = await getSettings();
    var showFormHelp = parseBoolean(s.formHelpEnabled, true);
    var showSponsor = parseBoolean(s.sponsorEnabled, false);

    var upiHtml = s.upiId
      ? '<div class="inline-flex items-center gap-2 bg-white border border-blue-200 px-4 py-2 rounded-lg text-sm font-semibold text-blue-900">' +
          '<span>UPI ID:</span> <code class="text-blue-700 select-all">' + escapeHtml(s.upiId) + '</code>' +
        '</div>'
      : '<a href="/contact.html#support" class="inline-block bg-blue-600 hover:bg-blue-700 text-white font-bold px-5 py-2.5 rounded-lg text-sm transition">Support / Volunteer</a>';

    var formHelpHtml = showFormHelp
      ? '<a href="/contact.html#form-help" class="inline-block bg-white border border-blue-600 text-blue-700 hover:bg-blue-50 font-bold px-5 py-2.5 rounded-lg text-sm transition">Need Form-Filling Help?</a>'
      : '';

    var sponsorHtml = (showSponsor && s.sponsorTitle)
      ? '<div class="mt-4 bg-white border border-amber-200 rounded-lg p-4 text-left flex flex-col sm:flex-row sm:items-center justify-between gap-3">' +
          '<div>' +
            '<span class="bg-amber-100 text-amber-800 text-xs font-bold px-2 py-0.5 rounded">' + escapeHtml(s.sponsorBadge || 'Education Partner') + '</span>' +
            '<h4 class="font-bold text-gray-900 mt-1">' + escapeHtml(s.sponsorTitle) + '</h4>' +
            '<p class="text-xs text-gray-600">' + escapeHtml(s.sponsorDescription || '') + '</p>' +
          '</div>' +
          '<a href="' + escapeHtml(s.sponsorUrl || '/contact.html') + '" target="_blank" rel="noopener noreferrer sponsored" class="flex-shrink-0 bg-amber-400 hover:bg-amber-500 text-black font-bold px-4 py-2 rounded-lg text-sm transition">' + escapeHtml(s.sponsorCta || 'Learn More') + '</a>' +
        '</div>'
      : '';

    el.innerHTML =
      '<div class="bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 rounded-xl p-6 text-center">' +
        '<h3 class="text-xl font-bold text-blue-900 mb-2">💙 ' + escapeHtml(s.supportTitle || 'Support HP Exam Hub') + '</h3>' +
        '<p class="text-sm text-gray-700 max-w-2xl mx-auto mb-4">' + escapeHtml(s.supportNote || '') + '</p>' +
        '<div class="flex flex-wrap justify-center items-center gap-3">' +
          upiHtml +
          formHelpHtml +
          '<a href="' + escapeHtml(s.telegramUrl || 'https://t.me/hpexamhub') + '" target="_blank" rel="noopener noreferrer" class="inline-block bg-sky-600 hover:bg-sky-700 text-white font-bold px-5 py-2.5 rounded-lg text-sm transition">Join Telegram Alerts</a>' +
        '</div>' +
        sponsorHtml +
      '</div>';
  }

  document.addEventListener('DOMContentLoaded', function () {
    applyDynamicLinks();
  });
  window.addEventListener('hpexamhub:componentsLoaded', function () {
    applyDynamicLinks();
  });

  window.SheetDB = {
    extractSheetId: extractSheetId,
    parseBoolean: parseBoolean,
    parseCSV: parseCSV,
    getSheetCsvUrl: getSheetCsvUrl,
    getLastMeta: function (tabKey) { return tabKey ? lastFetchMeta[tabKey] : lastFetchMeta; },
    fetchSheetTab: fetchSheetTab,
    getSettings: getSettings,
    getCurrentAffairs: getCurrentAffairs,
    getDailyQuizzes: getDailyQuizzes,
    getTestQuestionsFromSheet: getTestQuestionsFromSheet,
    getJbt2025Bundle: getJbt2025Bundle,
    getJbt2025FlatQuestions: getJbt2025FlatQuestions,
    getBooks: getBooks,
    getJobs: getJobs,
    getPapers: getPapers,
    getLinks: getLinks,
    getLinksMap: getLinksMap,
    applyDynamicLinks: applyDynamicLinks,
    getMockTestsBundle: getMockTestsBundle,
    renderRecommendedBooks: renderRecommendedBooks,
    renderSupportWidget: renderSupportWidget,
    escapeHtml: escapeHtml
  };
})(window);

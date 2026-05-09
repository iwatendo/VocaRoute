const DB_NAME = "VocaRouteDB";
const DB_VERSION = 1;
const STORE_SETS = "json_sets";
const STORE_STATE = "app_state";
const STORE_LOGS = "exec_logs";
const LOG_LIMIT = 5000;
const MATCH_THRESHOLD = 0.35;

const state = {
  sets: [],
  activeSetId: null,
  activeGameTitle: null,
  activeMainTab: "sets",
  lastDecision: null,
  recognition: null,
  speechReady: false,
};

const el = {
  activeSetSummary: document.getElementById("activeSetSummary"),
  gameTabs: document.getElementById("gameTabs"),
  sceneChips: document.getElementById("sceneChips"),
  manualTitle: document.getElementById("manualTitle"),
  manualGameTitle: document.getElementById("manualGameTitle"),
  manualScene: document.getElementById("manualScene"),
  manualRoutes: document.getElementById("manualRoutes"),
  addRouteRowBtn: document.getElementById("addRouteRowBtn"),
  manualSaveBtn: document.getElementById("manualSaveBtn"),
  manualResetBtn: document.getElementById("manualResetBtn"),
  manualValidationResult: document.getElementById("manualValidationResult"),
  routeRowTemplate: document.getElementById("routeRowTemplate"),
  tabSetsBtn: document.getElementById("tabSetsBtn"),
  tabVoiceBtn: document.getElementById("tabVoiceBtn"),
  tabLogsBtn: document.getElementById("tabLogsBtn"),
  tabCatalogBtn: document.getElementById("tabCatalogBtn"),
  setsPanel: document.getElementById("setsPanel"),
  voicePanel: document.getElementById("voicePanel"),
  logsPanel: document.getElementById("logsPanel"),
  catalogPanel: document.getElementById("catalogPanel"),
  setListBody: document.getElementById("setListBody"),
  startBtn: document.getElementById("startBtn"),
  stopBtn: document.getElementById("stopBtn"),
  speechStatus: document.getElementById("speechStatus"),
  speechHint: document.getElementById("speechHint"),
  liveTranscript: document.getElementById("liveTranscript"),
  recognizedText: document.getElementById("recognizedText"),
  matchedKeyword: document.getElementById("matchedKeyword"),
  similarityScore: document.getElementById("similarityScore"),
  navResult: document.getElementById("navResult"),
  openTargetBtn: document.getElementById("openTargetBtn"),
  targetLink: document.getElementById("targetLink"),
  previewFrame: document.getElementById("previewFrame"),
  logTableBody: document.getElementById("logTableBody"),
  clearLogsBtn: document.getElementById("clearLogsBtn"),
  candidateBox: document.getElementById("candidateBox"),
  candidateButtons: document.getElementById("candidateButtons"),
  importDialog: document.getElementById("importDialog"),
  openImportBtn: document.getElementById("openImportBtn"),
  jsonFile: document.getElementById("jsonFile"),
  jsonInput: document.getElementById("jsonInput"),
  validateBtn: document.getElementById("validateBtn"),
  saveJsonBtn: document.getElementById("saveJsonBtn"),
  validationResult: document.getElementById("validationResult"),
  emptyLogRow: document.getElementById("emptyLogRow"),
};

init().catch((error) => {
  setStatus("error", `初期化失敗: ${error.message}`);
  console.error(error);
});

async function init() {
  await ensureDb();
  await loadSetsAndState();
  renderMainTabs();
  renderSetSwitchers();
  resetManualForm();
  renderSetList();
  renderActiveSetSummary();
  await renderLogs();
  setupSpeech();
  setupEvents();
}

function setupEvents() {
  el.startBtn.addEventListener("click", startRecognition);
  el.stopBtn.addEventListener("click", stopRecognition);
  el.tabSetsBtn.addEventListener("click", () => {
    state.activeMainTab = "sets";
    renderMainTabs();
  });
  el.tabVoiceBtn.addEventListener("click", () => {
    state.activeMainTab = "voice";
    renderMainTabs();
  });
  el.tabLogsBtn.addEventListener("click", () => {
    state.activeMainTab = "logs";
    renderMainTabs();
  });
  el.tabCatalogBtn.addEventListener("click", () => {
    state.activeMainTab = "catalog";
    renderMainTabs();
  });
  el.openTargetBtn.addEventListener("click", () => {
    if (!state.lastDecision?.url) {
      return;
    }
    openTarget(state.lastDecision.url);
  });

  el.openImportBtn.addEventListener("click", () => {
    if (typeof el.importDialog.showModal === "function") {
      el.importDialog.showModal();
    }
  });

  el.validateBtn.addEventListener("click", async () => {
    try {
      const parsed = await readJsonInput();
      validateSetArray(parsed);
      el.validationResult.textContent = `検証OK: ${parsed.length} セット`;
      el.validationResult.style.color = "#49e27d";
    } catch (error) {
      el.validationResult.textContent = `検証NG: ${error.message}`;
      el.validationResult.style.color = "#ff5c7d";
    }
  });

  el.saveJsonBtn.addEventListener("click", async () => {
    try {
      const parsed = await readJsonInput();
      const autoFilled = await assignMissingIds(parsed);
      validateSetArray(autoFilled);
      await saveSetArray(autoFilled);
      await loadSetsAndState();
      renderSetSwitchers();
      renderSetList();
      renderActiveSetSummary();
      el.validationResult.textContent = `保存完了: ${autoFilled.length} セット`;
      el.validationResult.style.color = "#49e27d";
    } catch (error) {
      el.validationResult.textContent = `保存失敗: ${error.message}`;
      el.validationResult.style.color = "#ff5c7d";
    }
  });

  el.addRouteRowBtn.addEventListener("click", () => {
    addManualRouteRow();
  });

  el.manualRoutes.addEventListener("click", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) {
      return;
    }
    if (!target.classList.contains("route-remove")) {
      return;
    }

    target.closest(".route-row")?.remove();
    if (el.manualRoutes.children.length === 0) {
      addManualRouteRow();
    }
  });

  el.manualResetBtn.addEventListener("click", () => {
    resetManualForm();
  });

  el.manualSaveBtn.addEventListener("click", async () => {
    try {
      const newSet = await buildSetFromManualForm();
      validateSetArray([newSet]);
      await saveSetArray([newSet]);
      state.activeSetId = newSet.setId;
      await setState("activeSetId", newSet.setId);
      await loadSetsAndState();
      renderSetSwitchers();
      renderSetList();
      renderActiveSetSummary();
      el.manualValidationResult.textContent = `保存完了: ${newSet.title}`;
      el.manualValidationResult.style.color = "#49e27d";
    } catch (error) {
      el.manualValidationResult.textContent = `保存失敗: ${error.message}`;
      el.manualValidationResult.style.color = "#ff5c7d";
    }
  });

  el.setListBody.addEventListener("click", async (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement) || !target.classList.contains("set-delete")) {
      return;
    }

    const setId = target.dataset.setId;
    if (!setId) {
      return;
    }

    await deleteSetById(setId);
    await loadSetsAndState();
    renderSetSwitchers();
    renderSetList();
    renderActiveSetSummary();
  });

  el.jsonFile.addEventListener("change", async (event) => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }
    const text = await file.text();
    el.jsonInput.value = text;
  });

  el.clearLogsBtn.addEventListener("click", async () => {
    await clearLogs();
    await renderLogs();
  });
}

function renderMainTabs() {
  const isSets = state.activeMainTab === "sets";
  const isVoice = state.activeMainTab === "voice";
  const isLogs = state.activeMainTab === "logs";
  const isCatalog = state.activeMainTab === "catalog";

  el.tabSetsBtn.classList.toggle("active", isSets);
  el.tabVoiceBtn.classList.toggle("active", isVoice);
  el.tabLogsBtn.classList.toggle("active", isLogs);
  el.tabCatalogBtn.classList.toggle("active", isCatalog);

  el.setsPanel.hidden = !isSets;
  el.voicePanel.hidden = !isVoice;
  el.logsPanel.hidden = !isLogs;
  el.catalogPanel.hidden = !isCatalog;
}

function resetManualForm() {
  el.manualTitle.value = "";
  el.manualGameTitle.value = "";
  el.manualScene.value = "";
  el.manualRoutes.innerHTML = "";
  addManualRouteRow();
  el.manualValidationResult.textContent = "入力待ち";
  el.manualValidationResult.style.color = "";
}

function addManualRouteRow(seed = null) {
  const fragment = el.routeRowTemplate.content.cloneNode(true);
  const row = fragment.querySelector(".route-row");
  if (!row) {
    return;
  }

  if (seed) {
    row.querySelector(".route-keywords").value = Array.isArray(seed.keywords) ? seed.keywords.join(", ") : "";
    row.querySelector(".route-url").value = seed.url || "";
    row.querySelector(".route-risk").value = seed.riskLevel || "low";
    row.querySelector(".route-enabled").checked = Boolean(seed.enabled ?? true);
  }

  el.manualRoutes.appendChild(fragment);
}

async function buildSetFromManualForm() {
  const routes = [];
  const routeRows = Array.from(el.manualRoutes.querySelectorAll(".route-row"));
  const routeIdNumbers = await allocateIdNumbers("route", routeRows.length);
  const setIdNumber = (await allocateIdNumbers("set", 1))[0];

  for (let i = 0; i < routeRows.length; i += 1) {
    const row = routeRows[i];
    const keywords = row
      .querySelector(".route-keywords")
      .value.split(",")
      .map((item) => item.trim())
      .filter(Boolean);
    const url = row.querySelector(".route-url").value.trim();
    const riskLevel = row.querySelector(".route-risk").value;
    const enabled = row.querySelector(".route-enabled").checked;

    routes.push({
      id: formatId("route", routeIdNumbers[i]),
      keywords,
      url,
      enabled,
      riskLevel,
    });
  }

  return {
    setId: formatId("set", setIdNumber),
    title: el.manualTitle.value.trim(),
    gameTitle: el.manualGameTitle.value.trim(),
    scene: el.manualScene.value.trim(),
    routes,
  };
}

function setupSpeech() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

  if (!SpeechRecognition) {
    setStatus("error", "このブラウザは音声認識に未対応です。Chrome/Edgeで利用してください。");
    el.speechHint.textContent = "Web Speech APIが見つかりません。";
    return;
  }

  const recognition = new SpeechRecognition();
  recognition.lang = "ja-JP";
  recognition.interimResults = true;
  recognition.continuous = true;

  recognition.onstart = () => {
    setStatus("listening", "認識中");
    el.liveTranscript.textContent = "聞き取りを開始しました...";
    el.startBtn.disabled = true;
    el.stopBtn.disabled = false;
  };

  recognition.onend = () => {
    setStatus("idle", "待機中");
    el.startBtn.disabled = false;
    el.stopBtn.disabled = true;
  };

  recognition.onerror = (event) => {
    setStatus("error", `音声認識エラー: ${event.error}`);
    el.startBtn.disabled = false;
    el.stopBtn.disabled = true;
  };

  recognition.onresult = async (event) => {
    renderRealtimeTranscript(event.results);

    for (let i = event.resultIndex; i < event.results.length; i += 1) {
      const result = event.results[i];
      if (!result.isFinal) {
        continue;
      }

      const transcript = result[0].transcript.trim();
      if (!transcript) {
        continue;
      }

      const confidence = Number(Number(result[0].confidence || 0).toFixed(2));
      await handleTranscript(transcript, confidence);
    }
  };

  state.recognition = recognition;
  state.speechReady = true;
  setStatus("idle", "待機中");
}

function startRecognition() {
  if (!state.speechReady || !state.recognition) {
    return;
  }
  if (!state.activeSetId) {
    setStatus("error", "先にJSONセットを登録・選択してください。");
    return;
  }
  state.recognition.start();
}

function stopRecognition() {
  state.recognition?.stop();
}

function renderRealtimeTranscript(results) {
  const parts = [];

  for (let i = 0; i < results.length; i += 1) {
    const text = results[i][0].transcript.trim();
    if (!text) {
      continue;
    }
    parts.push(results[i].isFinal ? text : `${text} ...`);
  }

  el.liveTranscript.textContent = parts.length > 0 ? parts.slice(-8).join(" / ") : "ここにリアルタイムで表示されます";
}

async function handleTranscript(text, confidence) {
  const activeSet = getActiveSet();
  if (!activeSet) {
    return;
  }

  const decision = findBestRoute(activeSet.routes, text);

  if (!decision) {
    updateResultUI({
      recognizedText: text,
      matchedKeyword: "-",
      similarityScore: 0,
      result: "未認識",
      url: null,
    });

    await addLog({
      recognizedText: text,
      confidence,
      activeSetId: activeSet.setId,
      activeSetTitle: activeSet.title,
      matchedCommandId: null,
      matchedKeyword: null,
      similarityScore: null,
      navigationResult: "unrecognized",
      errorMessage: null,
    });

    await renderLogs();
    return;
  }

  if (decision.ties.length > 1) {
    renderCandidates(decision.ties, text, confidence, activeSet);
  } else {
    hideCandidates();
  }

  updateResultUI({
    recognizedText: text,
    matchedKeyword: decision.keyword,
    similarityScore: decision.score,
    result: "成功",
    url: decision.route.url,
  });

  await addLog({
    recognizedText: text,
    confidence,
    activeSetId: activeSet.setId,
    activeSetTitle: activeSet.title,
    matchedCommandId: decision.route.id,
    matchedKeyword: decision.keyword,
    similarityScore: decision.score,
    navigationResult: "success",
    errorMessage: null,
  });

  await renderLogs();
  openTarget(decision.route.url);
}

function renderCandidates(candidates, text, confidence, activeSet) {
  el.candidateButtons.innerHTML = "";
  el.candidateBox.hidden = false;

  candidates.forEach((candidate) => {
    const btn = document.createElement("button");
    btn.className = "candidate";
    btn.textContent = `${candidate.keyword} (${candidate.score.toFixed(2)})`;
    btn.addEventListener("click", async () => {
      updateResultUI({
        recognizedText: text,
        matchedKeyword: candidate.keyword,
        similarityScore: candidate.score,
        result: "成功(手動選択)",
        url: candidate.route.url,
      });

      await addLog({
        recognizedText: text,
        confidence,
        activeSetId: activeSet.setId,
        activeSetTitle: activeSet.title,
        matchedCommandId: candidate.route.id,
        matchedKeyword: candidate.keyword,
        similarityScore: candidate.score,
        navigationResult: "success",
        errorMessage: "tie-manual-select",
      });

      await renderLogs();
      openTarget(candidate.route.url);
    });
    el.candidateButtons.appendChild(btn);
  });
}

function hideCandidates() {
  el.candidateBox.hidden = true;
  el.candidateButtons.innerHTML = "";
}

function updateResultUI(result) {
  state.lastDecision = result;
  el.recognizedText.textContent = result.recognizedText || "-";
  el.matchedKeyword.textContent = result.matchedKeyword || "-";
  el.similarityScore.textContent = Number(result.similarityScore || 0).toFixed(2);
  el.navResult.textContent = result.result;

  const hasUrl = Boolean(result.url);
  el.openTargetBtn.disabled = !hasUrl;
  el.targetLink.style.pointerEvents = hasUrl ? "auto" : "none";
  el.targetLink.style.opacity = hasUrl ? "1" : "0.45";
  if (hasUrl) {
    el.targetLink.href = result.url;
  }
}

function setStatus(type, text) {
  el.speechStatus.className = `status ${type}`;
  el.speechStatus.textContent = text;
}

async function loadSetsAndState() {
  state.sets = await listSets();
  const activeSetId = await getState("activeSetId");

  if (activeSetId && state.sets.some((set) => set.setId === activeSetId)) {
    state.activeSetId = activeSetId;
  } else if (state.sets.length > 0) {
    const latest = [...state.sets].sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1))[0];
    state.activeSetId = latest.setId;
    await setState("activeSetId", latest.setId);
  } else {
    state.activeSetId = null;
  }

  const active = getActiveSet();
  state.activeGameTitle = active?.gameTitle || state.sets[0]?.gameTitle || null;
}

function renderSetSwitchers() {
  el.gameTabs.innerHTML = "";
  el.sceneChips.innerHTML = "";

  if (state.sets.length === 0) {
    const empty = document.createElement("p");
    empty.textContent = "JSONセットがありません。JSON登録/更新から追加してください。";
    el.gameTabs.appendChild(empty);
    return;
  }

  const gameTitles = [...new Set(state.sets.map((set) => set.gameTitle))];

  gameTitles.forEach((title) => {
    const tab = document.createElement("button");
    tab.className = `tab ${title === state.activeGameTitle ? "active" : ""}`;
    tab.textContent = title;
    tab.addEventListener("click", () => {
      state.activeGameTitle = title;
      renderSetSwitchers();
    });
    el.gameTabs.appendChild(tab);
  });

  const filteredSets = state.sets.filter((set) => set.gameTitle === state.activeGameTitle);

  filteredSets.forEach((set) => {
    const chip = document.createElement("button");
    chip.className = `chip ${set.setId === state.activeSetId ? "active" : ""}`;
    chip.textContent = `${set.scene} | ${set.title}`;
    chip.addEventListener("click", async () => {
      state.activeSetId = set.setId;
      await setState("activeSetId", set.setId);
      renderSetSwitchers();
      renderActiveSetSummary();
    });
    el.sceneChips.appendChild(chip);
  });
}

function renderSetList() {
  el.setListBody.innerHTML = "";

  if (state.sets.length === 0) {
    const row = document.createElement("tr");
    row.innerHTML = '<td colspan="6" class="empty">登録セットはありません</td>';
    el.setListBody.appendChild(row);
    return;
  }

  state.sets.forEach((set) => {
    const row = document.createElement("tr");
    row.innerHTML = `
      <td>${escapeHtml(set.setId)}</td>
      <td>${escapeHtml(set.title)}</td>
      <td>${escapeHtml(set.gameTitle)}</td>
      <td>${escapeHtml(set.scene)}</td>
      <td>${Array.isArray(set.routes) ? set.routes.length : 0}</td>
      <td><button class="btn ghost set-delete" data-set-id="${escapeHtml(set.setId)}" type="button">削除</button></td>
    `;
    el.setListBody.appendChild(row);
  });
}

function renderActiveSetSummary() {
  const active = getActiveSet();
  if (!active) {
    el.activeSetSummary.textContent = "有効なJSONセットがありません";
    return;
  }

  el.activeSetSummary.innerHTML = `<strong>現在セット:</strong> ${active.title}<br/><strong>ゲーム:</strong> ${active.gameTitle}<br/><strong>シーン:</strong> ${active.scene}`;
}

function getActiveSet() {
  return state.sets.find((set) => set.setId === state.activeSetId) || null;
}

function findBestRoute(routes, text) {
  const normalizedText = normalize(text);
  let best = null;
  const ties = [];

  for (const route of routes.filter((item) => item.enabled)) {
    for (const keyword of route.keywords) {
      const score = similarity(normalizedText, normalize(keyword));
      if (score < MATCH_THRESHOLD) {
        continue;
      }

      if (!best || score > best.score + 0.0001) {
        best = { route, keyword, score };
        ties.length = 0;
        ties.push(best);
      } else if (Math.abs(score - best.score) <= 0.0001) {
        ties.push({ route, keyword, score });
      }
    }
  }

  if (!best) {
    return null;
  }

  return { ...best, ties };
}

function normalize(value) {
  return value.toLowerCase().replace(/[\s　]+/g, "").trim();
}

function similarity(a, b) {
  if (!a || !b) {
    return 0;
  }
  if (a === b) {
    return 1;
  }
  if (a.includes(b) || b.includes(a)) {
    return 0.86;
  }

  const aBigrams = makeBigrams(a);
  const bBigrams = makeBigrams(b);
  if (aBigrams.length === 0 || bBigrams.length === 0) {
    return 0;
  }

  const bSet = new Map();
  for (const token of bBigrams) {
    bSet.set(token, (bSet.get(token) || 0) + 1);
  }

  let intersection = 0;
  for (const token of aBigrams) {
    const count = bSet.get(token) || 0;
    if (count > 0) {
      intersection += 1;
      bSet.set(token, count - 1);
    }
  }

  return (2 * intersection) / (aBigrams.length + bBigrams.length);
}

function makeBigrams(value) {
  const chars = [...value];
  if (chars.length < 2) {
    return chars;
  }
  const grams = [];
  for (let i = 0; i < chars.length - 1; i += 1) {
    grams.push(chars[i] + chars[i + 1]);
  }
  return grams;
}

function openTarget(url) {
  try {
    const parsed = new URL(url);
    if (!["http:", "https:"].includes(parsed.protocol)) {
      throw new Error("http/httpsのみ許可されています");
    }
    el.previewFrame.src = parsed.toString();
    window.open(parsed.toString(), "_blank", "noopener,noreferrer");
  } catch (error) {
    setStatus("error", `URLエラー: ${error.message}`);
  }
}

async function renderLogs() {
  const logs = await listLogs(20);
  el.logTableBody.innerHTML = "";

  if (logs.length === 0) {
    el.logTableBody.appendChild(el.emptyLogRow.content.cloneNode(true));
    return;
  }

  for (const item of logs) {
    const row = document.createElement("tr");
    row.innerHTML = `
      <td>${new Date(item.timestamp).toLocaleTimeString()}</td>
      <td>${escapeHtml(item.activeSetTitle || "-")}</td>
      <td>${escapeHtml(item.recognizedText || "-")}</td>
      <td>${escapeHtml(item.matchedKeyword || "-")}</td>
      <td>${item.similarityScore == null ? "-" : Number(item.similarityScore).toFixed(2)}</td>
      <td>${escapeHtml(item.navigationResult || "-")}</td>
    `;
    el.logTableBody.appendChild(row);
  }
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

async function readJsonInput() {
  const text = el.jsonInput.value.trim();
  if (!text) {
    throw new Error("JSONを入力してください");
  }

  try {
    return JSON.parse(text);
  } catch (error) {
    throw new Error(`JSON構文エラー: ${error.message}`);
  }
}

async function assignMissingIds(sets) {
  if (!Array.isArray(sets)) {
    return sets;
  }

  const setMissing = sets.filter((set) => !set?.setId).length;
  const routeMissing = sets.reduce((sum, set) => {
    if (!Array.isArray(set?.routes)) {
      return sum;
    }
    return sum + set.routes.filter((route) => !route?.id).length;
  }, 0);

  const setIds = await allocateIdNumbers("set", setMissing);
  const routeIds = await allocateIdNumbers("route", routeMissing);

  let setCursor = 0;
  let routeCursor = 0;

  return sets.map((set) => {
    const nextSetId = set?.setId || formatId("set", setIds[setCursor++]);
    const routes = Array.isArray(set?.routes)
      ? set.routes.map((route) => {
          if (route?.id) {
            return route;
          }
          const id = formatId("route", routeIds[routeCursor++]);
          return { ...route, id };
        })
      : set?.routes;

    return {
      ...set,
      setId: nextSetId,
      routes,
    };
  });
}

function validateSetArray(data) {
  if (!Array.isArray(data)) {
    throw new Error("最上位は配列である必要があります");
  }
  if (data.length === 0) {
    throw new Error("少なくとも1セット必要です");
  }

  const setIdSet = new Set();
  for (const set of data) {
    for (const key of ["setId", "title", "gameTitle", "scene", "routes"]) {
      if (set[key] == null) {
        throw new Error(`必須項目不足: ${key}`);
      }
    }

    if (setIdSet.has(set.setId)) {
      throw new Error(`setId重複: ${set.setId}`);
    }
    setIdSet.add(set.setId);

    if (!Array.isArray(set.routes) || set.routes.length === 0) {
      throw new Error(`routesは1件以上必要です: ${set.setId}`);
    }

    for (const route of set.routes) {
      for (const key of ["id", "keywords", "url", "enabled", "riskLevel"]) {
        if (route[key] == null) {
          throw new Error(`route必須項目不足(${set.setId}): ${key}`);
        }
      }

      if (!Array.isArray(route.keywords) || route.keywords.length === 0) {
        throw new Error(`keywordsは1件以上必要です: ${set.setId}/${route.id}`);
      }

      const parsedUrl = new URL(route.url);
      if (!["http:", "https:"].includes(parsedUrl.protocol)) {
        throw new Error(`urlはhttp/httpsのみ対応: ${set.setId}/${route.id}`);
      }
    }
  }
}

async function saveSetArray(sets) {
  const db = await openDb();
  const tx = db.transaction([STORE_SETS, STORE_STATE], "readwrite");
  const setsStore = tx.objectStore(STORE_SETS);

  const now = new Date().toISOString();
  for (const set of sets) {
    await requestToPromise(
      setsStore.put({
        ...set,
        updatedAt: set.updatedAt || now,
      })
    );
  }

  const previousActive = await requestToPromise(tx.objectStore(STORE_STATE).get("activeSetId"));
  const active = previousActive?.value ?? sets[0]?.setId ?? null;
  await requestToPromise(tx.objectStore(STORE_STATE).put({ key: "activeSetId", value: active, updatedAt: now }));

  await transactionDone(tx);
}

async function ensureDb() {
  await openDb();
}

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = () => {
      const db = req.result;

      if (!db.objectStoreNames.contains(STORE_SETS)) {
        const sets = db.createObjectStore(STORE_SETS, { keyPath: "setId" });
        sets.createIndex("by_gameTitle", "gameTitle", { unique: false });
        sets.createIndex("by_scene", "scene", { unique: false });
        sets.createIndex("by_updatedAt", "updatedAt", { unique: false });
      }

      if (!db.objectStoreNames.contains(STORE_STATE)) {
        db.createObjectStore(STORE_STATE, { keyPath: "key" });
      }

      if (!db.objectStoreNames.contains(STORE_LOGS)) {
        const logs = db.createObjectStore(STORE_LOGS, { keyPath: "logId", autoIncrement: true });
        logs.createIndex("by_timestamp", "timestamp", { unique: false });
        logs.createIndex("by_activeSetId", "activeSetId", { unique: false });
        logs.createIndex("by_result", "navigationResult", { unique: false });
      }
    };

    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("IndexedDBを開けませんでした"));
  });
}

async function listSets() {
  const db = await openDb();
  const tx = db.transaction(STORE_SETS, "readonly");
  const sets = await requestToPromise(tx.objectStore(STORE_SETS).getAll());
  await transactionDone(tx);
  return sets;
}

async function setState(key, value) {
  const db = await openDb();
  const tx = db.transaction(STORE_STATE, "readwrite");
  await requestToPromise(tx.objectStore(STORE_STATE).put({ key, value, updatedAt: new Date().toISOString() }));
  await transactionDone(tx);
}

async function getState(key) {
  const db = await openDb();
  const tx = db.transaction(STORE_STATE, "readonly");
  const data = await requestToPromise(tx.objectStore(STORE_STATE).get(key));
  await transactionDone(tx);
  return data?.value ?? null;
}

async function deleteSetById(setId) {
  const db = await openDb();
  const tx = db.transaction([STORE_SETS, STORE_STATE], "readwrite");
  await requestToPromise(tx.objectStore(STORE_SETS).delete(setId));

  const active = await requestToPromise(tx.objectStore(STORE_STATE).get("activeSetId"));
  if (active?.value === setId) {
    await requestToPromise(tx.objectStore(STORE_STATE).put({ key: "activeSetId", value: null, updatedAt: new Date().toISOString() }));
  }

  await transactionDone(tx);
}

async function allocateIdNumbers(kind, count) {
  if (!count || count < 1) {
    return [];
  }

  const db = await openDb();
  const tx = db.transaction(STORE_STATE, "readwrite");
  const key = `counter:${kind}`;
  const current = await requestToPromise(tx.objectStore(STORE_STATE).get(key));
  const start = Number(current?.value || 0);
  const end = start + count;
  await requestToPromise(tx.objectStore(STORE_STATE).put({ key, value: end, updatedAt: new Date().toISOString() }));
  await transactionDone(tx);

  return Array.from({ length: count }, (_, index) => start + index + 1);
}

function formatId(kind, number) {
  return `${kind}_${String(number).padStart(4, "0")}`;
}

async function addLog(payload) {
  const db = await openDb();
  const tx = db.transaction(STORE_LOGS, "readwrite");
  const store = tx.objectStore(STORE_LOGS);
  await requestToPromise(
    store.add({
      timestamp: new Date().toISOString(),
      ...payload,
    })
  );

  const count = await requestToPromise(store.count());
  if (count > LOG_LIMIT) {
    const toDelete = count - LOG_LIMIT;
    const oldLogs = await requestToPromise(store.getAll());
    oldLogs
      .sort((a, b) => (a.timestamp > b.timestamp ? 1 : -1))
      .slice(0, toDelete)
      .forEach((item) => {
        store.delete(item.logId);
      });
  }

  await transactionDone(tx);
}

async function listLogs(limit = 20) {
  const db = await openDb();
  const tx = db.transaction(STORE_LOGS, "readonly");
  const logs = await requestToPromise(tx.objectStore(STORE_LOGS).getAll());
  await transactionDone(tx);

  return logs.sort((a, b) => (a.timestamp < b.timestamp ? 1 : -1)).slice(0, limit);
}

async function clearLogs() {
  const db = await openDb();
  const tx = db.transaction(STORE_LOGS, "readwrite");
  await requestToPromise(tx.objectStore(STORE_LOGS).clear());
  await transactionDone(tx);
}

function requestToPromise(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("IndexedDB request failed"));
  });
}

function transactionDone(transaction) {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error || new Error("IndexedDB transaction failed"));
    transaction.onabort = () => reject(transaction.error || new Error("IndexedDB transaction aborted"));
  });
}

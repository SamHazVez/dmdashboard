(() => {
  "use strict";

  const STORAGE_KEY = "grimoire-combat-state-v1";

  /** @typedef {{id:string, name:string, type:'player'|'enemy'|'npc', hpCurrent:number, hpMax:number, initiative:number, cr:number}} Combatant */

  /** Application state. Shape is what gets exported/imported as JSON. */
  let state = {
    round: 1,
    currentId: null,
    combatants: []
  };

  // ------------------------------------------------------------------
  // DOM refs
  // ------------------------------------------------------------------
  const el = {
    roundValue: document.getElementById("roundValue"),
    initList: document.getElementById("initList"),
    initCount: document.getElementById("initCount"),
    rowTemplate: document.getElementById("rowTemplate"),
    addForm: document.getElementById("addForm"),
    fName: document.getElementById("fName"),
    fType: document.getElementById("fType"),
    fInit: document.getElementById("fInit"),
    fHpMax: document.getElementById("fHpMax"),
    nextTurnBtn: document.getElementById("nextTurnBtn"),
    prevTurnBtn: document.getElementById("prevTurnBtn"),
    exportBtn: document.getElementById("exportBtn"),
    importInput: document.getElementById("importInput"),
    resetRoundBtn: document.getElementById("resetRoundBtn"),
    clearAllBtn: document.getElementById("clearAllBtn"),
    playersHpValue: document.getElementById("playersHpValue"),
    enemiesHpValue: document.getElementById("enemiesHpValue"),
    playersHpTempTag: document.getElementById("playersHpTempTag"),
    enemiesHpTempTag: document.getElementById("enemiesHpTempTag"),
    playersBarFill: document.getElementById("playersBarFill"),
    enemiesBarFill: document.getElementById("enemiesBarFill"),
    compareVerdict: document.getElementById("compareVerdict"),
    fCr: document.getElementById("fCr"),
    playersCrValue: document.getElementById("playersCrValue"),
    enemiesCrValue: document.getElementById("enemiesCrValue"),
    playersCrBarFill: document.getElementById("playersCrBarFill"),
    enemiesCrBarFill: document.getElementById("enemiesCrBarFill"),
    crCompareVerdict: document.getElementById("crCompareVerdict"),
    saveBtn: document.getElementById("saveBtn"),
    saveStatus: document.getElementById("saveStatus"),
    saveDot: document.getElementById("saveDot"),
    saveStatusText: document.getElementById("saveStatusText"),
  };

  // ------------------------------------------------------------------
  // Persistence
  // ------------------------------------------------------------------
  let saveIndicatorTimer = null;

  function formatTime(date) {
    return date.toLocaleTimeString("fr-CA", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  }

  function setSaveStatus(mode, message) {
    el.saveStatus.classList.remove("is-saved", "is-saving", "is-error");
    if (mode) el.saveStatus.classList.add(mode);
    el.saveStatusText.textContent = message;
  }

  function save() {
    clearTimeout(saveIndicatorTimer);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      saveIndicatorTimer = setTimeout(() => {
        setSaveStatus("is-saved", `Sauvegardé à ${formatTime(new Date())}`);
      }, 150);
    } catch (e) {
      console.warn("Impossible de sauvegarder l'état localement :", e);
      setSaveStatus("is-error", "Échec de la sauvegarde locale");
    }
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        setSaveStatus(null, "Non sauvegardé");
        return;
      }
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.combatants)) {
        state = normalizeState(parsed);
        setSaveStatus("is-saved", `Chargé depuis la dernière sauvegarde`);
      }
    } catch (e) {
      console.warn("État local corrompu, démarrage à vide.", e);
      setSaveStatus("is-error", "Sauvegarde locale corrompue");
    }
  }

  const SPELL_LEVELS = [1, 2, 3, 4, 5, 6, 7, 8, 9];

  function computeSpellTotal(spells) {
    return SPELL_LEVELS.reduce((sum, lvl) => sum + lvl * numberOr(spells[lvl], 0), 0);
  }

  function normalizeCombatant(c, i, { freshId = false } = {}) {
    const rawSpells = c.spells && typeof c.spells === "object" ? c.spells : {};
    const spells = {};
    for (const lvl of SPELL_LEVELS) spells[lvl] = Math.max(0, Math.round(numberOr(rawSpells[lvl], 0)));

    return {
      id: freshId || !c.id ? makeId() : c.id,
      name: typeof c.name === "string" && c.name.trim() ? c.name : `Combattant ${i + 1}`,
      type: ["player", "enemy", "npc"].includes(c.type) ? c.type : "npc",
      hpMax: numberOr(c.hpMax, 10),
      hpCurrent: numberOr(c.hpCurrent, numberOr(c.hpMax, 10)),
      hpTemp: Math.max(0, numberOr(c.hpTemp, 0)),
      initiative: numberOr(c.initiative, 0),
      cr: numberOr(c.cr, 0),
      spells,
      spellTotal: computeSpellTotal(spells),
    };
  }

  function normalizeState(raw) {
    const combatants = (raw.combatants || []).map((c, i) => normalizeCombatant(c, i));
    return {
      round: numberOr(raw.round, 1),
      currentId: raw.currentId ?? (combatants[0] ? combatants[0].id : null),
      combatants,
    };
  }

  function numberOr(v, fallback) {
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  }

  function makeId() {
    return "c_" + Math.random().toString(36).slice(2, 10);
  }

  // ------------------------------------------------------------------
  // Derived helpers
  // ------------------------------------------------------------------
  function sortedCombatants() {
    return [...state.combatants].sort((a, b) => b.initiative - a.initiative);
  }

  function findCombatant(id) {
    return state.combatants.find((c) => c.id === id);
  }

  // ------------------------------------------------------------------
  // Rendering
  // ------------------------------------------------------------------
  function render() {
    el.roundValue.textContent = String(state.round);

    const ordered = sortedCombatants();
    el.initCount.textContent = `${ordered.length} combattant${ordered.length === 1 ? "" : "s"}`;

    // Ensure currentId still points at something valid.
    if (ordered.length === 0) {
      state.currentId = null;
    } else if (!ordered.some((c) => c.id === state.currentId)) {
      state.currentId = ordered[0].id;
    }

    el.initList.innerHTML = "";
    for (const c of ordered) {
      el.initList.appendChild(buildRow(c));
    }

    renderComparison(ordered);
    el.prevTurnBtn.disabled = ordered.length === 0;
    el.nextTurnBtn.disabled = ordered.length === 0;
  }

  function applyCrFieldMode(c, crInput, crLabel) {
    if (c.type === "player") {
      crLabel.textContent = "NIV";
      crInput.step = "1";
      crInput.min = "0";
      crInput.title = "Niveau du personnage";
      crInput.value = Math.round(c.cr);
    } else {
      crLabel.textContent = "CR";
      crInput.step = "0.125";
      crInput.min = "0";
      crInput.title = "Challenge Rating";
      crInput.value = c.cr;
    }
  }

  function buildRow(c) {
    const node = el.rowTemplate.content.firstElementChild.cloneNode(true);
    node.dataset.id = c.id;
    node.classList.add(`type-${c.type}`);
    if (c.id === state.currentId) node.classList.add("is-active");
    if (c.hpCurrent <= 0) node.classList.add("is-dead");

    const initInput = node.querySelector(".init-input");
    const nameInput = node.querySelector(".name-input");
    const crInput = node.querySelector(".cr-input");
    const crLabel = node.querySelector(".cr-label");
    const typeSelect = node.querySelector(".type-select");
    const hpCurrentInput = node.querySelector(".hp-current-input");
    const hpTempInput = node.querySelector(".hp-temp-input");
    const hpMaxInput = node.querySelector(".hp-max-input");
    const hpBarFill = node.querySelector(".hp-bar-fill");
    const deleteBtn = node.querySelector(".row-delete");
    const spellsToggle = node.querySelector(".spells-toggle");
    const spellsPanel = node.querySelector(".spells-panel");
    const spellsTotalBadge = node.querySelector(".spells-total-badge");
    const spellInputs = node.querySelectorAll(".spell-input");

    initInput.value = c.initiative;
    nameInput.value = c.name;
    typeSelect.value = c.type;
    hpCurrentInput.value = c.hpCurrent;
    hpTempInput.value = c.hpTemp;
    hpMaxInput.value = c.hpMax;
    hpMaxInput.readOnly = true;

    applyCrFieldMode(c, crInput, crLabel);

    const ratio = c.hpMax > 0 ? c.hpCurrent / c.hpMax : 0;
    hpBarFill.style.width = `${Math.max(0, Math.min(1, ratio)) * 100}%`;
    hpBarFill.classList.remove("low", "critical");
    if (ratio <= 0.25) hpBarFill.classList.add("critical");
    else if (ratio <= 0.5) hpBarFill.classList.add("low");

    initInput.addEventListener("change", () => {
      c.initiative = numberOr(initInput.value, 0);
      save();
      render();
    });

    nameInput.addEventListener("input", () => {
      c.name = nameInput.value;
      save();
    });
    nameInput.addEventListener("blur", () => {
      if (!nameInput.value.trim()) {
        c.name = "Sans nom";
        nameInput.value = c.name;
        save();
      }
    });

    crInput.addEventListener("change", () => {
      let v = Math.max(0, numberOr(crInput.value, 0));
      if (c.type === "player") v = Math.round(v);
      c.cr = v;
      crInput.value = c.cr;
      save();
      render();
    });

    typeSelect.addEventListener("change", () => {
      c.type = typeSelect.value;
      save();
      render();
    });

    hpCurrentInput.addEventListener("change", () => {
      let v = numberOr(hpCurrentInput.value, 0);
      v = Math.max(0, Math.min(v, c.hpMax));
      c.hpCurrent = v;
      save();
      render();
    });

    hpTempInput.addEventListener("change", () => {
      const v = Math.max(0, Math.round(numberOr(hpTempInput.value, 0)));
      c.hpTemp = v;
      hpTempInput.value = v;
      save();
      render();
    });

    spellsToggle.addEventListener("click", () => {
      const expanded = spellsToggle.getAttribute("aria-expanded") === "true";
      spellsToggle.setAttribute("aria-expanded", String(!expanded));
      spellsPanel.hidden = expanded;
    });

    spellsTotalBadge.textContent = String(c.spellTotal);

    spellInputs.forEach((input) => {
      const lvl = Number(input.dataset.level);
      input.value = c.spells[lvl] || 0;
      input.addEventListener("change", () => {
        const v = Math.max(0, Math.round(numberOr(input.value, 0)));
        input.value = v;
        c.spells[lvl] = v;
        c.spellTotal = computeSpellTotal(c.spells);
        spellsTotalBadge.textContent = String(c.spellTotal);
        save();
      });
    });

    deleteBtn.addEventListener("click", () => {
      state.combatants = state.combatants.filter((x) => x.id !== c.id);
      save();
      render();
    });

    return node;
  }

  function renderComparison(ordered) {
    const players = ordered.filter((c) => c.type === "player");
    const enemies = ordered.filter((c) => c.type === "enemy");

    const playersCurrent = players.reduce((s, c) => s + c.hpCurrent, 0);
    const playersMax = players.reduce((s, c) => s + c.hpMax, 0);
    const playersTemp = players.reduce((s, c) => s + c.hpTemp, 0);
    const enemiesCurrent = enemies.reduce((s, c) => s + c.hpCurrent, 0);
    const enemiesMax = enemies.reduce((s, c) => s + c.hpMax, 0);
    const enemiesTemp = enemies.reduce((s, c) => s + c.hpTemp, 0);

    el.playersHpValue.textContent = `${playersCurrent} / ${playersMax}`;
    el.enemiesHpValue.textContent = `${enemiesCurrent} / ${enemiesMax}`;

    el.playersHpTempTag.hidden = playersTemp <= 0;
    el.playersHpTempTag.textContent = `+${playersTemp} temp`;
    el.enemiesHpTempTag.hidden = enemiesTemp <= 0;
    el.enemiesHpTempTag.textContent = `+${enemiesTemp} temp`;

    const playersEffective = playersCurrent + playersTemp;
    const enemiesEffective = enemiesCurrent + enemiesTemp;
    const total = playersEffective + enemiesEffective;
    const playersPct = total > 0 ? (playersEffective / total) * 100 : 50;
    const enemiesPct = total > 0 ? (enemiesEffective / total) * 100 : 50;
    el.playersBarFill.style.width = `${playersPct}%`;
    el.enemiesBarFill.style.width = `${enemiesPct}%`;

    if (players.length === 0 && enemies.length === 0) {
      el.compareVerdict.textContent = "Aucun combattant enregistré.";
    } else if (players.length === 0) {
      el.compareVerdict.textContent = "Aucun joueur dans le combat.";
    } else if (enemies.length === 0) {
      el.compareVerdict.textContent = "Aucun ennemi dans le combat.";
    } else if (playersEffective === enemiesEffective) {
      el.compareVerdict.textContent = "Forces à l'équilibre.";
    } else if (playersEffective > enemiesEffective) {
      const edge = total > 0 ? Math.round((playersEffective / total) * 100) : 50;
      el.compareVerdict.textContent = `Les joueurs dominent (${edge}% des PV en jeu, PV temporaires inclus).`;
    } else {
      const edge = total > 0 ? Math.round((enemiesEffective / total) * 100) : 50;
      el.compareVerdict.textContent = `Les ennemis dominent (${edge}% des PV en jeu, PV temporaires inclus).`;
    }

    // --- Comparaison Niveau (joueurs) vs CR (ennemis) ---
    const playersCr = players.reduce((s, c) => s + c.cr, 0);
    const enemiesCr = enemies.reduce((s, c) => s + c.cr, 0)*4;

    el.playersCrValue.textContent = String(Math.round(playersCr));
    el.enemiesCrValue.textContent = formatCr(enemiesCr);

    const crTotal = playersCr + enemiesCr;
    const playersCrPct = crTotal > 0 ? (playersCr / crTotal) * 100 : 50;
    const enemiesCrPct = crTotal > 0 ? (enemiesCr / crTotal) * 100 : 50;
    el.playersCrBarFill.style.width = `${playersCrPct}%`;
    el.enemiesCrBarFill.style.width = `${enemiesCrPct}%`;

    if (playersCr === 0 && enemiesCr === 0) {
      el.crCompareVerdict.textContent = "Aucune valeur renseignée.";
    } else if (playersCr === enemiesCr) {
      el.crCompareVerdict.textContent = "Niveau total et CR total à l'équilibre.";
    } else if (enemiesCr > playersCr) {
      el.crCompareVerdict.textContent = `CR ennemi total (${formatCr(enemiesCr)}) supérieur au niveau total des joueurs (${Math.round(playersCr)}) — combat potentiellement difficile.`;
    } else {
      el.crCompareVerdict.textContent = `Niveau total des joueurs (${Math.round(playersCr)}) supérieur au CR ennemi total (${formatCr(enemiesCr)}) — combat potentiellement facile.`;
    }
  }

  function formatCr(v) {
    // Affiche les CR fractionnaires usuels de D&D (1/8, 1/4, 1/2) proprement.
    const fractions = { 0.125: "1/8", 0.25: "1/4", 0.5: "1/2" };
    if (Number.isInteger(v)) return String(v);
    const rounded = Math.round(v * 1000) / 1000;
    if (fractions[rounded]) return fractions[rounded];
    return String(Math.round(rounded * 100) / 100);
  }

  // ------------------------------------------------------------------
  // Turn order
  // ------------------------------------------------------------------
  function advanceTurn(direction) {
    const ordered = sortedCombatants();
    if (ordered.length === 0) return;

    let idx = ordered.findIndex((c) => c.id === state.currentId);
    if (idx === -1) idx = 0;

    idx += direction;

    if (idx >= ordered.length) {
      idx = 0;
      state.round += 1;
    } else if (idx < 0) {
      idx = ordered.length - 1;
      state.round = Math.max(1, state.round - 1);
    }

    state.currentId = ordered[idx].id;
    save();
    render();
  }

  // ------------------------------------------------------------------
  // Import / export
  // ------------------------------------------------------------------
  function exportState() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
    a.href = url;
    a.download = `encounter-${stamp}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function importStateFromFile(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const rawList = Array.isArray(parsed)
          ? parsed
          : Array.isArray(parsed.combatants)
          ? parsed.combatants
          : null;

        if (!rawList) throw new Error("Format inattendu : aucune liste de combattants trouvée.");

        // Toujours des identifiants neufs à l'import, pour ne jamais entrer en
        // collision avec des combattants déjà présents dans la liste actuelle.
        const added = rawList.map((c, i) => normalizeCombatant(c, i, { freshId: true }));

        state.combatants.push(...added);
        if (state.currentId === null && added[0]) {
          state.currentId = added[0].id;
        }

        save();
        render();
      } catch (e) {
        alert("Le fichier JSON est invalide ou mal formé.");
        console.error(e);
      }
    };
    reader.onerror = () => alert("Impossible de lire ce fichier.");
    reader.readAsText(file);
  }

  // ------------------------------------------------------------------
  // Events
  // ------------------------------------------------------------------
  el.fType.addEventListener("change", updateAddFormCrMode);
  updateAddFormCrMode();

  function updateAddFormCrMode() {
    const fCrLabel = document.getElementById("fCrLabel");
    if (el.fType.value === "player") {
      fCrLabel.textContent = "Niveau";
      el.fCr.step = "1";
      el.fCr.min = "0";
      el.fCr.placeholder = "—";
    } else {
      fCrLabel.textContent = "CR";
      el.fCr.step = "0.125";
      el.fCr.min = "0";
      el.fCr.placeholder = "—";
    }
  }

  el.addForm.addEventListener("submit", (evt) => {
    evt.preventDefault();
    const name = el.fName.value.trim();
    if (!name) return;

    const type = el.fType.value;
    let crValue = Math.max(0, numberOr(el.fCr.value, 0));
    if (type === "player") crValue = Math.round(crValue);

    /** @type {Combatant} */
    const combatant = {
      id: makeId(),
      name,
      type,
      initiative: numberOr(el.fInit.value, 0),
      hpMax: Math.max(0, numberOr(el.fHpMax.value, 10)),
      hpCurrent: Math.max(0, numberOr(el.fHpMax.value, 10)),
      hpTemp: 0,
      cr: crValue,
      spells: Object.fromEntries(SPELL_LEVELS.map((lvl) => [lvl, 0])),
      spellTotal: 0,
    };
    state.combatants.push(combatant);
    if (state.currentId === null) state.currentId = combatant.id;

    save();
    render();
    updateAddFormCrMode();
    el.fName.focus();
  });

  el.nextTurnBtn.addEventListener("click", () => advanceTurn(1));
  el.prevTurnBtn.addEventListener("click", () => advanceTurn(-1));

  el.saveBtn.addEventListener("click", () => {
    save();
  });

  el.exportBtn.addEventListener("click", exportState);

  el.importInput.addEventListener("change", () => {
    const file = el.importInput.files && el.importInput.files[0];
    if (file) importStateFromFile(file);
    el.importInput.value = "";
  });

  el.resetRoundBtn.addEventListener("click", () => {
    if (!confirm("Remettre le round à 1 et repartir du premier combattant ?")) return;
    state.round = 1;
    const ordered = sortedCombatants();
    state.currentId = ordered[0] ? ordered[0].id : null;
    save();
    render();
  });

  el.clearAllBtn.addEventListener("click", () => {
    if (!confirm("Effacer tous les combattants et repartir de zéro ? Cette action est irréversible.")) return;
    state = { round: 1, currentId: null, combatants: [] };
    save();
    render();
  });

  document.addEventListener("keydown", (evt) => {
    const tag = (evt.target && evt.target.tagName) || "";
    if (["INPUT", "SELECT", "TEXTAREA"].includes(tag)) return;
    if (evt.key === "ArrowDown" || evt.key === " ") {
      evt.preventDefault();
      advanceTurn(1);
    } else if (evt.key === "ArrowUp") {
      evt.preventDefault();
      advanceTurn(-1);
    }
  });

  // ------------------------------------------------------------------
  // Boot
  // ------------------------------------------------------------------
  load();
  render();
})();

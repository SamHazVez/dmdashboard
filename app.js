(() => {
  "use strict";

  const STORAGE_KEY = "grimoire-combat-state-v1";

  /** @typedef {{id:string, name:string, type:'player'|'enemy'|'npc', hpCurrent:number, hpMax:number, initiative:number}} Combatant */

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
    playersBarFill: document.getElementById("playersBarFill"),
    enemiesBarFill: document.getElementById("enemiesBarFill"),
    compareVerdict: document.getElementById("compareVerdict"),
  };

  // ------------------------------------------------------------------
  // Persistence
  // ------------------------------------------------------------------
  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      console.warn("Impossible de sauvegarder l'état localement :", e);
    }
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.combatants)) {
        state = normalizeState(parsed);
      }
    } catch (e) {
      console.warn("État local corrompu, démarrage à vide.", e);
    }
  }

  function normalizeState(raw) {
    const combatants = (raw.combatants || []).map((c, i) => ({
      id: c.id || makeId(),
      name: typeof c.name === "string" && c.name.trim() ? c.name : `Combattant ${i + 1}`,
      type: ["player", "enemy", "npc"].includes(c.type) ? c.type : "npc",
      hpMax: numberOr(c.hpMax, 10),
      hpCurrent: numberOr(c.hpCurrent, numberOr(c.hpMax, 10)),
      initiative: numberOr(c.initiative, 0),
    }));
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

  function buildRow(c) {
    const node = el.rowTemplate.content.firstElementChild.cloneNode(true);
    node.dataset.id = c.id;
    node.classList.add(`type-${c.type}`);
    if (c.id === state.currentId) node.classList.add("is-active");
    if (c.hpCurrent <= 0) node.classList.add("is-dead");

    const initInput = node.querySelector(".init-input");
    const nameInput = node.querySelector(".name-input");
    const typeSelect = node.querySelector(".type-select");
    const hpCurrentInput = node.querySelector(".hp-current-input");
    const hpMaxInput = node.querySelector(".hp-max-input");
    const hpBarFill = node.querySelector(".hp-bar-fill");
    const deleteBtn = node.querySelector(".row-delete");

    initInput.value = c.initiative;
    nameInput.value = c.name;
    typeSelect.value = c.type;
    hpCurrentInput.value = c.hpCurrent;
    hpMaxInput.value = c.hpMax;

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

    hpMaxInput.addEventListener("change", () => {
      let v = Math.max(0, numberOr(hpMaxInput.value, c.hpMax));
      c.hpMax = v;
      if (c.hpCurrent > v) c.hpCurrent = v;
      save();
      render();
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
    const enemiesCurrent = enemies.reduce((s, c) => s + c.hpCurrent, 0);
    const enemiesMax = enemies.reduce((s, c) => s + c.hpMax, 0);

    el.playersHpValue.textContent = `${playersCurrent} / ${playersMax}`;
    el.enemiesHpValue.textContent = `${enemiesCurrent} / ${enemiesMax}`;

    const total = playersCurrent + enemiesCurrent;
    const playersPct = total > 0 ? (playersCurrent / total) * 100 : 50;
    const enemiesPct = total > 0 ? (enemiesCurrent / total) * 100 : 50;
    el.playersBarFill.style.width = `${playersPct}%`;
    el.enemiesBarFill.style.width = `${enemiesPct}%`;

    if (players.length === 0 && enemies.length === 0) {
      el.compareVerdict.textContent = "Aucun combattant enregistré.";
    } else if (players.length === 0) {
      el.compareVerdict.textContent = "Aucun joueur dans le combat.";
    } else if (enemies.length === 0) {
      el.compareVerdict.textContent = "Aucun ennemi dans le combat.";
    } else if (playersCurrent === enemiesCurrent) {
      el.compareVerdict.textContent = "Forces à l'équilibre.";
    } else if (playersCurrent > enemiesCurrent) {
      const edge = total > 0 ? Math.round((playersCurrent / total) * 100) : 50;
      el.compareVerdict.textContent = `Les joueurs dominent (${edge}% des PV en jeu).`;
    } else {
      const edge = total > 0 ? Math.round((enemiesCurrent / total) * 100) : 50;
      el.compareVerdict.textContent = `Les ennemis dominent (${edge}% des PV en jeu).`;
    }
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
        state = normalizeState(parsed);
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
  el.addForm.addEventListener("submit", (evt) => {
    evt.preventDefault();
    const name = el.fName.value.trim();
    if (!name) return;

    /** @type {Combatant} */
    const combatant = {
      id: makeId(),
      name,
      type: el.fType.value,
      initiative: numberOr(el.fInit.value, 0),
      hpMax: Math.max(0, numberOr(el.fHpMax.value, 10)),
      hpCurrent: Math.max(0, numberOr(el.fHpMax.value, 10)),
    };
    state.combatants.push(combatant);
    if (state.currentId === null) state.currentId = combatant.id;

    save();
    render();
    el.addForm.reset();
    el.fName.focus();
  });

  el.nextTurnBtn.addEventListener("click", () => advanceTurn(1));
  el.prevTurnBtn.addEventListener("click", () => advanceTurn(-1));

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

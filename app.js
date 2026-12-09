"use strict";

const key = "eorzea-mahjong-v1";
const defaultSettings = {scoring: "score", totalRounds: 3};

function readState(json) {
  return {players: [], rounds: [], settings: defaultSettings, ...JSON.parse(json ?? "{}")};
}
const element = id => document.getElementById(id);
const state = readState(localStorage.getItem(key));
const complete = round => round.every(table => table.result);
const number = new Intl.NumberFormat("zh-TW");
let selectedTable;
let resetRoster;

function make(tag, content, className) {
  const node = document.createElement(tag);
  if (content !== undefined) node.textContent = content;
  if (className) node.className = className;
  return node;
}

function action(label, handler) {
  const button = make("button", label, "ghost");
  button.type = "button";
  button.onclick = handler;
  return button;
}

function commit(next, message) {
  try {
    localStorage.setItem(key, JSON.stringify(next));
  } catch {
    element("notice").textContent = "瀏覽器無法儲存資料，請確認儲存空間與權限。";
    return false;
  }
  Object.assign(state, next);
  render();
  element("notice").textContent = message;
  return true;
}

function render() {
  const {scoring, totalRounds} = state.settings;
  const roundsDone = state.rounds.filter(complete).length;
  const count = state.players.length;
  const locked = state.rounds.length > 0;
  const fullTables = count >= 4 && count % 4 === 0;
  const draw = element("draw");
  element("scoring").value = scoring;
  element("roundCount").value = totalRounds;
  element("scoring").disabled = locked;
  element("roundCount").disabled = locked;
  element("saveSetup").disabled = locked;
  element("resetRounds").disabled = !locked;
  element("resetRoster").disabled = count === 0;
  element("setupHint").textContent = locked ? "賽事已開打。重置賽局後可變更設定。" : "首輪抽籤前可調整賽制。";
  const modeName = scoring === "score" ? "名次積分制" : "終局點數累計制";
  element("competitionSummary").textContent = "隨機分桌・" + totalRounds + " 輪・" + modeName;
  element("people").textContent = count;
  element("tables").textContent = fullTables ? count / 4 : "—";
  element("completed").textContent = roundsDone + " / " + totalRounds;
  draw.disabled = !fullTables || roundsDone !== state.rounds.length || state.rounds.length === totalRounds;
  if (roundsDone === totalRounds) draw.textContent = "全部輪次已完成";
  else if (roundsDone !== state.rounds.length) draw.textContent = "等候本輪戰績";
  else draw.textContent = "抽籤分桌 · 第 " + (state.rounds.length + 1) + " 輪";

  element("signup").hidden = locked;
  element("emptyRoster").hidden = count > 0;
  element("members").replaceChildren(...state.players.map(player => {
    const li = make("li", player);
    if (!locked) {
      const remove = action("移除", () => commit(
        {...state, players: state.players.filter(name => name !== player)}, "已移除 " + player
      ));
      remove.setAttribute("aria-label", "移除 " + player);
      li.append(remove);
    }
    return li;
  }));

  element("schedule").replaceChildren(...state.rounds.map((round, index) => {
    const details = make("details", undefined, "round");
    details.open = index === state.rounds.length - 1;
    const done = round.filter(table => table.result).length;
    details.append(make("summary", "第 " + (index + 1) + " 輪 · " + done + " / " + round.length + " 桌已回報"));
    round.forEach((table, tableIndex) => {
      const match = make("div", undefined, "match");
      match.append(make("strong", "第 " + (tableIndex + 1) + " 桌"));
      const summary = table.result
        ? table.result.map((row, position) => (position + 1) + ". " + row.player + "（" + number.format(row.points) + "）")
        : table.players;
      match.append(make("p", summary.join("、")));
      match.append(action(table.result ? "修改戰績" : "回報戰績", () => openReport(index, tableIndex)));
      details.append(match);
    });
    return details;
  }));
  renderRanking(roundsDone === totalRounds);
}

function compare(a, b) {
  if (state.settings.scoring === "points") return b.points - a.points;
  return b.score - a.score || b.wins - a.wins || b.points - a.points;
}

function renderRanking(finished) {
  const stats = new Map(state.players.map(player => [player, {player, games: 0, score: 0, wins: 0, points: 0}]));
  for (const round of state.rounds) {
    for (const table of round) {
      table.result?.forEach(({player, points}, position) => {
        const row = stats.get(player);
        row.games++;
        row.score += 4 - position;
        row.wins += Number(position === 0);
        row.points += points;
      });
    }
  }
  const ranking = [...stats.values()].filter(row => row.games).sort(compare);
  element("rankStatus").textContent = ranking.length ? (finished ? "最終排名" : "暫定排名") : "";
  element("rankEmpty").hidden = ranking.length !== 0;
  const showScore = state.settings.scoring === "score";
  element("leaderboard").hidden = ranking.length === 0;
  element("leaderboard").classList.toggle("by-points", !showScore);
  let rank = 1;
  element("scores").replaceChildren(...ranking.map((row, index) => {
    if (index && compare(ranking[index - 1], row)) rank = index + 1;
    const tr = make("tr");
    tr.append(...[rank, row.player, row.games, row.score, row.wins, number.format(row.points)]
      .map(value => make("td", value)));
    return tr;
  }));
}

function openReport(roundIndex, tableIndex) {
  selectedTable = {roundIndex, tableIndex};
  const table = state.rounds[roundIndex][tableIndex];
  element("reportTitle").textContent = "第 " + (roundIndex + 1) + " 輪 · 第 " + (tableIndex + 1) + " 桌";
  element("reportError").textContent = "";
  element("fields").replaceChildren(...table.players.map((player, index) => {
    const field = make("div", undefined, "field");
    const nameLabel = make("label", "第 " + (index + 1) + " 名");
    const select = make("select");
    select.name = "player" + index;
    select.required = true;
    const placeholder = new Option("選擇角色", "");
    placeholder.disabled = true;
    select.append(placeholder, ...table.players.map(name => new Option(name, name)));
    select.value = table.result?.[index].player ?? "";
    nameLabel.append(select);
    const pointsLabel = make("label", "終局點數");
    const input = make("input");
    input.type = "number";
    input.step = "1";
    input.min = "-1000000";
    input.max = "1000000";
    input.required = true;
    input.name = "points" + index;
    input.value = table.result?.[index].points ?? "";
    pointsLabel.append(input);
    field.append(nameLabel, pointsLabel);
    return field;
  }));
  element("report").showModal();
}

element("signup").addEventListener("submit", event => {
  event.preventDefault();
  const input = element("name");
  const name = input.value.trim();
  if (state.rounds.length) return;
  if (!name || state.players.some(player => player.toLowerCase() === name.toLowerCase())) {
    element("notice").textContent = "請輸入尚未加入的角色名稱。";
    return;
  }
  if (commit({...state, players: [...state.players, name]}, "已加入 " + name)) input.value = "";
  input.focus();
});

element("setup").addEventListener("submit", event => {
  event.preventDefault();
  if (state.rounds.length) return;
  const scoring = element("scoring").value;
  const totalRounds = element("roundCount").valueAsNumber;
  if (!Number.isSafeInteger(totalRounds) || totalRounds < 1) return;
  commit({...state, settings: {scoring, totalRounds}}, "賽事設定已儲存。");
});

function openReset(clearRoster) {
  resetRoster = clearRoster;
  element("resetTitle").textContent = clearRoster ? "清空參賽名單" : "重置賽局";
  element("resetDescription").textContent = clearRoster
    ? "將清空參賽名單、分桌和所有戰績，計分模式與輪數會保留。"
    : "將清除所有分桌和戰績，參賽名單與賽事設定會保留。";
  element("confirmReset").textContent = clearRoster ? "確認清空" : "確認重置";
  element("resetError").textContent = "";
  element("resetDialog").showModal();
}

element("resetRounds").onclick = () => openReset(false);
element("resetRoster").onclick = () => openReset(true);
element("cancelReset").onclick = () => element("resetDialog").close();
element("resetForm").addEventListener("submit", event => {
  event.preventDefault();
  const players = resetRoster ? [] : state.players;
  const message = resetRoster ? "已清空名單與戰績。" : "已重置賽局，可重新抽籤。";
  if (commit({...state, players, rounds: []}, message)) {
    element("resetDialog").close();
    element(resetRoster ? "name" : "scoring").focus();
  } else {
    element("resetError").textContent = element("notice").textContent;
  }
});

element("draw").addEventListener("click", () => {
  if (element("draw").disabled) return;
  const scoring = element("scoring").value;
  const totalRounds = element("roundCount").valueAsNumber;
  if (!state.rounds.length &&
      (scoring !== state.settings.scoring || totalRounds !== state.settings.totalRounds)) {
    element("setup").requestSubmit();
    if (scoring !== state.settings.scoring || totalRounds !== state.settings.totalRounds) return;
  }
  const pool = [...state.players];
  for (let i = pool.length - 1; i > 0; i--) {
    const other = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[other]] = [pool[other], pool[i]];
  }
  const tables = [];
  for (let i = 0; i < pool.length; i += 4) tables.push({players: pool.slice(i, i + 4), result: null});
  const rounds = [...state.rounds, tables];
  commit({...state, rounds}, "第 " + rounds.length + " 輪已完成分桌。");
});

element("result").addEventListener("submit", event => {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  const result = Array.from({length: 4}, (_, i) => ({player: data.get("player" + i), points: Number(data.get("points" + i))}));
  if (new Set(result.map(row => row.player)).size !== 4) {
    element("reportError").textContent = "每位角色只能出現在一個名次。";
    return;
  }
  const {roundIndex, tableIndex} = selectedTable;
  const rounds = structuredClone(state.rounds);
  rounds[roundIndex][tableIndex].result = result;
  if (commit({...state, rounds}, "戰績已儲存，積分榜已更新。")) {
    element("report").close();
    element("schedule").children[roundIndex].open = true;
    element("schedule").children[roundIndex].querySelectorAll("button")[tableIndex].focus();
  } else {
    element("reportError").textContent = element("notice").textContent;
  }
});

element("close").addEventListener("click", () => element("report").close());
window.addEventListener("storage", event => {
  if (event.key !== key || !event.newValue) return;
  element("report").close();
  element("resetDialog").close();
  Object.assign(state, readState(event.newValue));
  render();
});
render();

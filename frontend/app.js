const state = {
  role: "family",
  overview: null,
  analysis: null,
  granularity: "day",
  startDate: "",
  endDate: ""
};

const roleSelect = document.querySelector("#roleSelect");
const statsGrid = document.querySelector("#statsGrid");
const reservationList = document.querySelector("#reservationList");
const bedGrid = document.querySelector("#bedGrid");
const form = document.querySelector("#reservationForm");
const refreshBtn = document.querySelector("#refreshBtn");
const toast = document.querySelector("#toast");
const analysisPanel = document.querySelector("#analysisPanel");
const analysisSummary = document.querySelector("#analysisSummary");
const analysisChartArea = document.querySelector("#analysisChartArea");
const analysisRangeInfo = document.querySelector("#analysisRangeInfo");
const granularitySelect = document.querySelector("#granularitySelect");
const startDateInput = document.querySelector("#startDateInput");
const endDateInput = document.querySelector("#endDateInput");
const clearDateBtn = document.querySelector("#clearDateBtn");
const refreshAnalysisBtn = document.querySelector("#refreshAnalysisBtn");

const careLabels = {
  low: "低护理",
  medium: "中护理",
  high: "高护理"
};

const bedStatusLabels = {
  available: "可用",
  reserved: "预占",
  occupied: "入住",
  maintenance: "维护"
};

function showToast(message) {
  toast.textContent = message;
  toast.hidden = false;
  window.clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => {
    toast.hidden = true;
  }, 2600);
}

async function request(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      "X-Role": state.role,
      ...(options.headers || {})
    }
  });
  const payload = await response.json();
  if (!response.ok) {
    throw new Error(payload.error || "请求失败");
  }
  return payload;
}

async function loadOverview() {
  state.overview = await request("/api/overview");
  render();
}

async function loadAnalysis() {
  if (state.role !== "director") {
    state.analysis = null;
    return;
  }
  try {
    const params = new URLSearchParams();
    params.set("granularity", state.granularity);
    if (state.startDate) {
      params.set("startDate", state.startDate);
    }
    if (state.endDate) {
      params.set("endDate", state.endDate);
    }
    state.analysis = await request(`/api/approval-analysis?${params.toString()}`);
  } catch (error) {
    state.analysis = null;
  }
}

function render() {
  renderStats();
  renderReservations();
  renderBeds();
  renderAnalysis();
  form.querySelector("button").disabled = state.role !== "family";
}

function formatDurationLabel(minutes) {
  if (minutes < 60) {
    return `${minutes} 分钟`;
  }
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hours < 24) {
    return mins > 0 ? `${hours} 小时 ${mins} 分` : `${hours} 小时`;
  }
  const days = Math.floor(hours / 24);
  const remHours = hours % 24;
  return remHours > 0 ? `${days} 天 ${remHours} 小时` : `${days} 天`;
}

function formatPeriodLabel(isoString, granularity) {
  const d = new Date(isoString);
  if (granularity === "day") {
    return d.toLocaleDateString("zh-CN", { month: "2-digit", day: "2-digit" });
  }
  if (granularity === "week") {
    const end = new Date(d);
    end.setDate(end.getDate() + 6);
    return `${d.toLocaleDateString("zh-CN", { month: "2-digit", day: "2-digit" })}~${end.toLocaleDateString("zh-CN", { month: "2-digit", day: "2-digit" })}`;
  }
  return d.toLocaleDateString("zh-CN", { year: "numeric", month: "2-digit" });
}

function renderAnalysis() {
  if (state.role !== "director") {
    analysisPanel.hidden = true;
    return;
  }
  analysisPanel.hidden = false;

  if (!state.analysis) {
    analysisRangeInfo.innerHTML = "";
    analysisSummary.innerHTML = `<div class="analysis-empty">暂无分析数据，请点击"刷新分析"加载</div>`;
    analysisChartArea.innerHTML = "";
    return;
  }

  const range = state.analysis.range;
  const startLabel = range.startDate ? new Date(range.startDate).toLocaleDateString("zh-CN") : "无限制";
  const endLabel = range.endDate ? new Date(range.endDate).toLocaleDateString("zh-CN") : "无限制";
  const defaultHint = range.isDefault ? '<span class="analysis-default-hint">（默认近 30 天）</span>' : '<span class="analysis-custom-hint">（已指定范围）</span>';
  analysisRangeInfo.innerHTML = `
    <div class="analysis-range-display">
      <span class="analysis-range-label">统计区间：</span>
      <span class="analysis-range-value">${startLabel} 至 ${endLabel}</span>
      ${defaultHint}
    </div>
  `;

  analysisSummary.innerHTML = state.analysis.stages.map(stage => `
    <article class="analysis-summary-card">
      <div class="analysis-summary-head">
        <h3>${stage.label}</h3>
        <span class="analysis-count">${stage.overall.count} 条记录</span>
      </div>
      <div class="analysis-summary-metrics">
        <div class="analysis-metric">
          <span>平均等待</span>
          <strong>${formatDurationLabel(stage.overall.avg)}</strong>
        </div>
        <div class="analysis-metric analysis-peak">
          <span>历史峰值</span>
          <strong>${formatDurationLabel(stage.overall.peak)}</strong>
        </div>
      </div>
    </article>
  `).join("");

  const periods = state.analysis.periods;
  if (periods.length === 0) {
    analysisChartArea.innerHTML = `<div class="analysis-empty">当前时间段内暂无审批流转记录</div>`;
    return;
  }

  const maxPeak = Math.max(
    ...state.analysis.stages.flatMap(s => s.series.map(p => Math.max(p.avg, p.peak))),
    1
  );

  const stageColors = {
    reception: "#0f766e",
    nurse: "#2563eb",
    deposit: "#b45309"
  };

  analysisChartArea.innerHTML = `
    <div class="analysis-chart">
      <div class="analysis-chart-legend">
        ${state.analysis.stages.map(stage => `
          <span class="analysis-legend-item">
            <span class="analysis-legend-swatch analysis-swatch-${stage.key}"></span>
            ${stage.label} 平均
          </span>
          <span class="analysis-legend-item analysis-legend-peak">
            <span class="analysis-legend-swatch analysis-swatch-${stage.key}" style="opacity:0.35;border-style:dashed;"></span>
            ${stage.label} 峰值
          </span>
        `).join("")}
      </div>
      <div class="analysis-chart-grid">
        ${periods.map(period => {
          const periodLabel = formatPeriodLabel(period, state.analysis.granularity);
          const bars = state.analysis.stages.map(stage => {
            const point = stage.series.find(p => p.period === period) || { avg: 0, peak: 0, count: 0 };
            const avgHeight = Math.max(2, (point.avg / maxPeak) * 160);
            const peakHeight = Math.max(2, (point.peak / maxPeak) * 160);
            return `
              <div class="analysis-bar-group" title="${stage.label}：平均 ${formatDurationLabel(point.avg)}，峰值 ${formatDurationLabel(point.peak)}（${point.count} 条）">
                <div class="analysis-bar analysis-bar-${stage.key}" style="height:${avgHeight}px;"></div>
                <div class="analysis-bar analysis-bar-peak analysis-bar-${stage.key}" style="height:${peakHeight}px;"></div>
              </div>
            `;
          }).join("");
          return `
            <div class="analysis-chart-column">
              <div class="analysis-bars-wrap">${bars}</div>
              <div class="analysis-period-label">${periodLabel}</div>
            </div>
          `;
        }).join("")}
      </div>
      <div class="analysis-chart-scale">
        <span>0</span>
        <span>${formatDurationLabel(Math.round(maxPeak / 2))}</span>
        <span>${formatDurationLabel(maxPeak)}</span>
      </div>
    </div>
  `;
}

function renderStats() {
  const stats = state.overview.stats;
  const items = [
    ["床位总数", stats.bedsTotal],
    ["可用床位", stats.bedsAvailable],
    ["预占床位", stats.bedsReserved],
    ["已入住", stats.bedsOccupied],
    ["待处理", stats.pendingReservations],
    ["已驳回", stats.rejectedReservations],
    ["已确认押金", `¥${stats.confirmedDepositAmount}`]
  ];
  statsGrid.innerHTML = items.map(([label, value]) => `
    <article class="stat">
      <span>${label}</span>
      <strong>${value}</strong>
    </article>
  `).join("");
}

function renderReservations() {
  reservationList.innerHTML = state.overview.reservations.map(item => {
    const actions = getActions(item).map(action => `
      <button class="${action.className || ""}" data-id="${item.id}" data-action="${action.name}" data-version="${item.version}">
        ${action.label}
      </button>
    `).join("");
    const history = item.history.slice(0, 4).map(entry => `
      <li>${formatTime(entry.createdAt)} ${entry.actorName}：${entry.note}</li>
    `).join("");
    const attachments = item.attachments.map(entry => `
      <span class="attachment">${entry.name}</span>
    `).join("");

    return `
      <article class="reservation-card">
        <div class="reservation-head">
          <div>
            <h3>${item.elderName} / ${item.applicantName}</h3>
            <p>${item.id} · 版本 ${item.version}</p>
          </div>
          <span class="badge">${item.statusLabel}</span>
        </div>
        <div class="meta-grid">
          <div class="meta"><span>护理等级</span><strong>${careLabels[item.careLevel]}</strong></div>
          <div class="meta"><span>床位</span><strong>${item.bed ? item.bed.code : "未占用"}</strong></div>
          <div class="meta"><span>押金</span><strong>¥${item.depositAmount}</strong></div>
          <div class="meta"><span>更新时间</span><strong>${formatTime(item.updatedAt)}</strong></div>
        </div>
        ${item.rejectReason ? `<div class="meta"><span>驳回原因</span><strong>${item.rejectReason}</strong></div>` : ""}
        <div class="attachments">${attachments}</div>
        <div class="actions">${actions || "<span class=\"muted\">当前角色暂无可操作动作</span>"}</div>
        <ul class="history">${history}</ul>
      </article>
    `;
  }).join("");
}

function renderBeds() {
  bedGrid.innerHTML = state.overview.beds.map(item => `
    <article class="bed ${item.status}">
      <strong>${item.code}</strong>
      <span>${item.room} 房间 · ${careLabels[item.careLevel]}</span>
      <span>${bedStatusLabels[item.status]}</span>
      <span>${item.reservationId || "无预约占用"}</span>
    </article>
  `).join("");
}

function getActions(item) {
  const role = state.role;
  if (role === "family") {
    if (["submitted", "reception_approved", "nurse_approved"].includes(item.status)) {
      return [{ name: "withdraw", label: "撤回", className: "secondary" }];
    }
    if (item.status === "rejected") {
      return [{ name: "resubmit", label: "补材料重提" }];
    }
  }
  if (role === "reception" && item.status === "submitted") {
    return [
      { name: "approve_reception", label: "初审通过" },
      { name: "reject_reception", label: "驳回", className: "danger" }
    ];
  }
  if (role === "nurse" && item.status === "reception_approved") {
    return [
      { name: "approve_nurse", label: "评估通过" },
      { name: "reject_nurse", label: "驳回", className: "danger" }
    ];
  }
  if (role === "finance" && item.status === "nurse_approved") {
    return [
      { name: "confirm_deposit", label: "确认押金" },
      { name: "reject_finance", label: "驳回", className: "danger" }
    ];
  }
  return [];
}

async function submitReservation(event) {
  event.preventDefault();
  const body = Object.fromEntries(new FormData(form).entries());
  try {
    const payload = await request("/api/reservations", {
      method: "POST",
      body: JSON.stringify(body)
    });
    state.overview = payload.overview;
    render();
    showToast("预约已提交，床位已预占");
  } catch (error) {
    showToast(error.message);
  }
}

async function runAction(event) {
  const button = event.target.closest("button[data-action]");
  if (!button) {
    return;
  }

  const action = button.dataset.action;
  const body = { version: Number(button.dataset.version) };
  if (action.startsWith("reject")) {
    const reason = window.prompt("请输入驳回原因", "材料不完整，请补充后重提");
    if (!reason) {
      return;
    }
    body.reason = reason;
  }
  if (action === "resubmit") {
    const names = window.prompt("请输入补充附件名称，多个用英文逗号分隔", "supplement-health-report.pdf");
    if (!names) {
      return;
    }
    body.attachmentNames = names;
  }

  try {
    const payload = await request(`/api/reservations/${button.dataset.id}/actions/${action}`, {
      method: "POST",
      body: JSON.stringify(body)
    });
    state.overview = payload.overview;
    render();
    showToast("操作已完成，统计和历史已同步");
  } catch (error) {
    showToast(error.message);
  }
}

function formatTime(value) {
  return new Date(value).toLocaleString("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  });
}

roleSelect.addEventListener("change", async event => {
  state.role = event.target.value;
  if (state.role === "director") {
    await loadAnalysis();
  }
  render();
});
form.addEventListener("submit", submitReservation);
reservationList.addEventListener("click", runAction);
refreshBtn.addEventListener("click", () => loadOverview().catch(error => showToast(error.message)));
granularitySelect.addEventListener("change", async event => {
  state.granularity = event.target.value;
  await loadAnalysis();
  render();
});
startDateInput.addEventListener("change", event => {
  const value = event.target.value;
  if (value && state.endDate && value > state.endDate) {
    showToast("开始日期不能晚于结束日期");
    event.target.value = state.startDate;
    return;
  }
  state.startDate = value;
});
endDateInput.addEventListener("change", event => {
  const value = event.target.value;
  if (value && state.startDate && value < state.startDate) {
    showToast("结束日期不能早于开始日期");
    event.target.value = state.endDate;
    return;
  }
  state.endDate = value;
});
clearDateBtn.addEventListener("click", async () => {
  state.startDate = "";
  state.endDate = "";
  startDateInput.value = "";
  endDateInput.value = "";
  await loadAnalysis();
  render();
  showToast("时间范围已重置为默认");
});
refreshAnalysisBtn.addEventListener("click", async () => {
  try {
    await loadAnalysis();
    render();
    showToast("审批分析已刷新");
  } catch (error) {
    showToast(error.message);
  }
});

(async function init() {
  try {
    await loadOverview();
    if (state.role === "director") {
      await loadAnalysis();
      render();
    }
  } catch (error) {
    showToast(error.message);
  }
})();

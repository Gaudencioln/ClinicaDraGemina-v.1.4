const STORAGE_KEY = 'clinicas_gemina_pwa_v14';
const defaultState = { clinics: [], entries: [] };
let state = loadState();

const views = document.querySelectorAll('.view');
const toast = document.getElementById('toast');
const clinicForm = document.getElementById('clinicForm');
const clinicId = document.getElementById('clinicId');
const clinicName = document.getElementById('clinicName');
const clinicNote = document.getElementById('clinicNote');
const clinicCancelBtn = document.getElementById('clinicCancelBtn');
const clinicList = document.getElementById('clinicList');
const entryForm = document.getElementById('entryForm');
const entryClinic = document.getElementById('entryClinic');
const entryValue = document.getElementById('entryValue');
const entryDate = document.getElementById('entryDate');
const entryDescription = document.getElementById('entryDescription');
const todayEntriesList = document.getElementById('todayEntriesList');
const reportDate = document.getElementById('reportDate');
const reportContainer = document.getElementById('reportContainer');
const homeSummary = document.getElementById('homeSummary');

boot();

function boot() {
  setToday();
  bindEvents();
  renderAll();
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}

function bindEvents() {
  document.querySelectorAll('[data-go]').forEach(btn => {
    btn.addEventListener('click', () => switchView(btn.dataset.go));
  });

  clinicForm.addEventListener('submit', handleClinicSubmit);
  clinicCancelBtn.addEventListener('click', resetClinicForm);
  entryForm.addEventListener('submit', handleEntrySubmit);
  document.getElementById('generateReportBtn').addEventListener('click', renderReport);
  document.getElementById('shareImageBtn').addEventListener('click', shareReportImage);
  document.getElementById('exportBtn').addEventListener('click', exportBackup);
  document.getElementById('importFile').addEventListener('change', importBackup);
  document.getElementById('refreshTodayEntries').addEventListener('click', renderTodayEntries);
}

function switchView(id) {
  views.forEach(v => v.classList.toggle('active', v.id === id));
  if (id === 'relatoriosView') renderReport();
  if (id === 'lancamentosView') renderTodayEntries();
}

function loadState() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || structuredClone(defaultState);
  } catch {
    return structuredClone(defaultState);
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function structuredClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function setToday() {
  const today = todayISO();
  entryDate.value = today;
  reportDate.value = today;
}

function todayISO() {
  const now = new Date();
  const tzOffset = now.getTimezoneOffset() * 60000;
  return new Date(now - tzOffset).toISOString().slice(0, 10);
}

function money(value) {
  return Number(value || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function normalizeValue(v) {
  return Math.round(Number(v || 0) * 100) / 100;
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.remove('hidden');
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => toast.classList.add('hidden'), 2600);
}

function renderAll() {
  renderClinicOptions();
  renderClinics();
  renderTodayEntries();
  renderReport();
  renderHomeSummary();
}

function handleClinicSubmit(e) {
  e.preventDefault();
  const name = clinicName.value.trim();
  const note = clinicNote.value.trim();
  if (!name) return showToast('Informe o nome da clínica.');

  if (clinicId.value) {
    const clinic = state.clinics.find(c => c.id === clinicId.value);
    if (clinic) {
      clinic.name = name;
      clinic.note = note;
      showToast('Clínica atualizada.');
    }
  } else {
    state.clinics.push({ id: crypto.randomUUID(), name, note, createdAt: Date.now() });
    showToast('Clínica cadastrada.');
  }

  saveState();
  resetClinicForm();
  renderAll();
}

function resetClinicForm() {
  clinicId.value = '';
  clinicName.value = '';
  clinicNote.value = '';
  clinicCancelBtn.classList.add('hidden');
}

function renderClinics() {
  if (!state.clinics.length) {
    clinicList.className = 'list-stack empty-state';
    clinicList.innerHTML = 'Nenhuma clínica cadastrada.';
    return;
  }

  clinicList.className = 'list-stack';
  clinicList.innerHTML = state.clinics.map(clinic => `
    <div class="list-item">
      <div>
        <h4>${escapeHtml(clinic.name)}</h4>
        <small>${escapeHtml(clinic.note || 'Sem observação')}</small>
      </div>
      <div class="item-actions">
        <button class="secondary-btn" onclick="editClinic('${clinic.id}')">Editar</button>
      </div>
    </div>
  `).join('');
}

window.editClinic = function(id) {
  const clinic = state.clinics.find(c => c.id === id);
  if (!clinic) return;
  clinicId.value = clinic.id;
  clinicName.value = clinic.name;
  clinicNote.value = clinic.note || '';
  clinicCancelBtn.classList.remove('hidden');
  switchView('clinicasView');
  window.scrollTo({ top: 0, behavior: 'smooth' });
};

function renderClinicOptions() {
  const options = state.clinics.map(c => `<option value="${c.id}">${escapeHtml(c.name)}</option>`).join('');
  entryClinic.innerHTML = state.clinics.length ? options : '<option value="">Cadastre uma clínica primeiro</option>';
}

function handleEntrySubmit(e) {
  e.preventDefault();
  if (!state.clinics.length) return showToast('Cadastre uma clínica antes de lançar.');

  const clinicIdValue = entryClinic.value;
  const type = document.querySelector('input[name="entryType"]:checked')?.value;
  const value = normalizeValue(entryValue.value);
  const date = entryDate.value;
  const description = entryDescription.value.trim();

  if (!clinicIdValue || !type || !value || value <= 0 || !date) {
    return showToast('Preencha clínica, tipo, valor e data.');
  }

  state.entries.unshift({
    id: crypto.randomUUID(), clinicId: clinicIdValue, type, value, date, description, createdAt: Date.now()
  });

  saveState();
  entryValue.value = '';
  entryDescription.value = '';
  entryDate.value = todayISO();
  showToast('Lançamento salvo.');
  renderAll();
  switchView('lancamentosView');
}

function renderTodayEntries() {
  const today = todayISO();
  const items = state.entries.filter(e => e.date === today);
  if (!items.length) {
    todayEntriesList.className = 'list-stack empty-state';
    todayEntriesList.innerHTML = 'Nenhum lançamento hoje.';
    renderHomeSummary();
    return;
  }

  todayEntriesList.className = 'list-stack';
  todayEntriesList.innerHTML = items.map(item => {
    const clinic = state.clinics.find(c => c.id === item.clinicId);
    return `
      <div class="list-item">
        <div>
          <h4>${escapeHtml(clinic?.name || 'Clínica removida')}</h4>
          <p><span class="badge ${item.type}">${item.type === 'entrada' ? 'Entrada' : 'Saída'}</span> ${money(item.value)}</p>
          <small>${formatDate(item.date)}${item.description ? ' • ' + escapeHtml(item.description) : ''}</small>
        </div>
        <div class="item-actions">
          <button class="secondary-btn" onclick="deleteEntry('${item.id}')">Excluir</button>
        </div>
      </div>
    `;
  }).join('');

  renderHomeSummary();
}

window.deleteEntry = function(id) {
  if (!confirm('Deseja excluir este lançamento?')) return;
  state.entries = state.entries.filter(e => e.id !== id);
  saveState();
  showToast('Lançamento excluído.');
  renderAll();
};

function getReportData(date) {
  const entries = state.entries.filter(e => e.date === date);
  const clinics = state.clinics.map(clinic => {
    const clinicEntries = entries.filter(e => e.clinicId === clinic.id);
    const totalEntrada = clinicEntries.filter(e => e.type === 'entrada').reduce((sum, e) => sum + e.value, 0);
    const totalSaida = clinicEntries.filter(e => e.type === 'saida').reduce((sum, e) => sum + e.value, 0);
    return {
      id: clinic.id,
      name: clinic.name,
      note: clinic.note || '',
      entrada: totalEntrada,
      saida: totalSaida,
      total: totalEntrada - totalSaida
    };
  });

  const totalEntradas = clinics.reduce((sum, c) => sum + c.entrada, 0);
  const totalSaidas = clinics.reduce((sum, c) => sum + c.saida, 0);
  return {
    date,
    clinics,
    totalEntradas,
    totalSaidas,
    totalLiquido: totalEntradas - totalSaidas,
    movementCount: entries.length
  };
}

function renderReport() {
  const data = getReportData(reportDate.value || todayISO());
  const clinicCards = data.clinics.map(clinic => `
    <div class="report-clinic-card">
      <h3>${escapeHtml(clinic.name)}</h3>
      <div class="report-line"><span>Entrou</span><strong class="positive">${money(clinic.entrada)}</strong></div>
      <div class="report-line"><span>Saiu</span><strong class="negative">${money(clinic.saida)}</strong></div>
      <div class="report-line"><span>Total</span><strong class="neutral">${money(clinic.total)}</strong></div>
    </div>
  `).join('');

  reportContainer.innerHTML = `
    <div class="report-header-card">
      <img src="logo.png" alt="Logo da Clínica Integrada Gêmina Jovino" />
      <h3>Relatório Financeiro</h3>
      <p>${formatDate(data.date)} • ${data.movementCount} lançamento(s)</p>
    </div>
    ${clinicCards || '<div class="report-clinic-card"><p class="muted">Nenhuma clínica cadastrada.</p></div>'}
    <div class="report-total-card">
      <h3>Fechamento Geral</h3>
      <div class="report-line"><span>Total de entradas</span><strong class="positive">${money(data.totalEntradas)}</strong></div>
      <div class="report-line"><span>Total de saídas</span><strong class="negative">${money(data.totalSaidas)}</strong></div>
      <div class="report-line"><span>Total líquido</span><strong class="neutral">${money(data.totalLiquido)}</strong></div>
    </div>
  `;
}

function renderHomeSummary() {
  const data = getReportData(todayISO());
  homeSummary.innerHTML = `
    <div class="stats-card"><span>Clínicas cadastradas</span><strong>${state.clinics.length}</strong></div>
    <div class="stats-card"><span>Entradas hoje</span><strong>${money(data.totalEntradas)}</strong></div>
    <div class="stats-card"><span>Saídas hoje</span><strong>${money(data.totalSaidas)}</strong></div>
    <div class="stats-card"><span>Total líquido hoje</span><strong>${money(data.totalLiquido)}</strong></div>
  `;
}

function exportBackup() {
  const payload = {
    app: 'PWA Clinicas Gemina Jovino',
    version: '1.4-completa',
    exportedAt: new Date().toISOString(),
    data: state
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `backup-clinicas-gemina-jovino-${todayISO()}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('Backup exportado.');
}

function importBackup(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const payload = JSON.parse(reader.result);
      if (!payload?.data?.clinics || !payload?.data?.entries) throw new Error('Arquivo inválido');
      if (!confirm('Importar o backup substitui todos os dados atuais. Deseja continuar?')) return;
      state = payload.data;
      saveState();
      renderAll();
      showToast('Backup importado com sucesso.');
      event.target.value = '';
    } catch {
      showToast('Arquivo de backup inválido.');
    }
  };
  reader.readAsText(file);
}

async function shareReportImage() {
  const data = getReportData(reportDate.value || todayISO());
  if (!data.clinics.length) {
    showToast('Cadastre pelo menos uma clínica para gerar o relatório.');
    return;
  }

  const file = await buildReportImageFile(data);
  if (!file) {
    showToast('Não foi possível gerar a imagem do relatório.');
    return;
  }

  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({
        files: [file],
        title: `Relatório ${formatDate(data.date)}`,
        text: `Relatório financeiro de ${formatDate(data.date)}`
      });
      return;
    }
  } catch {}

  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  a.click();
  URL.revokeObjectURL(url);
  showToast('Imagem do relatório baixada no aparelho.');
}

async function buildReportImageFile(data) {
  const canvas = document.createElement('canvas');
  const width = 1080;
  const headerHeight = 300;
  const clinicBlock = 170;
  const footerHeight = 230;
  const height = headerHeight + Math.max(1, data.clinics.length) * clinicBlock + footerHeight;
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#f5f7fb';
  ctx.fillRect(0, 0, width, height);

  const logo = await loadImage('logo.png');
  const logoWidth = 190;
  const logoHeight = 190;
  ctx.drawImage(logo, (width - logoWidth) / 2, 30, logoWidth, logoHeight);

  ctx.fillStyle = '#0c566f';
  ctx.font = 'bold 40px Arial';
  ctx.textAlign = 'center';
  ctx.fillText('Relatório Financeiro', width / 2, 245);

  ctx.fillStyle = '#516771';
  ctx.font = '28px Arial';
  ctx.fillText(formatDate(data.date), width / 2, 285);

  let y = 330;
  data.clinics.forEach(clinic => {
    roundRect(ctx, 50, y, width - 100, 145, 24, '#ffffff', '#d7e6ed');
    ctx.textAlign = 'left';
    ctx.fillStyle = '#18303a';
    ctx.font = 'bold 31px Arial';
    ctx.fillText(clinic.name, 85, y + 44);

    ctx.font = '26px Arial';
    ctx.fillStyle = '#237a4b';
    ctx.fillText(`Entrou: ${money(clinic.entrada)}`, 85, y + 88);
    ctx.fillStyle = '#b64646';
    ctx.fillText(`Saiu: ${money(clinic.saida)}`, 85, y + 124);
    ctx.fillStyle = '#0c566f';
    ctx.font = 'bold 28px Arial';
    ctx.textAlign = 'right';
    ctx.fillText(`Total: ${money(clinic.total)}`, width - 85, y + 104);
    y += clinicBlock;
  });

  roundRect(ctx, 50, height - footerHeight + 20, width - 100, 165, 24, '#ffffff', '#cbdfe8');
  ctx.textAlign = 'left';
  ctx.fillStyle = '#18303a';
  ctx.font = 'bold 34px Arial';
  ctx.fillText('Fechamento Geral', 85, height - footerHeight + 62);

  ctx.font = '28px Arial';
  ctx.fillStyle = '#237a4b';
  ctx.fillText(`Entradas: ${money(data.totalEntradas)}`, 85, height - footerHeight + 105);
  ctx.fillStyle = '#b64646';
  ctx.fillText(`Saídas: ${money(data.totalSaidas)}`, 85, height - footerHeight + 145);
  ctx.fillStyle = '#0c566f';
  ctx.font = 'bold 30px Arial';
  ctx.fillText(`Total líquido: ${money(data.totalLiquido)}`, 85, height - footerHeight + 185);

  return new Promise(resolve => {
    canvas.toBlob(blob => {
      if (!blob) return resolve(null);
      resolve(new File([blob], `relatorio-${data.date}.png`, { type: 'image/png' }));
    }, 'image/png');
  });
}

function roundRect(ctx, x, y, width, height, radius, fill, stroke) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + width - radius, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
  ctx.lineTo(x + width, y + height - radius);
  ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  ctx.lineTo(x + radius, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 2;
  ctx.stroke();
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function escapeHtml(text) {
  return String(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function formatDate(dateString) {
  if (!dateString) return '-';
  const [y, m, d] = dateString.split('-');
  return `${d}/${m}/${y}`;
}

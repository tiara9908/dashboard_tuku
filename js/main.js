const state = { data: [], filtered: [], minDate: '', maxDate: '' };
const rawState = { page: 1, size: 20, query: '' };
const rupiah = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 });
const number = new Intl.NumberFormat('id-ID');
const shortRp = value => value >= 1e9 ? `Rp ${(value / 1e9).toFixed(1)}M` : value >= 1e6 ? `Rp ${(value / 1e6).toFixed(1)}jt` : value >= 1e3 ? `Rp ${(value / 1e3).toFixed(0)}rb` : rupiah.format(value);
const parseDate = value => new Date(`${value}T00:00:00`);
const monthKey = value => value.slice(0, 7);
const monthLabel = value => new Intl.DateTimeFormat('id-ID', { month: 'short', year: '2-digit' }).format(parseDate(`${value}-01`));
const formatDate = value => new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }).format(parseDate(value));
const sum = (items, fn) => items.reduce((total, item) => total + fn(item), 0);
const revenue = item => item.jumlah * item.harga;
const percent = (part, whole) => whole ? (part / whole * 100) : 0;

async function loadData() {
  try {
    const response = await fetch('asset/penjualan-kopi-tuku-simulasi.json');
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    if (!Array.isArray(data) || !data.length) throw new Error('JSON tidak berisi data.');
    const required = ['tanggal','cabang','produk','kategori','jumlah','harga','pembayaran','karyawan'];
    const invalid = data.find(item => required.some(key => item[key] === undefined));
    if (invalid) throw new Error('Format JSON tidak sesuai.');
    state.data = data;
    state.maxDate = data.map(d => d.tanggal).sort().at(-1);
    setupFilters();
    setupRawTable();
    applyFilters();
    document.getElementById('dataStatus').textContent = `${number.format(data.length)} baris data`;
    document.getElementById('updatedAt').textContent = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date());
  } catch (error) {
    const panel = document.getElementById('errorPanel');
    panel.hidden = false;
    panel.textContent = `Gagal memuat data: ${error.message}. Jalankan dashboard melalui server lokal (Live Server) dan pastikan JSON tersedia.`;
    document.getElementById('dataStatus').textContent = 'Data gagal dimuat';
  }

  function setupRawTable() {
    document.getElementById('dataSearch').addEventListener('input', event => {
      rawState.query = event.target.value.trim().toLowerCase();
      rawState.page = 1;
      renderRawTable();
    });
    document.getElementById('pageSize').addEventListener('change', event => {
      rawState.size = Number(event.target.value);
      rawState.page = 1;
      renderRawTable();
    });
    document.getElementById('prevPage').addEventListener('click', () => {
      rawState.page--;
      renderRawTable();
    });
    document.getElementById('nextPage').addEventListener('click', () => {
      rawState.page++;
      renderRawTable();
    });
    renderRawTable();
  }

  function renderRawTable() {
    const query = rawState.query;
    const rows = state.data.filter(item => {
      if (!query) return true;
      return [item.tanggal,item.cabang,item.produk,item.kategori,item.jumlah,item.harga,item.pembayaran,item.karyawan,revenue(item)]
        .some(value => String(value).toLowerCase().includes(query));
    });
    const totalPages = Math.max(1, Math.ceil(rows.length / rawState.size));
    rawState.page = Math.min(rawState.page, totalPages);
    const start = (rawState.page - 1) * rawState.size;
    const pageRows = rows.slice(start, start + rawState.size);
    document.getElementById('rawCount').textContent = `${number.format(rows.length)} baris data`;
    document.getElementById('rawTable').innerHTML = pageRows.length ? pageRows.map((item, index) => `
      <tr>
        <td>${start + index + 1}</td>
        <td>${item.tanggal}</td>
        <td>${item.cabang}</td>
        <td>${item.produk}</td>
        <td>${item.kategori}</td>
        <td>${number.format(item.jumlah)}</td>
        <td>${item.harga}</td>
        <td>${item.pembayaran}</td>
        <td>${item.karyawan}</td>
        <td><strong>${rupiah.format(revenue(item))}</strong></td>
      </tr>`).join('') : '<tr><td colspan="10" class="table-empty">Tidak ada data yang cocok.</td></tr>';
    document.getElementById('pageInfo').textContent = `Halaman ${rawState.page} dari ${totalPages}`;
    document.getElementById('prevPage').disabled = rawState.page <= 1;
    document.getElementById('nextPage').disabled = rawState.page >= totalPages;
  }
}

function setupFilters() {
  const ids = ['startDate','endDate'];
  ids.forEach(id => document.getElementById(id).addEventListener('change', applyFilters));
  document.getElementById('startDate').value = state.minDate;
  document.getElementById('endDate').value = state.maxDate;
  document.getElementById('startDate').min = state.minDate;
  document.getElementById('startDate').max = state.maxDate;
  document.getElementById('endDate').min = state.minDate;
  document.getElementById('endDate').max = state.maxDate;
  fillSelect('branchFilter', 'cabang');
  fillSelect('categoryFilter', 'kategori');
  fillSelect('paymentFilter', 'pembayaran');
  ['branchFilter','categoryFilter','paymentFilter'].forEach(id => document.getElementById(id).addEventListener('change', applyFilters));
  document.getElementById('resetFilters').addEventListener('click', () => {
    document.getElementById('startDate').value = state.minDate;
    document.getElementById('endDate').value = state.maxDate;
    ['branchFilter','categoryFilter','paymentFilter'].forEach(id => document.getElementById(id).value = '');
    applyFilters();
  });
}

function fillSelect(id, key) {
  const select = document.getElementById(id);
  [...new Set(state.data.map(item => item[key]))].sort().forEach(value => {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = value;
    select.append(option);
  });
}

function applyFilters() {
  const start = document.getElementById('startDate').value || state.minDate;
  const end = document.getElementById('endDate').value || state.maxDate;
  const branch = document.getElementById('branchFilter').value;
  const category = document.getElementById('categoryFilter').value;
  const payment = document.getElementById('paymentFilter').value;
  state.filtered = state.data.filter(item =>
    item.tanggal >= start && item.tanggal <= end &&
    (!branch || item.cabang === branch) &&
    (!category || item.kategori === category) &&
    (!payment || item.pembayaran === payment)
  );
  renderAll();
}

function group(items, key, fn) {
  const map = new Map();
  items.forEach(item => {
    const k = typeof key === 'function' ? key(item) : item[key];
    map.set(k, (map.get(k) || 0) + fn(item));
  });
  return [...map.entries()].sort((a,b) => b[1] - a[1]);
}

function renderAll() {
  const items = state.filtered;
  const totalRevenue = sum(items, revenue);
  const units = sum(items, d => d.jumlah);
  const avg = items.length ? totalRevenue / items.length : 0;
  document.getElementById('revenueKpi').textContent = shortRp(totalRevenue);
  document.getElementById('unitsKpi').textContent = number.format(units);
  document.getElementById('averageKpi').textContent = shortRp(avg);
  document.getElementById('transactionKpi').textContent = number.format(items.length);
  document.getElementById('unitsDetail').textContent = `${number.format(items.length)} baris transaksi`;
  document.getElementById('transactionDetail').textContent = `${number.format(new Set(items.map(d => d.tanggal)).size)} hari aktif`;
  renderEmployee(items);
  renderGrowth(items);
  renderTrend(items);
  renderBranches(items);
  renderProducts(items);
  renderPayments(items);
  renderInsights(items);
  renderTable(items);
}

function renderEmployee(items) {
  const nameEl = document.getElementById('employeeKpi');
  const detailEl = document.getElementById('employeeDetail');
  const employees = group(items, 'karyawan', revenue).sort((a,b) => b[1] - a[1]);
  if (!employees.length) {
    nameEl.textContent = '-';
    detailEl.textContent = 'Tidak ada data pada filter ini';
    return;
  }
  const [name, employeeRevenue] = employees[0];
  const units = sum(items.filter(item => item.karyawan === name), item => item.jumlah);
  nameEl.textContent = name;
  detailEl.textContent = `${shortRp(employeeRevenue)} • ${number.format(units)} unit`;
}

function renderGrowth(items) {
  const monthly = group(items, d => monthKey(d.tanggal), revenue).sort((a,b) => a[0].localeCompare(b[0]));
  let text = 'Belum ada periode pembanding';
  if (monthly.length > 1) {
    const current = monthly.at(-1)[1], previous = monthly.at(-2)[1];
    const change = previous ? (current - previous) / previous * 100 : 0;
    text = `${change >= 0 ? '▲' : '▼'} ${Math.abs(change).toFixed(1)}% dari bulan sebelumnya`;
  }
  document.getElementById('revenueChange').textContent = text;
}

function renderTrend(items) {
  const el = document.getElementById('trendChart');
  const monthly = group(items, d => monthKey(d.tanggal), revenue).sort((a,b) => a[0].localeCompare(b[0]));
  const units = group(items, d => monthKey(d.tanggal), d => d.jumlah).sort((a,b) => a[0].localeCompare(b[0]));
  if (!monthly.length) return el.innerHTML = '<div class="table-empty">Tidak ada data pada filter ini.</div>';
  const w=900,h=250,p={l:55,r:25,t:15,b:38}, iw=w-p.l-p.r, ih=h-p.t-p.b;
  const revMax=Math.max(...monthly.map(d=>d[1]))*1.15 || 1;
  const unitMax=Math.max(...units.map(d=>d[1]))*1.15 || 1;
  const x=i=>p.l+(monthly.length===1?iw/2:i*iw/(monthly.length-1));
  const y=v=>p.t+ih-(v/revMax)*ih;
  const yu=v=>p.t+ih-(v/unitMax)*ih;
  const revPts=monthly.map((d,i)=>`${x(i)},${y(d[1])}`).join(' ');
  const unitMap=new Map(units);
  const unitPts=monthly.map((d,i)=>`${x(i)},${yu(unitMap.get(d[0])||0)}`).join(' ');
  const area=`${p.l},${p.t+ih} ${revPts} ${x(monthly.length-1)},${p.t+ih}`;
  let grid='';
  for(let i=0;i<=4;i++){const yy=p.t+ih*i/4;grid+=`<line class="grid-line" x1="${p.l}" y1="${yy}" x2="${w-p.r}" y2="${yy}"/><text class="axis-label" x="${p.l-9}" y="${yy+3}" text-anchor="end">${shortRp(revMax*(1-i/4))}</text>`}
  const labels=monthly.map((d,i)=>`<text class="axis-label" x="${x(i)}" y="${h-10}" text-anchor="middle">${monthLabel(d[0])}</text>`).join('');
  const points=monthly.map((d,i)=>`<circle class="point" cx="${x(i)}" cy="${y(d[1])}" r="4"><title>${monthLabel(d[0])}: ${rupiah.format(d[1])}</title></circle>`).join('');
  el.innerHTML=`<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><defs><linearGradient id="areaGradient" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5a918b" stop-opacity=".18"/><stop offset="1" stop-color="#5a918b" stop-opacity="0"/></linearGradient></defs>${grid}<polygon class="area-main" points="${area}"/><polyline class="line-main" points="${revPts}"/><polyline class="line-secondary" points="${unitPts}"/>${points}${labels}</svg>`;
}

function renderBranches(items) {
  const el=document.getElementById('branchChart');
  const rows=group(items,'cabang',revenue).sort((a,b)=>b[1]-a[1]);
  if(!rows.length)return el.innerHTML='<div class="table-empty">Tidak ada data.</div>';
  const max=rows[0][1]||1;
  el.innerHTML=rows.map(([name,value])=>`<div class="bar-row"><span class="bar-label">${name}</span><div class="bar-track"><div class="bar-fill" style="width:${value/max*100}%"></div></div><span class="bar-value">${shortRp(value)}</span></div>`).join('');
}

function renderProducts(items) {
  const el=document.getElementById('productChart');
  const rows=group(items,'produk',d=>d.jumlah).sort((a,b)=>b[1]-a[1]).slice(0,6);
  if(!rows.length)return el.innerHTML='<div class="table-empty">Tidak ada data.</div>';
  const total=sum(items,d=>d.jumlah);
  el.innerHTML=rows.map(([name,value],i)=>`<div class="product-row"><span class="rank">${i+1}</span><div><div class="product-name">${name}</div><div class="product-meta">${percent(value,total).toFixed(1)}% dari total unit</div></div><div class="product-value">${number.format(value)}<small>unit</small></div></div>`).join('');
}

function renderPayments(items) {
  const el=document.getElementById('paymentChart');
  const rows=group(items,'pembayaran',revenue).sort((a,b)=>b[1]-a[1]);
  if(!rows.length)return el.innerHTML='<div class="table-empty">Tidak ada data.</div>';
  const colors=['#5a918b','#d7a27b','#88b8b0','#b9d3cd','#d2dedb'];
  const total=rows.reduce((s,d)=>s+d[1],0);
  let cursor=0;
  const stops=rows.map((d,i)=>{const start=cursor;cursor+=d[1]/total*100;return `${colors[i%colors.length]} ${start}% ${cursor}%`}).join(',');
  const legend=rows.map(([name,value],i)=>`<div class="payment-item"><i style="background:${colors[i%colors.length]}"></i><div>${name}<small>${percent(value,total).toFixed(1)}% dari pendapatan</small></div><strong>${shortRp(value)}</strong></div>`).join('');
  el.innerHTML=`<div class="donut" style="background:conic-gradient(${stops})"><div class="donut-center"><strong>${shortRp(total)}</strong><span>TOTAL</span></div></div><div class="payment-legend">${legend}</div>`;
}

function renderInsights(items) {
  const el=document.getElementById('insights');
  if(!items.length)return el.innerHTML='<div class="table-empty">Tidak ada insight pada filter ini.</div>';
  const branches=group(items,'cabang',revenue).sort((a,b)=>b[1]-a[1]);
  const products=group(items,'produk',d=>d.jumlah).sort((a,b)=>b[1]-a[1]);
  const payments=group(items,'pembayaran',revenue).sort((a,b)=>b[1]-a[1]);
  const totalRevenue=sum(items,revenue);
  const insights=[
    ['01','Cabang terkuat',`${branches[0][0]} menghasilkan ${shortRp(branches[0][1])}, atau ${percent(branches[0][1],totalRevenue).toFixed(1)}% dari pendapatan terfilter.`],
    ['02','Produk paling diminati',`${products[0][0]} menjadi produk dengan ${number.format(products[0][1])} unit terjual pada periode ini.`],
    ['03','Metode dominan',`${payments[0][0]} menyumbang ${percent(payments[0][1],totalRevenue).toFixed(1)}% dari total pendapatan.`]
  ];
  el.innerHTML=insights.map(([icon,title,text])=>`<div class="insight"><div class="insight-icon">${icon}</div><div><strong>${title}</strong><p>${text}</p></div></div>`).join('');
}

function renderTable(items) {
  const tbody=document.getElementById('transactionTable');
  const rows=[...items].sort((a,b)=>b.tanggal.localeCompare(a.tanggal)).slice(0,12);
  document.getElementById('tableCount').textContent=`${number.format(rows.length)} dari ${number.format(items.length)} baris`;
  tbody.innerHTML=rows.length?rows.map(d=>`<tr><td>${formatDate(d.tanggal)}</td><td>${d.cabang}</td><td>${d.produk}</td><td>${d.kategori}</td><td>${number.format(d.jumlah)}</td><td>${rupiah.format(d.harga)}</td><td>${d.pembayaran}</td><td><strong>${rupiah.format(revenue(d))}</strong></td></tr>`).join(''):'<tr><td colspan="8" class="table-empty">Tidak ada transaksi pada filter ini.</td></tr>';
}

loadData();
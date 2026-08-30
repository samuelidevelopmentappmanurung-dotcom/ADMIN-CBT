// ==========================================
// KONEKSI API GOOGLE APPS SCRIPT
// ==========================================
const API_URL = "https://script.google.com/macros/s/AKfycbxel_D3KeuEqCEq-CM6jSuIJCYnA54N8bE3Fu5cOJ88ynIwQea86q3rA80E58rtMP9Q/exec"; // <-- WAJIB GANTI DENGAN URL WEB APP BARU

let isLoginMode = true; 
let currentUser = null; 
let draftSoalList = []; 

// ------------------------------------------
// FUNGSI UTAMA KOMUNIKASI SERVER
// ------------------------------------------
function escapeHTML(str) { 
  return str ? String(str).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' })[m]) : ''; 
}

async function apiCall(action, payloadData = {}) { 
  // Peringatan jika URL belum disetel
  if(!API_URL || API_URL === "URL_API_ANDA_DI_SINI") { 
    Swal.fire('Error API', 'URL Google Apps Script belum dimasukkan di script.js!', 'error'); 
    return { success: false, message: "URL API Kosong." }; 
  } 

  try { 
    // Menggunakan URLSearchParams untuk membypass batasan CORS dari browser lokal
    const params = new URLSearchParams();
    params.append("data", JSON.stringify({ action: action, ...payloadData }));

    const response = await fetch(API_URL, { 
      method: 'POST', 
      headers: { "Content-Type": "application/x-www-form-urlencoded" }, 
      body: params 
    }); 
    
    const textRes = await response.text();
    
    // Deteksi jika respon adalah HTML halaman Google (Artinya hak akses salah)
    if (textRes.trim().startsWith("<") || textRes.includes("/*")) {
      console.error("Respon Server Ditolak (Bukan JSON):", textRes);
      return { success: false, message: "Akses ditolak Google. Pastikan status Deploy adalah 'Anyone/Siapa Saja'." };
    }
    
    return JSON.parse(textRes); // Mengembalikan { success, message, data }
  } catch (error) { 
    console.error("Error Koneksi:", error);
    return { success: false, message: "Koneksi terputus. Pastikan laptop terhubung internet." }; 
  } 
}

// ------------------------------------------
// INISIALISASI HALAMAN (SAAT DIBUKA)
// ------------------------------------------
document.addEventListener("DOMContentLoaded", () => {
    // Cek Session
    if (localStorage.getItem('cbt_user')) { 
        currentUser = JSON.parse(localStorage.getItem('cbt_user')); 
        draftSoalList = JSON.parse(localStorage.getItem('cbt_draft_soal')) || []; 
        showApp(); 
    }

    // Logic Navigasi Menu
    const navItems = document.querySelectorAll('.nav-item');
    const sections = document.querySelectorAll('.view-section');
    const sidebar = document.getElementById('sidebar');

    navItems.forEach(item => {
        item.addEventListener('click', () => {
            navItems.forEach(nav => nav.classList.remove('active'));
            sections.forEach(sec => sec.classList.remove('active', 'hidden'));
            sections.forEach(sec => sec.style.display = 'none'); 

            item.classList.add('active');
            const targetId = item.getAttribute('data-target');
            document.getElementById(targetId).style.display = 'block';
            document.getElementById(targetId).classList.add('active');

            if(targetId === 'kelola-soal-view') loadSoalView();
            if(targetId === 'data-murid-view') loadDataMuridView();
            if(targetId === 'rekap-nilai-view') loadRekapView();
            
            if(window.innerWidth < 992) sidebar.classList.remove('show');
        });
    });

    // Toggle Sidebar Mobile
    document.getElementById('btn-toggle-sidebar').addEventListener('click', () => sidebar.classList.add('show'));
    document.getElementById('btn-close-sidebar').addEventListener('click', () => sidebar.classList.remove('show'));

    // Tombol Cepat (Go To)
    document.querySelectorAll('.btn-goto').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const target = e.currentTarget.getAttribute('data-target');
            document.querySelector(`.nav-item[data-target="${target}"]`).click();
        });
    });
});

function showView(targetId) {
    document.querySelector(`.nav-item[data-target="${targetId}"]`).click();
}

// ------------------------------------------
// SISTEM LOGIN & DAFTAR
// ------------------------------------------
document.getElementById('auth-switch-link').addEventListener('click', (e) => {
    e.preventDefault();
    isLoginMode = !isLoginMode; 
    document.getElementById('nama-container').classList.toggle('hidden', isLoginMode); 
    document.getElementById('nama').required = !isLoginMode; 
    document.getElementById('auth-title').innerText = isLoginMode ? "Log In Guru" : "Daftar Akun"; 
    document.getElementById('btn-auth').innerText = isLoginMode ? "Masuk Dashboard" : "Daftar Sekarang"; 
});

document.getElementById('form-auth').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('btn-auth'); 
    btn.disabled = true; btn.innerText = 'Loading...'; 
    
    // Kirim data ke Code.gs
    const res = await apiCall(isLoginMode ? 'LOGIN' : 'REGISTER', { 
      username: document.getElementById('username').value, 
      password: document.getElementById('password').value, 
      nama: document.getElementById('nama').value 
    }); 
    
    if (res && res.success) { 
      if (isLoginMode) { 
        currentUser = res.data; 
        localStorage.setItem('cbt_user', JSON.stringify(currentUser)); 
        showApp(); 
      } else { 
        Swal.fire('Berhasil', res.message, 'success'); 
        document.getElementById('auth-switch-link').click(); // Pindah ke mode login
        e.target.reset(); 
      } 
    } else {
      Swal.fire('Gagal', res.message, 'error'); 
    }
    btn.disabled = false; btn.innerText = isLoginMode ? "Masuk Dashboard" : "Daftar Sekarang"; 
});

function showApp() { 
    document.getElementById('auth-section').classList.add('hidden'); 
    document.getElementById('app-section').classList.remove('hidden'); 
    document.getElementById('welcome-name').innerText = escapeHTML(currentUser.nama); 
    document.getElementById('user-display').innerText = escapeHTML(currentUser.nama); 
    showView('dashboard-view'); 
    loadDashboardStats(); 
}

document.getElementById('btn-logout').addEventListener('click', () => {
    localStorage.removeItem('cbt_user'); 
    location.reload(); 
});

// ------------------------------------------
// MENU 1: DASHBOARD
// ------------------------------------------
async function loadDashboardStats() { 
    document.getElementById('dashboard-stats').innerHTML = '<div class="text-center py-4 w-100"><span class="spinner-border text-primary"></span> Memuat Ujian...</div>'; 
    const res = await apiCall('GET_PENGATURAN', {}); 
    if(res && res.success && res.data && res.data.length > 0) { 
      document.getElementById('dashboard-stats').innerHTML = res.data.map(u => `
        <div class="col-md-6 col-lg-4 mb-4">
          <div class="card border p-4 h-100 shadow-sm" style="border-radius: 8px;">
            <h5 class="text-dark fw-bold mb-3">${escapeHTML(u.mata_pelajaran)} <span class="badge bg-secondary ms-2" style="font-size: 0.7rem;">${escapeHTML(u.kelas)}</span></h5>
            <div class="text-muted mb-4" style="font-size: 0.9rem;">
              <p class="mb-1">ID: <b>${escapeHTML(u.id_ujian)}</b> | SMT: <b>${escapeHTML(u.semester)}</b></p>
              <p class="mb-0">Jadwal: ${escapeHTML(u.tanggal)} | ${escapeHTML(u.waktu)} WIB</p>
            </div>
            <div class="d-flex mt-auto">
              <button class="btn btn-outline-primary fw-bold w-100" style="border-color: #cbd5e1; color: #475569;" onclick="salinUjian('${escapeHTML(u.id_ujian)}')"><i class="fas fa-copy"></i> Copy</button>
              <button class="btn btn-outline-danger fw-bold ms-2" onclick="hapusUjianAdmin('${escapeHTML(u.id_ujian)}')"><i class="fas fa-trash"></i></button>
            </div>
          </div>
        </div>`).join(''); 
    } else { 
      document.getElementById('dashboard-stats').innerHTML = '<div class="alert alert-light border w-100">Belum ada pengaturan ujian yang dibuat.</div>'; 
    } 
}

// ------------------------------------------
// MENU 2: BUAT & KELOLA UJIAN
// ------------------------------------------
document.getElementById('form-buat-ujian').addEventListener('submit', async (e) => {
    e.preventDefault(); 
    const btn = document.getElementById('btn-submit-ujian'); 
    btn.disabled = true; btn.innerHTML = 'Menyimpan...'; 
    
    const dataObj = { 
      id_ujian: document.getElementById('uj-id').value, mata_pelajaran: document.getElementById('uj-mapel').value, 
      jurusan: document.getElementById('uj-jurusan').value, tingkat_kelas: document.getElementById('uj-kelas').value, 
      semester: document.getElementById('uj-semester').value, durasi: document.getElementById('uj-durasi').value, 
      kkm: document.getElementById('uj-kkm').value, tanggal: document.getElementById('uj-tanggal').value, 
      waktu: document.getElementById('uj-waktu').value, token_massal: document.getElementById('uj-token-massal').value, 
      token_spesial: document.getElementById('uj-token-spesial').value 
    }; 
    
    const res = await apiCall('SIMPAN_UJIAN', { data: dataObj }); 
    if(res && res.success) { Swal.fire('Sukses', res.message, 'success'); e.target.reset(); loadDashboardStats(); } 
    else { Swal.fire('Gagal', res.message || "Error saat menyimpan", 'error'); } 
    btn.disabled = false; btn.innerHTML = '<i class="fas fa-save"></i> Simpan Pengaturan'; 
});

async function hapusUjianAdmin(id) { 
    const { isConfirmed } = await Swal.fire({ title: 'Hapus Ujian?', text: "Semua data akan dihapus permanen!", icon: 'warning', showCancelButton: true, confirmButtonColor: '#dc3545' }); 
    if(isConfirmed) { 
      Swal.fire({ title: 'Menghapus...', allowOutsideClick: false, didOpen:()=>Swal.showLoading()}); 
      const res = await apiCall('HAPUS_UJIAN', { id_ujian: id }); 
      if(res && res.success) { 
        Swal.fire('Terhapus', res.message, 'success'); 
        draftSoalList = draftSoalList.filter(s => s.id_ujian !== id); 
        localStorage.setItem('cbt_draft_soal', JSON.stringify(draftSoalList)); 
        loadDashboardStats(); 
      } else { Swal.fire('Gagal', res.message || "Gagal dihapus", 'error'); } 
    } 
}

async function salinUjian(oldId) { 
    const { isConfirmed, value: formValues } = await Swal.fire({ 
      title: 'Copy Ujian / Remedial', 
      html: `<input id="swal-new-id" class="swal2-input w-75" placeholder="ID Baru (Cth: REM-${escapeHTML(oldId)})"><select id="swal-semester" class="swal2-select w-75 mt-3"><option value="GANJIL">GANJIL</option><option value="GENAP">GENAP</option></select><input id="swal-date" type="date" class="swal2-input w-75 mt-3"><input id="swal-time" type="time" class="swal2-input w-75 mt-3"><input id="swal-token-m" class="swal2-input w-75 mt-3" placeholder="Token Massal"><input id="swal-token-s" class="swal2-input w-75 mt-3" placeholder="Token Spesial">`, 
      showCancelButton: true, confirmButtonText: 'Copy Data', 
      preConfirm: () => { return { new_id: document.getElementById('swal-new-id').value, semester: document.getElementById('swal-semester').value, tanggal: document.getElementById('swal-date').value, waktu: document.getElementById('swal-time').value, token_massal: document.getElementById('swal-token-m').value, token_spesial: document.getElementById('swal-token-s').value } } 
    }); 
    
    if (isConfirmed && formValues.new_id) { 
      Swal.fire({ title: 'Memproses...', allowOutsideClick: false, didOpen: () => Swal.showLoading() }); 
      const res = await apiCall('COPY_UJIAN', { data: { old_id: oldId, ...formValues } }); 
      if (res && res.success) { 
        const soalRes = await apiCall('GET_SOAL_ADMIN', { id_ujian: oldId }); 
        if(soalRes && soalRes.success && soalRes.data) { 
          soalRes.data.forEach(s => { 
            let soalBaru = { ...s, id_ujian: formValues.new_id }; 
            const idx = draftSoalList.findIndex(ds => ds.id_ujian === formValues.new_id && ds.nomor_soal == s.nomor_soal); 
            if (idx !== -1) draftSoalList[idx] = soalBaru; else draftSoalList.push(soalBaru); 
          }); 
          localStorage.setItem('cbt_draft_soal', JSON.stringify(draftSoalList)); 
        } 
        Swal.fire('Berhasil!', 'Soal berhasil disalin.', 'success').then(() => { showView('kelola-soal-view'); setTimeout(() => { document.getElementById('soal-id-ujian').value = formValues.new_id; ubahPilihanUjian(); }, 500); }); 
      } else { Swal.fire('Gagal', res.message || "Gagal menyalin ujian", 'error'); } 
    } 
}

// ------------------------------------------
// MENU 3: DATA MURID
// ------------------------------------------
async function loadDataMuridView() { 
    const tbody = document.getElementById('table-murid-body'); 
    tbody.innerHTML = '<tr><td colspan="5" class="text-center py-4"><span class="spinner-border spinner-border-sm text-primary"></span> Memuat...</td></tr>'; 
    const res = await apiCall('GET_MURID', {}); 
    if(res && res.success && res.data && res.data.length > 0) { 
      tbody.innerHTML = res.data.map(m => `<tr><td class="fw-bold">${escapeHTML(m.no_ujian)}</td><td>${escapeHTML(m.nama_murid)}</td><td>${escapeHTML(m.jurusan)}</td><td>${escapeHTML(m.tingkat_kelas)}</td><td><button class="btn btn-sm btn-outline-danger" onclick="hapusMurid('${escapeHTML(m.no_ujian)}')"><i class="fas fa-trash"></i></button></td></tr>`).join(''); 
    } else { 
      tbody.innerHTML = '<tr><td colspan="5" class="text-center text-muted py-4">Belum ada data murid terdaftar.</td></tr>'; 
    } 
}

document.getElementById('form-murid').addEventListener('submit', async (e) => {
    e.preventDefault(); const btn = document.getElementById('btn-simpan-murid'); btn.disabled = true; 
    const res = await apiCall('SIMPAN_MURID', { data: { no_ujian: document.getElementById('murid-no').value, nama_murid: document.getElementById('murid-nama').value, jurusan: document.getElementById('murid-jurusan').value, tingkat_kelas: document.getElementById('murid-kelas').value } }); 
    if(res && res.success) { Swal.fire('Sukses', res.message, 'success'); e.target.reset(); loadDataMuridView(); } 
    else { Swal.fire('Gagal', res.message || "Gagal menambah siswa", 'error'); }
    btn.disabled = false; 
});

async function hapusMurid(no) { 
    Swal.fire({ title: 'Hapus Murid?', icon: 'warning', showCancelButton: true }).then(async (result) => { 
      if(result.isConfirmed) { 
          const res = await apiCall('HAPUS_MURID', { no_ujian: no }); 
          if(res.success) loadDataMuridView(); 
      } 
    }); 
}

// ------------------------------------------
// MENU 4: KELOLA SOAL & IMPORT WORD
// ------------------------------------------
document.getElementById('soal-id-ujian').addEventListener('change', ubahPilihanUjian);
document.getElementById('btn-batal-edit').addEventListener('click', batalEdit);
document.getElementById('chk-all').addEventListener('change', toggleCheckAll);
document.getElementById('btn-tarik-soal').addEventListener('click', tarikSoalServer);
document.getElementById('btn-export-word').addEventListener('click', exportKeWord);
document.getElementById('btn-kosongkan-draft').addEventListener('click', hapusSemuaDraftIdIni);
document.getElementById('btn-upload-soal').addEventListener('click', uploadSoalTerpilih);
document.getElementById('btn-proses-import').addEventListener('click', prosesImportWord);

async function loadSoalView() { 
    const select = document.getElementById('soal-id-ujian'); 
    select.innerHTML = '<option value="">-- Pilih ID Ujian --</option>';
    const res = await apiCall('GET_PENGATURAN', {}); 
    if(res && res.success && res.data) {
      res.data.forEach(u => select.innerHTML += `<option value="${escapeHTML(u.id_ujian)}">${escapeHTML(u.id_ujian)}</option>`); 
    }
    ubahPilihanUjian(); 
}

function ubahPilihanUjian() { batalEdit(); renderDraftTable(); setNomorSoalSelanjutnya(); }

function setNomorSoalSelanjutnya() { 
    const id = document.getElementById('soal-id-ujian').value; 
    const draftAktif = draftSoalList.filter(s => s.id_ujian === id); 
    document.getElementById('soal-nomor').value = draftAktif.length > 0 ? Math.max(...draftAktif.map(s => parseInt(s.nomor_soal))) + 1 : 1; 
}

function kompresGambar(file) { 
    return new Promise((resolve, reject) => { 
      if (!file.type.startsWith('image/')) return reject("Harus berupa gambar!"); 
      const reader = new FileReader(); reader.readAsDataURL(file); 
      reader.onload = (event) => { 
        const img = new Image(); 
        img.onload = () => { 
          const canvas = document.createElement('canvas'); const max_w = 600; let w = img.width, h = img.height; 
          if (w > max_w) { h = Math.round((h * max_w) / w); w = max_w; } 
          canvas.width = w; canvas.height = h; canvas.getContext('2d').drawImage(img, 0, 0, w, h); 
          resolve(canvas.toDataURL(file.type, 0.7)); 
        }; img.src = event.target.result; 
      }; 
    }); 
}

document.getElementById('form-soal').addEventListener('submit', async (e) => {
    e.preventDefault(); 
    const id = document.getElementById('soal-id-ujian').value; 
    const num = document.getElementById('soal-nomor').value; 
    if(!id) return Swal.fire('Oops', 'Pilih Target ID Ujian!', 'warning'); 
    
    const file = document.getElementById('soal-gambar').files[0]; 
    let b64 = ""; let fn = ""; 
    const idx = draftSoalList.findIndex(s => s.id_ujian === id && s.nomor_soal == num); 
    if (idx !== -1) { b64 = draftSoalList[idx].gambar_base64 || ""; fn = draftSoalList[idx].gambar_nama || ""; } 
    if (file) { 
      try { fn = escapeHTML(file.name); b64 = await kompresGambar(file); } 
      catch(err){ return Swal.fire('Error', err, 'error'); } 
    } 
    
    const soal = { 
      id_ujian: id, nomor_soal: num, pertanyaan: document.getElementById('soal-pertanyaan').value, 
      gambar_base64: b64, gambar_nama: fn, opsi_a: document.getElementById('opsi-a').value, 
      opsi_b: document.getElementById('opsi-b').value, opsi_c: document.getElementById('opsi-c').value, 
      opsi_d: document.getElementById('opsi-d').value, opsi_e: document.getElementById('opsi-e').value, 
      jawaban_benar: document.getElementById('jawaban-benar').value 
    }; 
    
    if(idx !== -1) draftSoalList[idx] = soal; else draftSoalList.push(soal); 
    localStorage.setItem('cbt_draft_soal', JSON.stringify(draftSoalList)); 
    batalEdit(); document.getElementById('soal-id-ujian').value = id; renderDraftTable(); setNomorSoalSelanjutnya(); 
});

function editDraft(id_ujian, nomor_soal) { 
    const idx = draftSoalList.findIndex(s => s.id_ujian === id_ujian && s.nomor_soal == nomor_soal); 
    if (idx === -1) return; 
    const s = draftSoalList[idx]; 
    
    document.getElementById('soal-id-ujian').value = s.id_ujian; 
    document.getElementById('soal-nomor').value = s.nomor_soal; 
    document.getElementById('soal-pertanyaan').value = s.pertanyaan; 
    document.getElementById('opsi-a').value = s.opsi_a; 
    document.getElementById('opsi-b').value = s.opsi_b; 
    document.getElementById('opsi-c').value = s.opsi_c; 
    document.getElementById('opsi-d').value = s.opsi_d; 
    document.getElementById('opsi-e').value = s.opsi_e; 
    document.getElementById('jawaban-benar').value = s.jawaban_benar; 
    document.getElementById('soal-gambar').value = ""; 
    
    const pC = document.getElementById('preview-gambar-lama'); 
    const imgP = document.getElementById('img-preview'); 
    if (s.gambar_base64) { pC.classList.remove('hidden'); imgP.src = s.gambar_base64; } 
    else { pC.classList.add('hidden'); imgP.src = ""; } 
    
    document.getElementById('btn-submit-soal').innerHTML = '<i class="fas fa-sync"></i> Update Draft'; 
    document.getElementById('btn-batal-edit').classList.remove('hidden'); 
}

function batalEdit() { 
    const id = document.getElementById('soal-id-ujian').value; 
    document.getElementById('form-soal').reset(); 
    document.getElementById('btn-submit-soal').innerHTML = '<i class="fas fa-plus"></i> Tambah ke Draft'; 
    document.getElementById('btn-batal-edit').classList.add('hidden'); 
    document.getElementById('preview-gambar-lama').classList.add('hidden'); 
    document.getElementById('soal-id-ujian').value = id; 
    setNomorSoalSelanjutnya(); 
}

function toggleCheckAll() { 
    const chk = document.getElementById('chk-all').checked; 
    document.querySelectorAll('.chk-soal').forEach(c => c.checked = chk); 
}

function renderDraftTable() { 
    const tbody = document.getElementById('table-draft-body'); 
    const id = document.getElementById('soal-id-ujian').value; 
    const draftAktif = draftSoalList.filter(s => s.id_ujian === id).sort((a, b) => a.nomor_soal - b.nomor_soal); 
    document.getElementById('draft-count').innerText = draftAktif.length; 
    document.getElementById('chk-all').checked = false; 
    
    if (draftAktif.length === 0) { 
      tbody.innerHTML = `<tr><td colspan="11" class="text-center text-muted py-5">Belum ada draft soal.</td></tr>`; return; 
    } 
    
    let html = ''; 
    draftAktif.forEach((s) => { 
      let shortQ = s.pertanyaan.length > 25 ? s.pertanyaan.substring(0, 25) + '...' : s.pertanyaan; 
      let imgBadge = s.gambar_base64 ? `<img src="${s.gambar_base64}" style="height:30px; border-radius:4px;">` : '-'; 
      html += `<tr>
        <td class="text-center"><input type="checkbox" class="form-check-input chk-soal" value="${s.nomor_soal}"></td>
        <td class="fw-bold text-center">${s.nomor_soal}</td>
        <td title="${escapeHTML(s.pertanyaan)}">${escapeHTML(shortQ)}</td>
        <td class="text-center">${imgBadge}</td>
        <td class="small text-truncate" style="max-width:60px;" title="${escapeHTML(s.opsi_a)}">${escapeHTML(s.opsi_a)}</td>
        <td class="small text-truncate" style="max-width:60px;">${escapeHTML(s.opsi_b)}</td>
        <td class="small text-truncate" style="max-width:60px;">${escapeHTML(s.opsi_c)}</td>
        <td class="small text-truncate" style="max-width:60px;">${escapeHTML(s.opsi_d)}</td>
        <td class="small text-truncate" style="max-width:60px;">${escapeHTML(s.opsi_e)}</td>
        <td class="fw-bold text-success text-center">${s.jawaban_benar}</td>
        <td>
          <button class="btn btn-sm btn-outline-primary py-1 me-1 mb-1" onclick="editDraft('${s.id_ujian}', ${s.nomor_soal})"><i class="fas fa-edit"></i></button>
          <button class="btn btn-sm btn-outline-danger py-1" onclick="hapusDraft('${s.id_ujian}', ${s.nomor_soal})"><i class="fas fa-trash"></i></button>
        </td>
      </tr>`; 
    }); 
    tbody.innerHTML = html; 
}

function hapusDraft(id, no) { draftSoalList = draftSoalList.filter(s => !(s.id_ujian === id && s.nomor_soal == no)); localStorage.setItem('cbt_draft_soal', JSON.stringify(draftSoalList)); renderDraftTable(); batalEdit(); }

function hapusSemuaDraftIdIni() { 
    const id = document.getElementById('soal-id-ujian').value; if (!id) return; 
    Swal.fire({ title: 'Kosongkan?', icon: 'warning', showCancelButton: true, confirmButtonColor:'#dc3545' }).then((r) => { 
      if (r.isConfirmed) { draftSoalList = draftSoalList.filter(s => s.id_ujian !== id); localStorage.setItem('cbt_draft_soal', JSON.stringify(draftSoalList)); renderDraftTable(); batalEdit(); } 
    }); 
}

async function tarikSoalServer() { 
    const id = document.getElementById('soal-id-ujian').value; 
    if (!id) return Swal.fire('Info', 'Pilih Target ID Ujian terlebih dahulu.', 'warning'); 
    const btn = document.getElementById('btn-tarik-soal'); btn.disabled = true; 
    
    const res = await apiCall('GET_SOAL_ADMIN', { id_ujian: id }); 
    if(res && res.success && res.data) { 
      res.data.forEach(s => { 
        const idx = draftSoalList.findIndex(ds => ds.id_ujian === id && ds.nomor_soal == s.nomor_soal); 
        if (idx !== -1) draftSoalList[idx] = s; else draftSoalList.push(s); 
      }); 
      localStorage.setItem('cbt_draft_soal', JSON.stringify(draftSoalList)); 
      renderDraftTable(); setNomorSoalSelanjutnya(); 
      Swal.fire('Berhasil', `${res.data.length} soal ditarik ke dalam draf.`, 'success'); 
    } else { 
      Swal.fire('Kosong', res.message || 'Tidak ada soal di server untuk ID ini.', 'info'); 
    } 
    btn.disabled = false; 
}

async function uploadSoalTerpilih() { 
    const id = document.getElementById('soal-id-ujian').value; if (!id) return; 
    const sel = Array.from(document.querySelectorAll('.chk-soal:checked')).map(c => c.value); 
    if (sel.length === 0) return Swal.fire('Info', 'Ceklis minimal 1 soal yg ingin di-upload!', 'warning'); 
    
    const data = draftSoalList.filter(s => s.id_ujian === id && sel.includes(s.nomor_soal.toString())); 
    const btn = document.getElementById('btn-upload-soal'); btn.disabled = true; 
    
    const res = await apiCall('SIMPAN_BATCH_SOAL', { id_ujian: id, soal_array: data }); 
    if(res && res.success){ 
      Swal.fire('Sukses', `Berhasil sinkron ${data.length} soal.`, 'success'); 
      document.getElementById('chk-all').checked = false; toggleCheckAll(); 
    } else { 
      Swal.fire('Gagal', res.message || "Gagal upload soal", 'error'); 
    } 
    btn.disabled = false; 
}

function prosesImportWord() {
    const id = document.getElementById('soal-id-ujian').value;
    const file = document.getElementById('fileWordImport').files[0];
    if (!id) return Swal.fire('Info', 'Pilih Target ID Ujian terlebih dahulu.', 'warning');
    if (!file) return Swal.fire('Info', 'Pilih file .docx yang ingin di-import.', 'warning');

    Swal.fire({ title: 'Memproses...', text: 'Membaca file Word...', allowOutsideClick: false, didOpen: () => { Swal.showLoading(); }});

    const reader = new FileReader();
    reader.onload = function(e) {
      mammoth.convertToHtml({ arrayBuffer: e.target.result }, {
        convertImage: mammoth.images.imgElement(function(img) {
          return img.read("base64").then(b => ({ src: "data:" + img.contentType + ";base64," + b }));
        })
      }).then(function(res) {
        parsingHtmlKeSoal(res.value, id);
      }).catch(function(err) {
        Swal.fire('Error Ekstrak', 'Format dokumen rusak/tidak valid.', 'error');
      });
    };
    reader.readAsArrayBuffer(file);
}

function parsingHtmlKeSoal(htmlStr, id) {
    try {
        const temp = document.createElement('div');
        temp.innerHTML = htmlStr;
        let curr = null;
        let count = 0;
        const els = temp.children;

        for (let i = 0; i < els.length; i++) {
          let text = (els[i].innerText || els[i].textContent || "").trim();
          let img = els[i].tagName.toLowerCase() === 'img' ? els[i] : els[i].querySelector('img');

          if (!text && img && curr && !curr.gambar_base64) { curr.gambar_base64 = img.src; continue; }
          if (!text && !img) continue;

          const mS = text.match(/^(\d+)[\.\)]\s*(.+)/);
          const mO = text.match(/^([A-E])[\.\)]\s*(.+)/i);
          const mK = text.match(/^Kunci[\s:]+([A-E])/i);

          if (mS) {
            if (curr) { 
                const x = draftSoalList.findIndex(s => s.id_ujian === id && s.nomor_soal == curr.nomor_soal);
                if (x !== -1) draftSoalList[x] = curr; else draftSoalList.push({...curr, id_ujian: id}); count++; 
            }
            curr = { nomor_soal: mS[1], pertanyaan: mS[2], opsi_a: '', opsi_b: '', opsi_c: '', opsi_d: '', opsi_e: '', jawaban_benar: 'A', gambar_base64: img ? img.src : '' };
          }
          else if (mO && curr) { curr['opsi_' + mO[1].toLowerCase()] = mO[2]; }
          else if (mK && curr) { curr.jawaban_benar = mK[1].toUpperCase(); }
          else if (curr) {
            if (text && !curr.opsi_a) { curr.pertanyaan += "\n" + text; }
            if (img && !curr.gambar_base64) { curr.gambar_base64 = img.src; }
          }
        }

        if (curr) { 
            const x = draftSoalList.findIndex(s => s.id_ujian === id && s.nomor_soal == curr.nomor_soal);
            if (x !== -1) draftSoalList[x] = curr; else draftSoalList.push({...curr, id_ujian: id}); count++; 
        }
        
        localStorage.setItem('cbt_draft_soal', JSON.stringify(draftSoalList));
        renderDraftTable(); setNomorSoalSelanjutnya();

        const modalEl = document.getElementById('modalImportWord');
        bootstrap.Modal.getInstance(modalEl).hide();
        document.getElementById('fileWordImport').value = "";
        Swal.fire('Sukses', `${count} soal berhasil di-import.`, 'success');

    } catch(e) { Swal.fire('Error Parsing', 'Terjadi kesalahan saat memproses.', 'error'); }
}

function exportKeWord() { 
    const id = document.getElementById('soal-id-ujian').value; 
    if (!id) return Swal.fire('Info', 'Pilih ID Ujian dulu.', 'warning');
    const d = draftSoalList.filter(s => s.id_ujian === id).sort((a,b)=>a.nomor_soal-b.nomor_soal); 
    if(d.length === 0) return Swal.fire('Kosong', 'Tidak ada soal untuk diexport.', 'info');
    
    let html = `<html xmlns:w="urn:schemas-microsoft-com:office:word"><body>`; 
    d.forEach(s => { 
      html += `<p><b>${s.nomor_soal}. ${escapeHTML(s.pertanyaan).replace(/\n/g, '<br>')}</b></p>${s.gambar_base64?`<img src="${s.gambar_base64}">`:''}<p>A. ${s.opsi_a}</p><p>B. ${s.opsi_b}</p><p>C. ${s.opsi_c}</p><p>D. ${s.opsi_d}</p><p>E. ${s.opsi_e}</p><p>Kunci: ${s.jawaban_benar}</p><br>`; 
    }); html += `</body></html>`; 
    
    const blob = new Blob(['\ufeff', html], { type: 'application/msword' }); 
    const link = document.createElement('a'); 
    link.href = URL.createObjectURL(blob); link.download = `Soal_${id}.doc`; link.click(); 
}

// ------------------------------------------
// MENU 5: REKAP NILAI & PENCARIAN
// ------------------------------------------
document.getElementById('search-murid').addEventListener('keyup', function() { searchTable('search-murid', 'table-murid-body'); });
document.getElementById('search-rekap').addEventListener('keyup', function() { searchTable('search-rekap', 'table-rekap-body'); });

function searchTable(inputId, tableBodyId) { 
    const filter = document.getElementById(inputId).value.toLowerCase(); 
    const trs = document.getElementById(tableBodyId).getElementsByTagName('tr'); 
    for (let i = 0; i < trs.length; i++) { 
      if (trs[i].children.length === 1) continue; 
      trs[i].style.display = (trs[i].textContent || trs[i].innerText).toLowerCase().indexOf(filter) > -1 ? "" : "none"; 
    } 
}

async function loadRekapView() { 
    const tbody = document.getElementById('table-rekap-body'); 
    tbody.innerHTML = '<tr><td colspan="6" class="text-center py-4"><span class="spinner-border spinner-border-sm text-primary"></span> Memuat data...</td></tr>'; 
    const res = await apiCall('GET_REKAP', {}); 
    if(res && res.success && res.data && res.data.length > 0) { 
      tbody.innerHTML = res.data.map(r => {
        const isLulus = parseFloat(r.skor) >= parseFloat(r.kkm);
        const badgeClass = isLulus ? 'bg-success' : 'bg-danger';
        const statusTeks = r.status_lulus || (isLulus ? 'LULUS' : 'REMEDIAL');
        return `<tr>
          <td class="small text-muted">${escapeHTML(r.waktu.toString())}</td>
          <td class="fw-bold" style="color: #475569;">${escapeHTML(r.id_ujian)}</td>
          <td>${escapeHTML(r.no_ujian)}</td>
          <td>${escapeHTML(r.nama_murid)}</td>
          <td class="fw-bold text-center">${escapeHTML(r.skor.toString())}</td>
          <td><span class="badge ${badgeClass}">${escapeHTML(statusTeks)}</span></td>
        </tr>`
      }).join(''); 
    } else { tbody.innerHTML = '<tr><td colspan="6" class="text-center text-muted py-5">Belum ada rekap nilai ujian.</td></tr>'; } 
}
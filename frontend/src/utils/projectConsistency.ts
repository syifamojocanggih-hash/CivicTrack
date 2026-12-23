import type { ProyekItem, LinimasaTahap, ProyekStatus } from '../types';

export interface ProjectMilestone {
  title: string;
  date: string;
  status: 'completed' | 'current' | 'upcoming';
  note: string;
}

/**
 * Menghasilkan tahapan milestone pelaksanaan (3 milestone strategis)
 * yang 100% konsisten dengan progres fisik dan status proyek.
 *
 * Menjamin:
 * 1. Jika proyek SELESAI (100%): Seluruh tahapan berstatus 'completed' (centang hijau),
 *    tidak ada yang berstatus 'current' atau kembali ke tahap sebelumnya.
 * 2. Jika proyek berjalan: status mencerminkan persentase real time secara kronologis.
 */
export function generateProjectMilestones(p: ProyekItem): ProjectMilestone[] {
  const isDone = p.progres_persen >= 100 || p.status === 'selesai';
  const pct = p.progres_persen ?? 0;

  if (isDone) {
    return [
      {
        title: 'Persiapan Lahan & Perizinan Amdal',
        date: p.tanggal_mulai ? `Mulai ${p.tanggal_mulai}` : 'Tahap Awal',
        status: 'completed',
        note: 'Pembersihan area, perataan tanah, dan instalasi utilitas dasar selesai 100%.',
      },
      {
        title: 'Tahap 2: Konstruksi Fisik & Struktur Utama',
        date: 'Selesai 100%',
        status: 'completed',
        note: 'Pengerjaan struktur fisik, perkerasan dan spesifikasi teknis selesai 100%.',
      },
      {
        title: 'Finishing & Serah Terima Hasil (PHO / FHO)',
        date: p.estimasi_selesai || 'Tuntas & Beroperasi',
        status: 'completed',
        note: 'Uji fungsi kelayakan tuntas, serah terima FHO selesai, dan infrastruktur beroperasi penuh.',
      },
    ];
  }

  if (pct >= 85) {
    return [
      {
        title: 'Persiapan Lahan & Perizinan Amdal',
        date: p.tanggal_mulai || 'Selesai',
        status: 'completed',
        note: 'Perizinan dan pembersihan lahan telah tuntas 100%.',
      },
      {
        title: 'Tahap 2: Konstruksi Fisik & Struktur Utama',
        date: 'Selesai 100%',
        status: 'completed',
        note: 'Konstruksi fisik inti telah rampung dikerjakan dan diverifikasi.',
      },
      {
        title: 'Finishing & Serah Terima Hasil (PHO / FHO)',
        date: 'Aktif (Saat Ini)',
        status: 'current',
        note: p.tahap_terkini || 'Tahap akhir finishing, uji fungsi keselamatan jalan & persiapan serah terima.',
      },
    ];
  }

  if (pct >= 25) {
    return [
      {
        title: 'Persiapan Lahan & Perizinan Amdal',
        date: p.tanggal_mulai || 'Selesai',
        status: 'completed',
        note: 'Pembongkaran, perataan tanah dan relokasi utilitas selesai 100%.',
      },
      {
        title: 'Tahap 2: Konstruksi Fisik & Struktur Utama',
        date: 'Aktif (Saat Ini)',
        status: 'current',
        note: p.tahap_terkini || 'Pengecoran aspal/beton, penguatan pondasi & pengerjaan struktur fisik.',
      },
      {
        title: 'Finishing & Serah Terima Hasil (PHO / FHO)',
        date: p.estimasi_selesai || 'Target Akhir',
        status: 'upcoming',
        note: 'Uji kelayakan keselamatan, marka jalan & peresmian akses publik.',
      },
    ];
  }

  if (pct > 0) {
    return [
      {
        title: 'Persiapan Lahan & Perizinan Amdal',
        date: 'Aktif (Saat Ini)',
        status: 'current',
        note: p.tahap_terkini || 'Pengukuran topografi, perataan tanah dan persiapan izin teknis.',
      },
      {
        title: 'Tahap 2: Konstruksi Fisik & Struktur Utama',
        date: 'Akan Datang',
        status: 'upcoming',
        note: 'Pelaksanaan konstruksi struktur fisik utama di lapangan.',
      },
      {
        title: 'Finishing & Serah Terima Hasil (PHO / FHO)',
        date: p.estimasi_selesai || 'Target Akhir',
        status: 'upcoming',
        note: 'Penyelesaian akhir, uji kelaikan fungsi dan serah terima pekerjaan.',
      },
    ];
  }

  // pct === 0
  return [
    {
      title: 'Persiapan Lahan & Perizinan Amdal',
      date: p.tanggal_mulai || 'Jadwal Mulai',
      status: 'upcoming',
      note: 'Tahap persiapan awal pengerjaan proyek.',
    },
    {
      title: 'Tahap 2: Konstruksi Fisik & Struktur Utama',
      date: 'Akan Datang',
      status: 'upcoming',
      note: 'Konstruksi fisik lapangan sesuai rencana kerja.',
    },
    {
      title: 'Finishing & Serah Terima Hasil (PHO / FHO)',
      date: p.estimasi_selesai || 'Target Akhir',
      status: 'upcoming',
      note: 'Pemeriksaan akhir dan serah terima hasil proyek.',
    },
  ];
}

const CATEGORY_STAGE_TEMPLATES: Record<string, Array<{ nama: string; bobot: number; desc: string }>> = {
  jalan: [
    { nama: 'Pengukuran Ulang & Pembersihan Lahan (Clearing)', bobot: 15, desc: 'Pengukuran topografi dan relokasi utilitas kabel serta tiang penerangan jalan.' },
    { nama: 'Galian & Pemadatan Lapis Pondasi Bawah (Subbase)', bobot: 25, desc: 'Pengerukan tanah lunak, perkuatan geotekstil, dan penghamparan agregat sirtu.' },
    { nama: 'Pemasangan Drainase Samping & Trotoar Kerb', bobot: 20, desc: 'Pemasangan box culvert u-ditch dan saluran pembuangan sekunder.' },
    { nama: 'Pengaspalan Hotmix AC-BC dan AC-WC', bobot: 30, desc: 'Penghamparan lapis aspal perata dan lapis aus pengikat setebal 10 cm.' },
    { nama: 'Marka Jalan, Rambu, & Penerangan PJU LED (FHO)', bobot: 10, desc: 'Pengecatan marka thermoplastic reflektif, rambu arah, dan tiang PJU pintar.' },
  ],
  taman: [
    { nama: 'Pembersihan Lahan & Penataan Kontur Tanah', bobot: 15, desc: 'Pembersihan puing lama, perataan kontur lahan, dan penyiapan sistem resapan.' },
    { nama: 'Pemasangan Paving Block, Jalur Pedestrian & Drainase', bobot: 25, desc: 'Pemasangan paving ramah disabilitas, saluran drainase taman, dan batas plaza.' },
    { nama: 'Pembangunan Wahana Bermain & Mini Amphitheater', bobot: 20, desc: 'Konstruksi area bermain ramah anak bersertifikasi SNI dan panggung terbuka.' },
    { nama: 'Penanaman Vegetasi Floral, Tabebuya & Rumput Sintetis', bobot: 30, desc: 'Penghijauan lanskap floral, penanaman 45 pohon tabebuya peneduh dan rumput.' },
    { nama: 'Penerangan Taman Cerdas, Bangku & Serah Terima (FHO)', bobot: 10, desc: 'Instalasi lampu taman solar cell, fasilitas sanitasi, dan peresmian untuk warga.' },
  ],
  drainase: [
    { nama: 'Pengukuran Elevasi & Pematangan Lahan Saluran', bobot: 15, desc: 'Pengukuran kemiringan hidrolik dan pembersihan sedimen endapan awal.' },
    { nama: 'Pemasangan Dinding Penahan Tanah & Box Culvert', bobot: 25, desc: 'Pemasangan u-ditch beton bertulang dan perkuatan tebing saluran primer.' },
    { nama: 'Pemasangan Pintu Air Otomatis & Pompa Banjir', bobot: 20, desc: 'Instalasi 6 pintu klep otomatis dan rumah pompa penangkal luapan sungai.' },
    { nama: 'Pengecoran Pelat Penutup & Normalisasi Arus Air', bobot: 30, desc: 'Pengecoran manhole kontrol, pelat jembatan akses warga, dan pembersihan saluran.' },
    { nama: 'Uji Debit Aliran, Perkuatan Bronjong & Serah Terima (FHO)', bobot: 10, desc: 'Uji kelancaran debit air saat hujan lebat dan serah terima hasil pengerjaan.' },
  ],
  fasilitas: [
    { nama: 'Penyelidikan Tanah, Bouwplank & Pondasi Bore Pile', bobot: 15, desc: 'Uji sondir tanah, pengukuran bouwplank, dan pengecoran tiang pancang pondasi.' },
    { nama: 'Konstruksi Struktur Kolom, Balok & Pelat Lantai', bobot: 25, desc: 'Pemasangan bekisting, pembesian ulir SNI, dan pengecoran struktur gedung utama.' },
    { nama: 'Pemasangan Dinding, Atap Baja Ringan & Utilitas ME', bobot: 20, desc: 'Pemasangan bata ringan, rangka atap baja tahan karat, pipa sanitasi, dan kabel.' },
    { nama: 'Pekerjaan Arsitektural, Lantai Granit & Pengecatan', bobot: 30, desc: 'Pemasangan keramik granit, kusen aluminium, partisi ruangan, dan cat eksterior.' },
    { nama: 'Uji Laik Fungsi, Sertifikasi Keselamatan & Serah Terima (FHO)', bobot: 10, desc: 'Uji sistem proteksi kebakaran, kelistrikan gedung, dan serah terima kunci dinas.' },
  ],
};

/**
 * Mengambil atau menghasilkan runtutan 5 tahapan linimasa proyek
 * yang terjamin saling berkesinambungan dengan persentase progres dan status proyek.
 */
export function getProjectTimelineStages(p: ProyekItem): LinimasaTahap[] {
  const pAny = p as any;
  const pId = Number(p.id);
  const isNewProject = isNaN(pId) || pId >= 36 || Boolean(pAny.is_new) || Boolean(pAny.is_custom);

  // 1. Cek jika ada custom stages tersimpan di localStorage
  try {
    const saved = localStorage.getItem(`civictrack_project_stages_${p.id}`);
    if (saved !== null) {
      const parsed: LinimasaTahap[] = JSON.parse(saved);
      if (Array.isArray(parsed)) {
        if (parsed.length === 0) {
          return [];
        }

        // Jika ini adalah proyek baru yang ditambahkan, cek apakah stages di localStorage
        // merupakan hasil generate template otomatis lama atau tahapan manual yang benar-benar ditambahkan dinas/PJ
        if (isNewProject) {
          const isAutoTemplate = parsed.some(
            (s: any) =>
              s.id === pId * 100 + s.nomor_tahap ||
              s.nama_tahap === 'Pengukuran Ulang & Pembersihan Lahan (Clearing)' ||
              s.nama_tahap === 'Penyelidikan Tanah & Desain Hidrologi Saluran' ||
              s.nama_tahap === 'Analisis Kesuburan Tanah & Pembersihan Vegetasi Liar' ||
              s.nama_tahap === 'Penyelidikan Tanah, Bouwplank & Pondasi Bore Pile'
          );
          const hasManualFlag = parsed.some((s: any) => s.is_manual);

          // Jika merupakan sisa template otomatis lama (belum ada tahapan manual yang dibuat user):
          if (isAutoTemplate && !hasManualFlag) {
            localStorage.setItem(`civictrack_project_stages_${p.id}`, '[]');
            return [];
          }

          return parsed;
        }

        // Jika proyek sudah 100% atau selesai, pastikan semua stage konsisten berstatus 'selesai'
        if (p.progres_persen >= 100 || p.status === 'selesai') {
          return parsed.map((st) => ({
            ...st,
            status: 'selesai',
            realisasi_selesai: st.realisasi_selesai || p.estimasi_selesai || 'Selesai',
            catatan_lapangan:
              st.catatan_lapangan || 'Tahap selesai 100% dan telah terverifikasi oleh pengawas dinas.',
          }));
        }
        return parsed;
      }
    }
  } catch {}

  // 2. Jika objek proyek dari backend menyertakan tahapan_list
  if (Array.isArray(pAny.tahapan_list)) {
    if (pAny.tahapan_list.length === 0) {
      return [];
    }
    return pAny.tahapan_list.map((t: any, idx: number) => ({
      id: t.id || p.id * 100 + (idx + 1),
      proyek_id: p.id,
      nomor_tahap: idx + 1,
      nama_tahap: t.nama_tahap,
      deskripsi: t.catatan || `Pekerjaan fisik tahapan ${idx + 1}`,
      target_mulai: t.tanggal_rencana_mulai || p.tanggal_mulai || '',
      target_selesai: t.tanggal_rencana_selesai || p.estimasi_selesai || '',
      realisasi_mulai: t.tanggal_realisasi_mulai || undefined,
      realisasi_selesai: t.tanggal_realisasi_selesai || undefined,
      persentase_bobot: t.progres_persen,
      status: (t.progres_persen >= 100 ? 'selesai' : 'sedang_berjalan') as any,
      catatan_lapangan: t.catatan || '',
      is_manual: true,
    }));
  }

  // 3. Proyek baru yang ditambahkan (id >= 36 atau is_new) dimulai dengan linimasa KOSONG
  // agar tahapan linimasa dapat diinputkan secara manual oleh role aparatur pemerintah
  if (isNewProject) {
    return [];
  }

  const cat = (p.kategori || 'jalan').toLowerCase();
  const template = CATEGORY_STAGE_TEMPLATES[cat] || CATEGORY_STAGE_TEMPLATES.jalan;
  const isDone = p.progres_persen >= 100 || p.status === 'selesai';
  const pct = p.progres_persen ?? 0;

  const startMs = p.tanggal_mulai ? new Date(p.tanggal_mulai).getTime() : NaN;
  const endMs = p.estimasi_selesai ? new Date(p.estimasi_selesai).getTime() : NaN;
  const hasValidRange = !Number.isNaN(startMs) && !Number.isNaN(endMs) && endMs > startMs;
  const totalWeight = template.reduce((sum, t) => sum + t.bobot, 0) || 100;
  const toIso = (ms: number) => {
    const d = new Date(ms);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  let cumWeight = 0;

  return template.map((item, idx) => {
    const prevWeight = cumWeight;
    cumWeight += item.bobot;
    const stageNumber = idx + 1;
    const stageStart = hasValidRange
      ? toIso(startMs + ((endMs - startMs) * prevWeight) / totalWeight)
      : (p.tanggal_mulai || '');
    const stageEnd = hasValidRange
      ? toIso(startMs + ((endMs - startMs) * cumWeight) / totalWeight)
      : (p.estimasi_selesai || '');

    let stageStatus: 'belum_mulai' | 'sedang_berjalan' | 'selesai' = 'belum_mulai';
    let realMulai: string | undefined = undefined;
    let realSelesai: string | undefined = undefined;
    let catatan: string | undefined = undefined;

    if (isDone) {
      stageStatus = 'selesai';
      realMulai = stageStart || undefined;
      realSelesai = stageEnd || undefined;
      catatan =
        idx === template.length - 1
          ? 'Seluruh pekerjaan tuntas 100%, serah terima FHO selesai, dan infrastruktur beroperasi penuh.'
          : `Tahap ${stageNumber} rampung sempurna dan telah diverifikasi oleh pengawas dinas.`;
    } else {
      if (pct >= cumWeight) {
        stageStatus = 'selesai';
        realMulai = stageStart || undefined;
        realSelesai = stageEnd || undefined;
        catatan = `Pekerjaan tahap ${stageNumber} telah diselesaikan sesuai target teknis.`;
      } else if (pct > cumWeight - item.bobot) {
        stageStatus = 'sedang_berjalan';
        realMulai = stageStart || undefined;
        catatan =
          p.tahap_terkini ||
          `Pekerjaan konstruksi tahap ${stageNumber} sedang berlangsung aktif di lapangan.`;
      } else {
        stageStatus = 'belum_mulai';
        catatan = undefined;
      }
    }

    return {
      id: p.id * 100 + stageNumber,
      proyek_id: p.id,
      nomor_tahap: stageNumber,
      nama_tahap: item.nama,
      deskripsi: item.desc,
      target_mulai: stageStart,
      target_selesai: stageEnd,
      realisasi_mulai: realMulai,
      realisasi_selesai: realSelesai,
      persentase_bobot: item.bobot,
      status: stageStatus,
      catatan_lapangan: catatan,
    };
  });
}

/**
 * Menyimpan tahapan linimasa proyek ke penyimpanan lokal
 */
export function saveProjectTimelineStages(projectId: number, stages: LinimasaTahap[]): void {
  try {
    localStorage.setItem(`civictrack_project_stages_${projectId}`, JSON.stringify(stages));
  } catch {}
}

/**
 * Menyiarkan pembaruan proyek ke seluruh komponen aplikasi secara live tanpa perlu reload / refresh halaman.
 */
export function broadcastProjectUpdate(updatedProject: ProyekItem): void {
  // Pastikan status strictly bernilai 'berjalan' | 'selesai' | 'ditangguhkan'
  let cleanStatus: ProyekStatus = 'berjalan';
  if (
    updatedProject.status === 'planned' ||
    (updatedProject.status as any) === 'direncanakan' ||
    (updatedProject.status as any) === 'rencana'
  ) {
    cleanStatus = 'rencana';
  } else if (updatedProject.status === 'scheduled' || (updatedProject.status as any) === 'akan_dimulai') {
    cleanStatus = 'scheduled';
  } else if (updatedProject.progres_persen >= 100 || updatedProject.status === 'selesai' || updatedProject.status === 'completed') {
    cleanStatus = 'selesai';
  } else if (
    updatedProject.status === 'ditangguhkan' ||
    updatedProject.status === 'suspended' ||
    (updatedProject.status as any) === 'tertunda' ||
    (updatedProject.status as any) === 'dalam_peninjauan_ulang'
  ) {
    cleanStatus = 'ditangguhkan';
  } else {
    cleanStatus = 'berjalan';
  }

  const normalized: ProyekItem = {
    ...updatedProject,
    status: cleanStatus,
    progres_persen:
      cleanStatus === 'selesai' && updatedProject.progres_persen < 100
        ? 100
        : updatedProject.progres_persen,
  };

  // Simpan ke daftar proyek global di localStorage
  try {
    const raw = localStorage.getItem('civictrack_all_projects');
    let list: ProyekItem[] = raw ? JSON.parse(raw) : [];
    const exists = list.some((p) => p.id === normalized.id);
    if (exists) {
      list = list.map((p) => (p.id === normalized.id ? normalized : p));
    } else {
      list = [normalized, ...list];
    }
    localStorage.setItem('civictrack_all_projects', JSON.stringify(list));
    localStorage.setItem('civictrack_dataset_version', 'v2026_35_projects');
  } catch {}

  // Update tahapan linimasa agar selalu berkesinambungan
  const stages = getProjectTimelineStages(normalized);
  saveProjectTimelineStages(normalized.id, stages);

  // Broadcast event real-time ke semua komponen & tab browser
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('civictrack_project_updated', {
        detail: normalized,
      })
    );
  }
}

/**
 * Menyiarkan penghapusan proyek ke seluruh komponen aplikasi secara live tanpa refresh halaman.
 */
export function broadcastProjectDeletion(projectId: number): void {
  try {
    const raw = localStorage.getItem('civictrack_all_projects');
    if (raw) {
      const list: ProyekItem[] = JSON.parse(raw);
      const filtered = list.filter((p) => p.id !== projectId);
      localStorage.setItem('civictrack_all_projects', JSON.stringify(filtered));
    }
    localStorage.removeItem(`civictrack_project_stages_${projectId}`);
  } catch {}

  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('civictrack_project_deleted', {
        detail: { projectId },
      })
    );
  }
}


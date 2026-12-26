import { useMemo, useState } from 'react';
import { Printer, Plus, GitBranch, Search, Image as ImageIcon } from 'lucide-react';
import type { Language, LeaderRecord, LeadershipTier, LgaName } from '../lib/types.ts';
import { DAURA_LGAS, LGA_MAP } from '../lib/dzpfUtils.ts';
import { t } from '../lib/i18n.ts';

interface LeadershipViewProps {
  leaders: LeaderRecord[];
  language: Language;
  canManage: boolean;
  onAddLeader: (leader: Omit<LeaderRecord, 'id'>) => void;
}

const REFERENCE_CHART_SRC = '/assets/aistudio/IMG-20261224-WA0012_1__1_47a188c9.jpg';

const TABS: { id: LeadershipTier | 'organogram'; en: string; ha: string }[] = [
  { id: 'organogram', en: 'Visual Organogram', ha: 'Tsarin Shugabanci' },
  { id: 'zonal_exco', en: 'Executive (12)', ha: 'Zartarwa (12)' },
  { id: 'committee', en: 'Committees (5)', ha: 'Kwamitoci (5)' },
  { id: 'ward_official', en: 'Yandoma Ward (4)', ha: 'Matakin Ward (4)' },
  { id: 'polling_unit', en: 'Polling Unit', ha: 'Matakin Rumfa' },
  { id: 'lga_coordinator', en: 'LGA Coordinators (12)', ha: 'Ko’odinetocin LGAs (12)' },
  { id: 'bot', en: 'Board of Trustees', ha: 'Kwamitin Amintattu' },
  { id: 'advisory', en: 'Advisory Council', ha: 'Majalisar Shawara' },
];

const COMMITTEES_ORDER = [
  'Tsare-tsare',
  'Ilimi & Horarwa',
  'Aikin Alheri',
  'Media',
  'Tsaro & Ladabi',
];

export function LeadershipView({ leaders, language, canManage, onAddLeader }: LeadershipViewProps) {
  const [activeTab, setActiveTab] = useState<LeadershipTier | 'organogram'>('organogram');
  const [lgaFilter, setLgaFilter] = useState<string>('All');
  const [wardFilter, setWardFilter] = useState<string>('All');
  const [queryText, setQueryText] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [showReferenceImage, setShowReferenceImage] = useState(false);
  const copy = t(language);

  const [form, setForm] = useState({
    fullName: '',
    position: '',
    committeeName: '',
    tier: 'zonal_exco' as LeadershipTier,
    lga: 'Ingawa' as LgaName | 'Zonal HQ',
    ward: 'Yandoma',
    term: 'Current',
    phone: '',
    status: 'Active' as LeaderRecord['status'],
  });

  const filtered = useMemo(() => {
    if (activeTab === 'organogram') return [];
    return leaders.filter((l) => {
      if (l.tier !== activeTab) return false;
      if (lgaFilter !== 'All' && l.lga !== lgaFilter) return false;
      if (
        (activeTab === 'ward_official' || activeTab === 'polling_unit') &&
        wardFilter !== 'All' &&
        l.ward !== wardFilter
      ) {
        return false;
      }
      if (queryText.trim()) {
        const q = queryText.toLowerCase();
        return (
          l.fullName.toLowerCase().includes(q) ||
          l.position.toLowerCase().includes(q) ||
          (l.committeeName || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [leaders, activeTab, lgaFilter, wardFilter, queryText]);

  const wardOptions =
    lgaFilter !== 'All' && lgaFilter !== 'Zonal HQ'
      ? LGA_MAP[lgaFilter as LgaName]?.wards || []
      : [];

  // Pull live entries from state so any updates immediately show in the Organogram
  const exco = useMemo(() => leaders.filter((l) => l.tier === 'zonal_exco'), [leaders]);
  const wardOfficials = useMemo(
    () => leaders.filter((l) => l.tier === 'ward_official' && l.ward === 'Yandoma'),
    [leaders]
  );

  const findExco = (posMatch: string) =>
    exco.find((item) => item.position.toLowerCase().includes(posMatch.toLowerCase()));

  const coordinator = findExco('Coordinator');
  const deputy = findExco('Deputy Coordinator');
  const secretary = findExco('Secretary General');
  const middleGridRoles = [
    findExco('Treasurer') || { position: 'Treasurer', fullName: 'Alhaji Shehu Mamman', status: 'Active' as const },
    findExco('P.R.O') || { position: 'P.R.O / Media', fullName: 'Abdullahi Nasir', status: 'Active' as const },
    findExco('Youth Leader') || { position: 'Youth Leader', fullName: 'Kabir Saidu', status: 'Active' as const },
    findExco('Executive Member') || { position: 'Executive Member', fullName: 'Sahabi Abdullahi', status: 'Active' as const },
    findExco('Welfare Officer') || { position: 'Welfare Officer', fullName: 'Malam Yahaya Yellu', status: 'Active' as const },
    findExco('Legal Adviser') || { position: 'Legal Adviser', fullName: 'Malam Saidu', status: 'Active' as const },
    findExco('Auditor') || { position: 'Auditor', fullName: 'Sale Halliru', status: 'Active' as const },
    findExco('Organizing Sec') || { position: 'Organizing Sec.', fullName: 'Yunusa Sale', status: 'Active' as const },
    findExco('Women Leader') || { position: 'Women Leader', fullName: '- To be filled -', status: 'Vacant' as const },
  ];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.fullName.trim() || !form.position.trim()) return;
    onAddLeader({
      tier: form.tier,
      fullName: form.fullName.trim(),
      position: form.position.trim(),
      committeeName: form.committeeName.trim() || undefined,
      lga: form.lga,
      ward: form.ward.trim() || undefined,
      term: form.term.trim() || 'Current',
      phone: form.phone.trim() || '—',
      status: form.status,
    });
    setForm({ ...form, fullName: '', position: '', committeeName: '', phone: '' });
    setShowAdd(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-[#0F1E1A]">{copy.nav.leadership}</h2>
          <p className="text-sm text-[#52635D] mt-0.5">
            {language === 'ha'
              ? 'Tsarin Shugabanci: Yandoma Ward, Ingawa LGA · Kwado, Jihar Katsina.'
              : 'Official structure for Yandoma Ward, Ingawa LGA · Kwado, Katsina State alongside the 12-LGA directory.'}
          </p>
        </div>
        <div className="no-print flex flex-wrap items-center gap-2 shrink-0">
          {activeTab === 'organogram' && (
            <button
              onClick={() => setShowReferenceImage((prev) => !prev)}
              className="inline-flex items-center gap-2 px-3.5 py-2 border border-[#DCE3E0] bg-white text-[#0F1E1A] text-sm font-medium rounded-lg hover:bg-[#F4F6F5] transition-colors whitespace-nowrap"
            >
              <ImageIcon className="w-4 h-4 text-[#0B5345]" />
              {showReferenceImage ? 'Hide Original Chart' : 'View Original Chart'}
            </button>
          )}
          {canManage && (
            <button
              onClick={() => setShowAdd(true)}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#0B5345] text-white text-sm font-medium rounded-lg hover:bg-[#07382F] transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              {language === 'ha' ? 'Saka Shugaba' : 'Add Official'}
            </button>
          )}
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2 border border-[#DCE3E0] bg-white text-[#0F1E1A] text-sm font-medium rounded-lg hover:bg-[#F4F6F5] transition-colors whitespace-nowrap"
          >
            <Printer className="w-4 h-4" />
            {copy.actions.printPdf}
          </button>
        </div>
      </div>

      {/* Interactive Tab Bar */}
      <div className="no-print flex items-center gap-1 p-1 bg-[#E6ECE9] rounded-lg overflow-x-auto">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            onClick={() => {
              setActiveTab(tab.id);
              setLgaFilter('All');
              setWardFilter('All');
            }}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activeTab === tab.id
                ? 'bg-[#0B5345] text-white shadow-sm'
                : 'text-[#0F1E1A]/75 hover:text-[#0F1E1A] hover:bg-white/60'
            }`}
          >
            {language === 'ha' ? tab.ha : tab.en}
          </button>
        ))}
      </div>

      {activeTab === 'organogram' ? (
        <div className="space-y-6">
          {showReferenceImage && (
            <div className="no-print bg-white border border-[#DCE3E0] rounded-xl p-4 max-w-2xl mx-auto">
              <div className="text-xs font-semibold text-[#52635D] mb-2">
                Uploaded Reference Chart (Original Image)
              </div>
              <img
                src={REFERENCE_CHART_SRC}
                alt="Uploaded organizational structure chart for Yandoma Ward, Ingawa LGA"
                className="w-full h-auto rounded-lg border border-[#DCE3E0]"
              />
            </div>
          )}

          <div className="print-surface bg-white border border-[#DCE3E0] rounded-xl overflow-hidden shadow-sm">
            {/* Top gold accent bar matching chart */}
            <div className="h-1.5 bg-[#D4AC0D]" />

            <div className="p-6 sm:p-8 space-y-6">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <GitBranch className="w-5 h-5 text-[#0B5345]" />
                  <h3 className="text-lg font-bold text-[#0F1E1A]">
                    Organizational Structure — Yandoma Ward, Ingawa LGA
                  </h3>
                </div>
                <span className="text-xs text-[#52635D]">Kwado, Katsina State</span>
              </div>

              {/* 1. Coordinator Apex */}
              <div className="flex flex-col items-center">
                <div className="w-full max-w-sm bg-[#0B5345] text-white rounded-xl px-6 py-4 text-center shadow-sm">
                  <div className="text-xs font-semibold tracking-wider text-[#FCF6DE]">
                    {coordinator?.position || 'Coordinator'}
                  </div>
                  <div className="text-xl font-bold mt-0.5">
                    {coordinator?.fullName || 'Ismail Yahaya'}
                  </div>
                </div>
                <div className="w-full max-w-sm -mt-1.5 bg-[#FCF6DE] border border-[#D4AC0D] rounded-lg px-4 py-1.5 text-center">
                  <span className="text-xs font-bold font-mono text-[#0F1E1A]">
                    Tel: {coordinator?.phone || '08034415491'}
                  </span>
                </div>
                <div className="w-0.5 h-6 bg-[#0B5345]" />

                {/* 2. Deputy Coordinator & Secretary General */}
                <div className="w-full max-w-3xl grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="bg-[#EAF2EF] border border-[#0B5345]/40 rounded-xl p-3.5 text-center">
                    <div className="text-xs font-bold text-[#0F1E1A]">
                      {deputy?.position || 'Deputy Coordinator'}
                    </div>
                    <div className="text-sm font-bold text-[#0B5345] mt-1">
                      {deputy?.fullName || 'Abdurrauf Sale'}
                    </div>
                    <div className="text-xs font-mono font-semibold text-[#52635D] mt-1">
                      Tel: {deputy?.phone && deputy.phone !== '—' ? deputy.phone : '08149956427'}
                    </div>
                  </div>
                  <div className="bg-[#EAF2EF] border border-[#0B5345]/40 rounded-xl p-3.5 text-center">
                    <div className="text-xs font-bold text-[#0F1E1A]">
                      {secretary?.position || 'Secretary General'}
                    </div>
                    <div className="text-sm font-bold text-[#0B5345] mt-1">
                      {secretary?.fullName || 'Babangida Aliyu'}
                    </div>
                    <div className="text-xs font-mono font-semibold text-[#52635D] mt-1">
                      Tel: {secretary?.phone && secretary.phone !== '—' ? secretary.phone : '08036174791'}
                    </div>
                  </div>
                </div>

                {/* 3. Nine Executive Positions Grid (3x3) */}
                <div className="w-full max-w-3xl grid grid-cols-1 sm:grid-cols-3 gap-3 mt-5">
                  {middleGridRoles.map((role) => {
                    const isVacant = role.status === 'Vacant' || role.fullName.includes('To be filled');
                    return (
                      <div
                        key={role.position}
                        className={`rounded-xl border px-3.5 py-3 text-center ${
                          isVacant
                            ? 'bg-[#F9FBFA] border-dashed border-[#0B5345]/50'
                            : 'bg-white border-[#0B5345]/35'
                        }`}
                      >
                        <div className="text-[11px] font-bold text-[#0B5345] tracking-wide">
                          {role.position}
                        </div>
                        <div
                          className={`text-sm font-bold mt-1 ${
                            isVacant ? 'text-[#52635D] italic font-medium' : 'text-[#0F1E1A]'
                          }`}
                        >
                          {role.fullName}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 4. Kwamitoci - Committees (5) */}
              <div className="space-y-2.5 pt-2">
                <div className="text-xs font-bold text-[#0B5345] tracking-wide">
                  Kwamitoci — Committees (5)
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                  {COMMITTEES_ORDER.map((committee) => (
                    <div
                      key={committee}
                      className="bg-[#FCF6DE] border border-[#D4AC0D]/70 rounded-lg px-3 py-2.5 text-center text-xs font-bold text-[#0F1E1A]"
                    >
                      {committee}
                    </div>
                  ))}
                </div>
              </div>

              {/* 5. Matakin Ward - Yandoma Ward (4) */}
              <div className="space-y-2.5 pt-1">
                <div className="text-xs font-bold text-[#0B5345] tracking-wide">
                  Matakin Ward — Yandoma Ward
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {(wardOfficials.length > 0
                    ? wardOfficials
                    : [
                        { id: 'w1', position: 'Ward Coordinator', fullName: 'Sadik Sani' },
                        { id: 'w2', position: 'Ward Secretary', fullName: 'Mustafa Sulaiman' },
                        { id: 'w3', position: 'Ward Organizer', fullName: 'Yunusa Sale' },
                        { id: 'w4', position: 'Ward Youth/Women', fullName: 'Kabir Saidu' },
                      ]
                  ).map((w) => (
                    <div
                      key={w.id}
                      className="bg-white border border-[#0B5345]/45 rounded-xl px-3.5 py-3 text-center"
                    >
                      <div className="text-[11px] font-bold text-[#0B5345]">{w.position}</div>
                      <div className="text-sm font-bold text-[#0F1E1A] mt-1">{w.fullName}</div>
                    </div>
                  ))}
                </div>
              </div>

              {/* 6. Matakin Polling Unit */}
              <div className="space-y-3 pt-1">
                <div className="text-xs font-bold text-[#0B5345] tracking-wide">
                  Matakin Polling Unit
                </div>
                <div className="bg-[#EAF2EF] border border-[#0B5345]/40 rounded-xl px-5 py-3.5 text-center">
                  <div className="text-sm font-bold text-[#0F1E1A]">
                    Unit Coordinator — Shugaban Kowace Rumfa
                  </div>
                  <div className="text-xs text-[#52635D] mt-0.5">
                    Mambobi 5–10 a Kowace Rumfa (5–10 Members per Polling Unit)
                  </div>
                </div>

                <div className="bg-[#0B5345] text-white rounded-xl px-6 py-4 text-center">
                  <div className="text-base sm:text-lg font-extrabold tracking-wide">
                    MAMBOBI 30 — WAKILAN FARKO
                  </div>
                  <div className="text-xs text-[#FCF6DE] mt-0.5">
                    Yandoma Ward, Ingawa LGA · Kwado, Katsina State
                  </div>
                </div>
              </div>
            </div>

            {/* Footer contact bar matching chart */}
            <div className="bg-[#0B5345] border-t-2 border-[#D4AC0D] px-6 py-3.5 text-center text-white">
              <div className="text-sm font-bold">
                CONTACT: {coordinator?.fullName || 'Ismail Yahaya'} · Tel:{' '}
                <span className="font-mono">{coordinator?.phone || '08034415491'}</span>
              </div>
              <div className="text-xs text-[#FCF6DE]/90 mt-0.5">
                Kwado, Katsina · Ingawa LGA, Yandoma Ward
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="print-surface bg-white border border-[#DCE3E0] rounded-xl overflow-hidden">
          {/* Toolbar */}
          <div className="no-print p-4 border-b border-[#DCE3E0] flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-[#52635D] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={queryText}
                onChange={(e) => setQueryText(e.target.value)}
                placeholder={language === 'ha' ? 'Binciki suna ko mukami...' : 'Search official name or position...'}
                className="w-full pl-9 pr-3 py-2 text-sm border border-[#DCE3E0] rounded-lg bg-[#F9FBFA] focus:bg-white"
              />
            </div>

            <select
              value={lgaFilter}
              onChange={(e) => {
                setLgaFilter(e.target.value);
                setWardFilter('All');
              }}
              className="px-3 py-2 text-sm border border-[#DCE3E0] rounded-lg bg-white"
            >
              <option value="All">All 12 LGAs</option>
              {DAURA_LGAS.map((l) => (
                <option key={l.name} value={l.name}>
                  {l.name}
                </option>
              ))}
            </select>

            {(activeTab === 'ward_official' || activeTab === 'polling_unit') &&
              wardOptions.length > 0 && (
                <select
                  value={wardFilter}
                  onChange={(e) => setWardFilter(e.target.value)}
                  className="px-3 py-2 text-sm border border-[#DCE3E0] rounded-lg bg-white"
                >
                  <option value="All">All Wards</option>
                  {wardOptions.map((w) => (
                    <option key={w} value={w}>
                      {w}
                    </option>
                  ))}
                </select>
              )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#F4F6F5] text-xs text-[#52635D] border-b border-[#DCE3E0]">
                <tr>
                  <th className="py-3 px-4 font-semibold">Full Name</th>
                  <th className="py-3 px-4 font-semibold">Position / Title</th>
                  {activeTab === 'committee' && (
                    <th className="py-3 px-4 font-semibold">Committee</th>
                  )}
                  <th className="py-3 px-4 font-semibold">LGA</th>
                  {(activeTab === 'ward_official' || activeTab === 'polling_unit' || activeTab === 'zonal_exco') && (
                    <th className="py-3 px-4 font-semibold">Ward</th>
                  )}
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold">Contact</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE3E0]">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-sm text-[#52635D]">
                      No leadership entries match the current filters.
                    </td>
                  </tr>
                ) : (
                  filtered.map((leader) => (
                    <tr key={leader.id} className="hover:bg-[#F9FBFA] transition-colors">
                      <td
                        className={`py-3 px-4 font-medium ${
                          leader.status === 'Vacant' ? 'text-[#52635D] italic' : 'text-[#0F1E1A]'
                        }`}
                      >
                        {leader.fullName}
                      </td>
                      <td className="py-3 px-4 text-[#0B5345] font-medium">{leader.position}</td>
                      {activeTab === 'committee' && (
                        <td className="py-3 px-4 font-semibold text-[#0F1E1A]">
                          {leader.committeeName || '—'}
                        </td>
                      )}
                      <td className="py-3 px-4 text-[#0F1E1A]">{leader.lga}</td>
                      {(activeTab === 'ward_official' || activeTab === 'polling_unit' || activeTab === 'zonal_exco') && (
                        <td className="py-3 px-4 text-[#52635D]">{leader.ward || '—'}</td>
                      )}
                      <td className="py-3 px-4 text-xs font-medium">
                        <span
                          className={
                            leader.status === 'Vacant'
                              ? 'text-amber-700'
                              : leader.status === 'Active'
                              ? 'text-[#0B5345]'
                              : 'text-[#52635D]'
                          }
                        >
                          {leader.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-xs text-[#52635D]">
                        {leader.phone}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add Leader Modal */}
      {showAdd && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <form
            onSubmit={handleSubmit}
            className="bg-white border border-[#DCE3E0] rounded-xl max-w-md w-full p-6 space-y-4 shadow-xl"
          >
            <h3 className="text-lg font-bold text-[#0F1E1A]">Add Leadership Official</h3>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[#52635D] mb-1">Tier</label>
                <select
                  value={form.tier}
                  onChange={(e) => setForm({ ...form, tier: e.target.value as LeadershipTier })}
                  className="w-full px-3 py-2 text-sm border border-[#DCE3E0] rounded-lg"
                >
                  <option value="zonal_exco">Executive Committee</option>
                  <option value="committee">Committee (Kwamitoci)</option>
                  <option value="ward_official">Ward Official (Matakin Ward)</option>
                  <option value="polling_unit">Polling Unit (Matakin Rumfa)</option>
                  <option value="lga_coordinator">LGA Coordinator</option>
                  <option value="bot">Board of Trustees</option>
                  <option value="advisory">Advisory Council</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#52635D] mb-1">Full Name</label>
                <input
                  required
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-[#DCE3E0] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#52635D] mb-1">Position</label>
                <input
                  required
                  value={form.position}
                  onChange={(e) => setForm({ ...form, position: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-[#DCE3E0] rounded-lg"
                />
              </div>
              {form.tier === 'committee' && (
                <div>
                  <label className="block text-xs font-medium text-[#52635D] mb-1">Committee Name</label>
                  <input
                    value={form.committeeName}
                    onChange={(e) => setForm({ ...form, committeeName: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#DCE3E0] rounded-lg"
                  />
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#52635D] mb-1">LGA</label>
                  <select
                    value={form.lga}
                    onChange={(e) => setForm({ ...form, lga: e.target.value as LgaName | 'Zonal HQ' })}
                    className="w-full px-3 py-2 text-sm border border-[#DCE3E0] rounded-lg"
                  >
                    {DAURA_LGAS.map((l) => (
                      <option key={l.name} value={l.name}>
                        {l.name}
                      </option>
                    ))}
                    <option value="Zonal HQ">Zonal HQ</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#52635D] mb-1">Status</label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value as LeaderRecord['status'] })}
                    className="w-full px-3 py-2 text-sm border border-[#DCE3E0] rounded-lg"
                  >
                    <option value="Active">Active</option>
                    <option value="Vacant">Vacant</option>
                    <option value="Transition">Transition</option>
                    <option value="Emeritus">Emeritus</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#52635D] mb-1">Ward</label>
                  <input
                    value={form.ward}
                    onChange={(e) => setForm({ ...form, ward: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#DCE3E0] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#52635D] mb-1">Phone</label>
                  <input
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#DCE3E0] rounded-lg"
                  />
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="px-4 py-2 text-sm text-[#52635D] hover:text-[#0F1E1A]"
              >
                {copy.actions.cancel}
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-sm font-medium bg-[#0B5345] text-white rounded-lg hover:bg-[#07382F]"
              >
                {copy.actions.save}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

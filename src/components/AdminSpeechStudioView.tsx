import { useMemo, useRef, useState } from 'react';
import {
  ScrollText,
  Sparkles,
  Languages,
  Loader2,
  Copy,
  FileSpreadsheet,
  CheckCircle2,
  FolderPlus,
  BookOpenCheck,
  Maximize2,
  Minimize2,
  RotateCcw,
} from 'lucide-react';
import type {
  Language,
  RoleSession,
  SpeechAudienceType,
  SpeechDuration,
  SpeechTone,
  VaultDocument,
} from '../lib/types.ts';
import { DAURA_LGAS, fetchApiJson, generateDocRef } from '../lib/dzpfUtils.ts';
import { DZPF_ASSETS } from '../data/dzpfSeed.ts';
import { copyTextSafely, downloadLetterAsExcel } from '../lib/letterExport.ts';

interface AdminSpeechStudioViewProps {
  session: RoleSession;
  language: Language;
  documentsCount: number;
  onSaveToVault: (doc: Omit<VaultDocument, 'id' | 'createdAt' | 'version'>) => void;
  onOpenSavedVault?: () => void;
}

const AUDIENCE_PRESETS: {
  type: SpeechAudienceType;
  labelEn: string;
  labelHa: string;
  defaultTitle: string;
  defaultOccasion: string;
}[] = [
  {
    type: 'State House of Assembly',
    labelEn: 'State Reps (House of Assembly)',
    labelHa: 'Dan Majalisar Jiha',
    defaultTitle: 'Honourable Member, Katsina State House of Assembly',
    defaultOccasion: 'Constituency Briefing & Courtesy Engagement with State Assembly Member',
  },
  {
    type: 'Federal House of Representatives',
    labelEn: 'Federal Reps (Green Chamber)',
    labelHa: 'Dan Majalisar Tarayya',
    defaultTitle: 'Honourable Member, Federal House of Representatives',
    defaultOccasion: 'Federal Constituency Consultation & Development Partnership Address',
  },
  {
    type: 'Senator (Senate)',
    labelEn: 'Senator (Senate)',
    labelHa: 'Mai Girma Sanata (Majalisar Dattawa)',
    defaultTitle: 'Distinguished Senator, Katsina North Senatorial District',
    defaultOccasion: 'Zonal Leadership Address & Senatorial Development Dialogue',
  },
  {
    type: 'Vice Chancellor (VC)',
    labelEn: 'Vice Chancellor (VC)',
    labelHa: 'Shugaban Jami’a (VC)',
    defaultTitle: 'Professor / Vice Chancellor',
    defaultOccasion: 'Higher Education, Scholarships & Youth Innovation Courtesy Address',
  },
  {
    type: 'LGA Chairman',
    labelEn: 'LGA Chairman / Vice Chairman',
    labelHa: 'Shugaban Karamar Hukuma / Mataimaki',
    defaultTitle: 'Executive Chairman / Vice Chairman, Local Government Council',
    defaultOccasion: 'Grassroots Governance & Ward Development Alignment Address',
  },
  {
    type: 'Commissioner',
    labelEn: 'Honourable Commissioner',
    labelHa: 'Mai Girma Kwamishina',
    defaultTitle: 'Honourable Commissioner, Katsina State Government',
    defaultOccasion: 'Sector Collaboration & Ministerial Engagement Remarks',
  },
  {
    type: 'Traditional Ruler / Emir',
    labelEn: 'Traditional Ruler / Emir',
    labelHa: 'Mai Martaba Sarki / Hakimi',
    defaultTitle: 'Your Royal Highness / District Head',
    defaultOccasion: 'Royal Homage, Peace & Community Cohesion Address',
  },
  {
    type: 'Other',
    labelEn: 'Other Dignitaries / Town Hall',
    labelHa: 'Sauran Manyan Baki',
    defaultTitle: 'Special Guest of Honour / Key Stakeholders',
    defaultOccasion: 'DZPF Zonal Summit & Stakeholder Town Hall Keynote',
  },
];

const TOPIC_CHIPS = [
  'Youth empowerment & vocational training centres across all 12 LGAs',
  'Scholarships & university admission support for Katsina North students',
  'Rural feeder roads, clean solar boreholes, and primary healthcare upgrade',
  'Dry-season farming inputs, fertilizer access & agribusiness support',
  'Political unity, progressive governance & transparent ward consultation',
];

export function AdminSpeechStudioView({
  session,
  language,
  documentsCount,
  onSaveToVault,
  onOpenSavedVault,
}: AdminSpeechStudioViewProps) {
  const [audienceType, setAudienceType] = useState<SpeechAudienceType>('State House of Assembly');
  const [recipientName, setRecipientName] = useState('');
  const [recipientTitle, setRecipientTitle] = useState(AUDIENCE_PRESETS[0].defaultTitle);
  const [occasion, setOccasion] = useState(AUDIENCE_PRESETS[0].defaultOccasion);
  const [lgaFocus, setLgaFocus] = useState('All 12 LGAs (Daura Zone · Katsina North)');
  const [tone, setTone] = useState<SpeechTone>('Statesmanlike & Diplomatic');
  const [duration, setDuration] = useState<SpeechDuration>('standard');
  const [speakerName, setSpeakerName] = useState('Ismail Yahaya');
  const [speakerRole, setSpeakerRole] = useState('Coordinator, DZPF');
  const [keyPoints, setKeyPoints] = useState(
    'Appreciate the dignitary’s service to Katsina North, present priority needs across Ingawa LGA (Yandoma Ward / Kwado) and our 12 LGAs, and propose a structured quarterly consultation with DZPF.'
  );
  const keyPointsRef = useRef<HTMLTextAreaElement | null>(null);
  const [chipFeedback, setChipFeedback] = useState('');
  const [includeHausa, setIncludeHausa] = useState(true);

  const selectedChipCount = TOPIC_CHIPS.filter((c) => keyPoints.includes(c)).length;

  const toggleTopicChip = (chip: string) => {
    const currentlyIncluded = keyPoints.includes(chip);
    if (currentlyIncluded) {
      setKeyPoints((prev) =>
        prev
          .split('\n')
          .filter((line) => !line.includes(chip))
          .join('\n')
          .trim()
      );
      setChipFeedback('Removed point from talking points.');
      return;
    }
    setKeyPoints((prev) => (prev.trim() ? `${prev.trim()}\n- ${chip}` : `- ${chip}`));
    setChipFeedback('Added point to talking points below.');
    setTimeout(() => {
      if (keyPointsRef.current) {
        keyPointsRef.current.scrollTop = keyPointsRef.current.scrollHeight;
      }
    }, 30);
  };

  interface SpeechStyleOption {
    styleId: string;
    styleName: string;
    titleEn: string;
    titleHa: string;
    englishSpeech: string;
    hausaSpeech: string;
  }

  const [speechStyles, setSpeechStyles] = useState<SpeechStyleOption[]>([
    {
      styleId: 'diplomatic',
      styleName: 'Diplomatic & Gracious',
      titleEn: '',
      titleHa: '',
      englishSpeech: '',
      hausaSpeech: '',
    },
    {
      styleId: 'policy',
      styleName: 'Persuasive Policy Advocacy',
      titleEn: '',
      titleHa: '',
      englishSpeech: '',
      hausaSpeech: '',
    },
    {
      styleId: 'grassroots',
      styleName: 'Grassroots Unity & Mobilization',
      titleEn: '',
      titleHa: '',
      englishSpeech: '',
      hausaSpeech: '',
    },
  ]);
  const [activeStyleId, setActiveStyleId] = useState<string>('diplomatic');
  const [activeLang, setActiveLang] = useState<Language>(language);
  const [protocolNotes, setProtocolNotes] = useState<string[]>([]);

  const [isGenerating, setIsGenerating] = useState(false);
  const [isRefining, setIsRefining] = useState(false);
  const [teleprompterMode, setTeleprompterMode] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [saveBanner, setSaveBanner] = useState('');

  const activeStyle = speechStyles.find((s) => s.styleId === activeStyleId) || speechStyles[0];
  const englishSpeech = activeStyle.englishSpeech;
  const hausaSpeech = activeStyle.hausaSpeech;
  const hausaAvailable = Boolean(hausaSpeech.trim());
  const englishAvailable = Boolean(englishSpeech.trim());
  const activeSpeechText = activeLang === 'ha' ? hausaSpeech : englishSpeech;
  const activeTitle =
    activeLang === 'ha'
      ? activeStyle.titleHa || occasion || 'Jawabin Hukuma na DZPF'
      : activeStyle.titleEn || occasion || 'Official DZPF Address';

  const deliveryMetrics = useMemo(() => {
    const words = activeSpeechText.trim() ? activeSpeechText.trim().split(/\s+/).length : 0;
    const mins = words > 0 ? Math.max(1, Math.round((words / 125) * 10) / 10) : 0;
    return { words, mins };
  }, [activeSpeechText]);

  const callSpeechApi = async (payload: Record<string, unknown>) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 38_000);
    try {
      const res = await fetchApiJson('/api/generate-speech', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      if (res.error) {
        throw new Error(res.error);
      }
      return res.data as {
        styles: SpeechStyleOption[];
        protocolNotes: string[];
      };
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw new Error('Request took too long. Please check your internet and try again.');
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  };

  const handleGenerateSpeech = async () => {
    setErrorMsg('');
    setStatusMsg('');
    setSaveBanner('');
    setIsGenerating(true);
    try {
      const data = await callSpeechApi({
        mode: 'generate',
        audienceType,
        recipientName,
        recipientTitle,
        occasion,
        lgaFocus,
        tone,
        duration,
        speakerName,
        speakerRole,
        keyPoints,
        primaryLanguage: activeLang,
        generateHausa: includeHausa || activeLang === 'ha',
      });
      if (Array.isArray(data.styles) && data.styles.length > 0) {
        setSpeechStyles(data.styles);
        setActiveStyleId(data.styles[0].styleId);
      }
      setProtocolNotes(data.protocolNotes || []);

      setStatusMsg(
        'Generated 3 distinct political statement styles (Diplomatic, Policy Advocacy, Grassroots Unity) in English & Hausa! Switch styles and languages anytime.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to generate speech right now.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleTranslateToHausa = async () => {
    const source = englishSpeech.trim() || hausaSpeech.trim();
    if (!source) {
      setErrorMsg('Please generate or enter a speech first before translating to Hausa.');
      return;
    }
    setErrorMsg('');
    setStatusMsg('');
    setIsRefining(true);
    try {
      const data = await callSpeechApi({
        mode: 'translate_hausa',
        audienceType,
        recipientName,
        recipientTitle,
        speakerName,
        speakerRole,
        existingSpeech: source,
        generateHausa: true,
      });
      if (Array.isArray(data.styles) && data.styles.length > 0) {
        setSpeechStyles(data.styles);
      }
      setActiveLang('ha');
      setStatusMsg('Hausa speech version ready for all styles!');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to generate Hausa version.');
    } finally {
      setIsRefining(false);
    }
  };

  const handleRefineSpeech = async (instruction: string) => {
    const source = activeSpeechText.trim();
    if (!source) {
      setErrorMsg('Generate or write a speech first before refining.');
      return;
    }
    setErrorMsg('');
    setStatusMsg('');
    setIsRefining(true);
    try {
      const data = await callSpeechApi({
        mode: 'refine',
        audienceType,
        recipientName,
        recipientTitle,
        duration,
        speakerName,
        speakerRole,
        primaryLanguage: activeLang,
        generateHausa: includeHausa || hausaAvailable,
        existingSpeech: source,
        refineInstruction: instruction,
      });
      if (Array.isArray(data.styles) && data.styles.length > 0) {
        setSpeechStyles(data.styles);
      }
      if (data.protocolNotes?.length) setProtocolNotes(data.protocolNotes);
      setStatusMsg('Speech refined for stronger political polish and delivery.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not refine speech right now.');
    } finally {
      setIsRefining(false);
    }
  };

  const handleActiveTextChange = (nextVal: string) => {
    setSpeechStyles((prev) =>
      prev.map((st) => {
        if (st.styleId !== activeStyleId) return st;
        return activeLang === 'ha'
          ? { ...st, hausaSpeech: nextVal }
          : { ...st, englishSpeech: nextVal };
      })
    );
  };

  const handleDownloadExcel = async () => {
    if (!activeSpeechText.trim()) return;
    const ref = generateDocRef('SEC', documentsCount + 61);
    const formalDate = new Date().toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
    await downloadLetterAsExcel({
      filename: `dzpf-speech-${activeLang}-${audienceType}-${recipientName || 'official'}`,
      logoSrc: DZPF_ASSETS.logo,
      refNumber: ref,
      dateLabel: formalDate,
      recipientName: recipientName || recipientTitle,
      recipientAddress: `${audienceType} · ${lgaFocus}`,
      subject: activeTitle,
      bodyText: activeSpeechText,
      scheduleTitle: 'Speech Delivery Details',
      scheduleRows: [
        { label: 'Audience', value: audienceType },
        { label: 'Occasion', value: occasion },
        { label: 'Language', value: activeLang === 'ha' ? 'Hausa' : 'English' },
        {
          label: 'Text Length',
          value: `${deliveryMetrics.words} words (~${deliveryMetrics.mins} min read)`,
        },
      ],
      signatories: [{ name: speakerName, role: speakerRole }],
      sheetName: activeLang === 'ha' ? 'Jawabin Hausa' : 'Official Speech',
    });
    setStatusMsg(
      'Downloaded speech as Excel (.xlsx) with DZPF logo — ready to read offline without a PDF reader.'
    );
  };

  const handleSaveVault = () => {
    if (!activeSpeechText.trim()) return;
    const ref = generateDocRef('SEC', documentsCount + 62);
    onSaveToVault({
      refNumber: ref,
      docType: 'Letter',
      language: activeLang,
      title: `${activeTitle} (${activeLang === 'ha' ? 'Hausa' : 'English'})`,
      body: activeSpeechText.trim(),
      recipient: recipientName || recipientTitle,
      createdBy: session.displayName,
      adminApproved: true,
    });
    setSaveBanner(`Saved speech to Document Vault (Ref: ${ref}).`);
  };

  const handleClear = () => {
    setSpeechStyles([
      {
        styleId: 'diplomatic',
        styleName: 'Diplomatic & Gracious',
        titleEn: '',
        titleHa: '',
        englishSpeech: '',
        hausaSpeech: '',
      },
      {
        styleId: 'policy',
        styleName: 'Persuasive Policy Advocacy',
        titleEn: '',
        titleHa: '',
        englishSpeech: '',
        hausaSpeech: '',
      },
      {
        styleId: 'grassroots',
        styleName: 'Grassroots Unity & Mobilization',
        titleEn: '',
        titleHa: '',
        englishSpeech: '',
        hausaSpeech: '',
      },
    ]);
    setProtocolNotes([]);
    setErrorMsg('');
    setStatusMsg('');
    setSaveBanner('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-[#0B5345] bg-[#EAF2EF] border border-[#0B5345]/20 px-2.5 py-1 rounded-md mb-1.5">
            <ScrollText className="w-3.5 h-3.5 text-[#D4AC0D]" />
            Admin Political &amp; Diplomatic Written Speech AI (Text Only)
          </div>
          <h2 className="text-2xl font-bold text-[#0F1E1A]">
            {language === 'ha'
              ? 'Rubutun Jawabi na AI (Turanci da Hausa)'
              : 'AI Written Speech Generator (English & Hausa)'}
          </h2>
          <p className="text-sm text-[#52635D] mt-0.5">
            Generate polished written text speeches (not audio) for State &amp; Federal Reps, Senators, Vice Chancellors, LGA Chairmen, Commissioners, Traditional Rulers, and Stakeholders — switch anytime between English and Hausa.
          </p>
        </div>

        {/* Top Language Switch Pill */}
        <div className="inline-flex items-center gap-1 p-1 bg-[#E6ECE9] rounded-lg self-start sm:self-center shrink-0">
          <button
            type="button"
            onClick={() => setActiveLang('en')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              activeLang === 'en'
                ? 'bg-[#0B5345] text-white shadow-sm'
                : 'text-[#0F1E1A]/80 hover:text-[#0F1E1A]'
            }`}
          >
            English {englishAvailable ? '✓' : ''}
          </button>
          <button
            type="button"
            onClick={() => setActiveLang('ha')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              activeLang === 'ha'
                ? 'bg-[#0B5345] text-white shadow-sm'
                : 'text-[#0F1E1A]/80 hover:text-[#0F1E1A]'
            }`}
          >
            Hausa {hausaAvailable ? '✓' : ''}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
        {/* Left Builder Panel */}
        <div className="bg-white border border-[#DCE3E0] rounded-xl p-5 space-y-4">
          <div>
            <h3 className="text-sm font-bold uppercase tracking-wide text-[#0B5345] mb-2">
              1. Select Dignitary / Political Audience
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {AUDIENCE_PRESETS.map((preset) => (
                <button
                  key={preset.type}
                  type="button"
                  onClick={() => {
                    setAudienceType(preset.type);
                    setRecipientTitle(preset.defaultTitle);
                    setOccasion(preset.defaultOccasion);
                  }}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                    audienceType === preset.type
                      ? 'bg-[#0B5345] text-white border-[#0B5345]'
                      : 'bg-[#F9FBFA] text-[#0F1E1A] border-[#DCE3E0] hover:bg-[#EAF2EF]'
                  }`}
                >
                  {language === 'ha' ? preset.labelHa : preset.labelEn}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block font-medium text-[#52635D] mb-1">Dignitary Name (Optional)</label>
              <input
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                placeholder="e.g., Hon. / Sen. / Prof. [Full Name]"
                className="w-full px-3 py-2 border border-[#DCE3E0] rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-[#52635D] mb-1">Official Title / Office</label>
              <input
                value={recipientTitle}
                onChange={(e) => setRecipientTitle(e.target.value)}
                className="w-full px-3 py-2 border border-[#DCE3E0] rounded-lg"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-medium text-[#52635D] mb-1">Occasion / Political Forum</label>
              <input
                value={occasion}
                onChange={(e) => setOccasion(e.target.value)}
                placeholder="e.g., Courtesy Visit, Zonal Summit, Constituency Dialogue"
                className="w-full px-3 py-2 border border-[#DCE3E0] rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-[#52635D] mb-1">Political Tone</label>
              <select
                value={tone}
                onChange={(e) => setTone(e.target.value as SpeechTone)}
                className="w-full px-3 py-2 border border-[#DCE3E0] rounded-lg bg-white"
              >
                <option value="Statesmanlike & Diplomatic">Statesmanlike &amp; Diplomatic</option>
                <option value="Persuasive Policy & Constituency Advocacy">
                  Persuasive Policy &amp; Advocacy
                </option>
                <option value="Grassroots Mobilization & Progressive Unity">
                  Grassroots Mobilization &amp; Unity
                </option>
                <option value="Institutional & Academic Partnership">
                  Institutional &amp; Academic Partnership
                </option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-[#52635D] mb-1">Delivery Duration</label>
              <select
                value={duration}
                onChange={(e) => setDuration(e.target.value as SpeechDuration)}
                className="w-full px-3 py-2 border border-[#DCE3E0] rounded-lg bg-white"
              >
                <option value="short">Short Remarks (~2 mins)</option>
                <option value="standard">Standard Address (~4 mins)</option>
                <option value="keynote">Full Keynote Speech (~7 mins)</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-[#52635D] mb-1">LGA / Zonal Focus</label>
              <select
                value={lgaFocus}
                onChange={(e) => setLgaFocus(e.target.value)}
                className="w-full px-3 py-2 border border-[#DCE3E0] rounded-lg bg-white"
              >
                <option value="All 12 LGAs (Daura Zone · Katsina North)">
                  All 12 LGAs (Daura Zone · Katsina North)
                </option>
                <option value="Ingawa LGA (Yandoma Ward / Kwado) & Daura Zone">
                  Ingawa LGA (Yandoma Ward / Kwado) &amp; Daura Zone
                </option>
                {DAURA_LGAS.map((l) => (
                  <option key={l.code} value={`${l.name} LGA (${l.code}) · Katsina North`}>
                    {l.name} LGA · Katsina North
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-[#52635D] mb-1">Delivering Speaker</label>
              <input
                value={speakerName}
                onChange={(e) => setSpeakerName(e.target.value)}
                className="w-full px-3 py-2 border border-[#DCE3E0] rounded-lg"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-medium text-[#52635D] mb-1">Speaker Designation</label>
              <input
                value={speakerRole}
                onChange={(e) => setSpeakerRole(e.target.value)}
                className="w-full px-3 py-2 border border-[#DCE3E0] rounded-lg"
              />
            </div>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="block font-medium text-[#52635D]">
                Key Political Points, Community Priorities &amp; Asks
                {selectedChipCount > 0 && (
                  <span className="ml-1.5 text-[11px] font-bold text-[#0B5345]">
                    ({selectedChipCount} added)
                  </span>
                )}
              </label>
              {keyPoints.trim() && (
                <button
                  type="button"
                  onClick={() => {
                    setKeyPoints('');
                    setChipFeedback('Cleared talking points.');
                  }}
                  className="text-[11px] font-semibold text-[#52635D] hover:text-[#0F1E1A] underline cursor-pointer"
                >
                  Clear points
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {TOPIC_CHIPS.map((chip) => {
                const isSelected = keyPoints.includes(chip);
                return (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => toggleTopicChip(chip)}
                    aria-pressed={isSelected}
                    className={`px-2.5 py-1.5 text-[11px] font-medium rounded border transition-colors cursor-pointer text-left ${
                      isSelected
                        ? 'bg-[#0B5345] text-white border-[#0B5345] shadow-xs'
                        : 'bg-[#F6FAF8] text-[#0B5345] border-[#0B5345]/25 hover:bg-[#EAF2EF]'
                    }`}
                  >
                    {isSelected ? '✓ ' : '+ '}
                    {chip}
                  </button>
                );
              })}
            </div>
            {chipFeedback && (
              <div className="text-[11px] font-semibold text-[#0B5345]">{chipFeedback}</div>
            )}
            <textarea
              ref={keyPointsRef}
              rows={Math.min(12, Math.max(6, keyPoints.split('\n').length + 2))}
              value={keyPoints}
              onChange={(e) => setKeyPoints(e.target.value)}
              placeholder="Tap any point above or type priorities, local needs, commendations, and specific requests..."
              className="w-full min-h-[140px] resize-y px-3 py-2 border border-[#DCE3E0] rounded-lg text-sm leading-relaxed"
            />
          </div>

          <label className="flex items-start gap-2 text-xs text-[#0F1E1A] bg-[#F6FAF8] border border-[#0B5345]/20 rounded-lg p-3 cursor-pointer">
            <input
              type="checkbox"
              checked={includeHausa}
              onChange={(e) => setIncludeHausa(e.target.checked)}
              className="mt-0.5 accent-[#0B5345]"
            />
            <span>
              <strong>Generate both English and Hausa versions together</strong> so you can switch smoothly between Hausa and English during preparation or podium delivery.
            </span>
          </label>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              disabled={isGenerating || isRefining}
              onClick={handleGenerateSpeech}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#0B5345] text-white text-sm font-semibold rounded-lg hover:bg-[#07382F] disabled:opacity-60 cursor-pointer"
            >
              {isGenerating ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4 text-[#D4AC0D]" />
              )}
              {isGenerating
                ? 'Drafting Political Speech...'
                : includeHausa
                  ? 'Generate Speech (EN + Hausa)'
                  : 'Generate Professional Speech'}
            </button>

            {(englishAvailable || hausaAvailable) && (
              <button
                type="button"
                onClick={handleClear}
                className="inline-flex items-center gap-1.5 px-3 py-2.5 border border-[#DCE3E0] text-[#52635D] text-xs font-semibold rounded-lg hover:bg-[#F4F6F5] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Clear
              </button>
            )}
          </div>

          {errorMsg && (
            <div className="text-xs bg-red-50 text-red-700 border border-red-200 rounded-lg px-3 py-2">
              {errorMsg}
            </div>
          )}
          {statusMsg && (
            <div className="flex items-start gap-2 text-xs bg-[#EAF2EF] text-[#0B5345] border border-[#0B5345]/25 rounded-lg px-3 py-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{statusMsg}</span>
            </div>
          )}
        </div>

        {/* Right Speech Delivery & Bilingual Switcher Panel */}
        <div
          className={`bg-white border border-[#DCE3E0] rounded-xl overflow-hidden shadow-sm ${
            teleprompterMode ? 'ring-2 ring-[#0B5345]' : ''
          }`}
        >
          {/* Header Bar */}
          <div className="bg-[#0B5345] text-white px-5 py-4 border-b-[3px] border-[#D4AC0D] flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#FCF6DE]/90">
                {audienceType} · {activeLang === 'ha' ? 'Rubutun Jawabi (Hausa Text)' : 'Written Speech (English Text)'}
              </div>
              <h3 className="text-base font-bold text-white mt-0.5 leading-snug">{activeTitle}</h3>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-mono bg-white/15 px-2.5 py-1 rounded text-[#FCF6DE]">
                {deliveryMetrics.words} words · ~{deliveryMetrics.mins} min read
              </span>
              <button
                type="button"
                onClick={() => setTeleprompterMode((p) => !p)}
                title="Toggle large reading mode"
                className="p-1.5 rounded bg-white/15 hover:bg-white/25 text-white cursor-pointer"
              >
                {teleprompterMode ? (
                  <Minimize2 className="w-4 h-4" />
                ) : (
                  <Maximize2 className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          {/* Statement Styles Selector Strip (3 Distinct Options) */}
          <div className="bg-[#EAF2EF] border-b border-[#DCE3E0] px-5 py-3 space-y-1.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#0B5345] flex items-center justify-between">
              <span>Select Statement / Speech Style (3 Options Available):</span>
              <span className="text-[10px] font-normal text-[#52635D]">Switch styles instantly</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {speechStyles.map((st) => (
                <button
                  key={st.styleId}
                  type="button"
                  onClick={() => setActiveStyleId(st.styleId)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    activeStyleId === st.styleId
                      ? 'bg-[#0B5345] text-white shadow-sm'
                      : 'bg-white text-[#0F1E1A] border border-[#0B5345]/30 hover:bg-[#F4F6F5]'
                  }`}
                >
                  {st.styleName}
                </button>
              ))}
            </div>
          </div>

          {/* Language Switch & Status Strip */}
          <div className="bg-[#F2F7F5] border-b border-[#DCE3E0] px-5 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Languages className="w-4 h-4 text-[#0B5345]" />
              <span className="text-xs font-semibold text-[#0F1E1A]">Speech Language:</span>
              <div className="inline-flex rounded-md border border-[#DCE3E0] bg-white p-0.5">
                <button
                  type="button"
                  onClick={() => setActiveLang('en')}
                  className={`px-2.5 py-1 text-xs font-semibold rounded cursor-pointer ${
                    activeLang === 'en'
                      ? 'bg-[#0B5345] text-white'
                      : 'text-[#52635D] hover:text-[#0F1E1A]'
                  }`}
                >
                  English
                </button>
                <button
                  type="button"
                  onClick={() => setActiveLang('ha')}
                  className={`px-2.5 py-1 text-xs font-semibold rounded cursor-pointer ${
                    activeLang === 'ha'
                      ? 'bg-[#0B5345] text-white'
                      : 'text-[#52635D] hover:text-[#0F1E1A]'
                  }`}
                >
                  Hausa
                </button>
              </div>
              {hausaAvailable && (
                <span className="text-[11px] font-semibold text-[#0B5345] bg-[#EAF2EF] border border-[#0B5345]/20 px-2 py-0.5 rounded">
                  Hausa Ready
                </span>
              )}
            </div>

            {!hausaAvailable && englishAvailable && (
              <button
                type="button"
                disabled={isRefining}
                onClick={handleTranslateToHausa}
                className="inline-flex items-center gap-1.5 px-3 py-1 bg-[#D4AC0D] text-[#0F1E1A] text-xs font-bold rounded-md hover:bg-[#c39d09] disabled:opacity-60 cursor-pointer"
              >
                {isRefining ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Languages className="w-3.5 h-3.5" />
                )}
                Generate Hausa Version
              </button>
            )}
          </div>

          <div className="p-5 space-y-4">
            {activeLang === 'ha' && !hausaAvailable && (
              <div className="bg-[#FCF6DE] border border-[#D4AC0D]/50 rounded-lg p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#0F1E1A]">
                <span>
                  {englishAvailable
                    ? 'Hausa version is not generated yet for this speech. Tap below to translate it into formal Katsina/Daura Hausa.'
                    : 'No Hausa speech drafted yet. Click "Generate Speech (EN + Hausa)" on the left or write directly below.'}
                </span>
                {englishAvailable && (
                  <button
                    type="button"
                    disabled={isRefining}
                    onClick={handleTranslateToHausa}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0B5345] text-white text-xs font-semibold rounded-lg hover:bg-[#07382F] cursor-pointer"
                  >
                    {isRefining ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Languages className="w-3.5 h-3.5" />
                    )}
                    Translate to Hausa
                  </button>
                )}
              </div>
            )}

            <textarea
              rows={teleprompterMode ? 18 : 13}
              value={activeSpeechText}
              onChange={(e) => handleActiveTextChange(e.target.value)}
              placeholder={
                activeLang === 'ha'
                  ? 'Jawabin Hausa zai bayyana a nan bayan an danna Generate Speech (EN + Hausa)...'
                  : 'Your statesmanlike speech will appear here — complete with proper Nigerian political protocol, clear policy points, and podium-ready closing.'
              }
              className={`w-full resize-y px-4 py-3 border border-[#DCE3E0] rounded-lg leading-relaxed text-[#0F1E1A] ${
                teleprompterMode ? 'text-base sm:text-lg leading-8 font-serif' : 'text-sm'
              }`}
            />

            {/* Quick AI Polish Toolbar */}
            {activeSpeechText.trim() && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="text-[11px] font-semibold text-[#52635D] mr-1">
                  Polish with AI:
                </span>
                {[
                  { label: 'More Diplomatic', instr: 'Make the tone even more diplomatic, gracious, and protocol-conscious' },
                  { label: 'Stronger Advocacy', instr: 'Sharpen the persuasive political case and call to action for Katsina North development' },
                  { label: 'Shorter (~2 min)', instr: 'Tighten into a crisp 2-minute podium address while preserving all names and key asks' },
                ].map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    disabled={isRefining || isGenerating}
                    onClick={() => handleRefineSpeech(opt.instr)}
                    className="px-2.5 py-1 text-[11px] font-semibold text-[#0B5345] bg-[#EAF2EF] border border-[#0B5345]/20 rounded-md hover:bg-[#d7e8e1] disabled:opacity-50 cursor-pointer"
                  >
                    {opt.label}
                  </button>
                ))}
                {englishAvailable && (
                  <button
                    type="button"
                    disabled={isRefining || isGenerating}
                    onClick={handleTranslateToHausa}
                    className="px-2.5 py-1 text-[11px] font-semibold text-[#0F1E1A] bg-[#FCF6DE] border border-[#D4AC0D]/40 rounded-md hover:bg-[#f6ebc1] disabled:opacity-50 cursor-pointer"
                  >
                    Refresh Hausa Version
                  </button>
                )}
              </div>
            )}

            {/* Protocol Reminders */}
            {protocolNotes.length > 0 && (
              <div className="bg-[#F6FAF8] border border-[#DCE3E0] rounded-lg p-3 space-y-1">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#0B5345]">
                  <BookOpenCheck className="w-3.5 h-3.5" />
                  Political Protocol &amp; Delivery Notes
                </div>
                <ul className="list-disc pl-5 text-xs text-[#52635D] space-y-0.5">
                  {protocolNotes.map((note, idx) => (
                    <li key={idx}>{note}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Export & Vault Actions */}
            <div className="flex flex-wrap gap-2 pt-2 border-t border-[#DCE3E0]">
              <button
                type="button"
                disabled={!activeSpeechText.trim()}
                onClick={handleDownloadExcel}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0B5345] text-white text-xs font-semibold rounded-lg hover:bg-[#07382F] disabled:opacity-40 cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Download Excel (.xlsx)
              </button>
              <button
                type="button"
                disabled={!activeSpeechText.trim()}
                onClick={async () => {
                  const ok = await copyTextSafely(activeSpeechText);
                  setStatusMsg(
                    ok
                      ? `Copied ${activeLang === 'ha' ? 'Hausa' : 'English'} speech!`
                      : 'Could not copy automatically — please copy from the text box.'
                  );
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#DCE3E0] bg-white text-[#0F1E1A] text-xs font-semibold rounded-lg hover:bg-[#F4F6F5] disabled:opacity-40 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                Copy Speech
              </button>
              <button
                type="button"
                disabled={!activeSpeechText.trim()}
                onClick={handleSaveVault}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#0B5345] text-[#0B5345] text-xs font-semibold rounded-lg hover:bg-[#EAF2EF] disabled:opacity-40 cursor-pointer"
              >
                <FolderPlus className="w-3.5 h-3.5" />
                Save to Document Vault
              </button>
            </div>

            {saveBanner && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-[#EAF2EF] text-[#0B5345] border border-[#0B5345]/30 rounded-lg px-3 py-2">
                <span className="font-semibold">{saveBanner}</span>
                {onOpenSavedVault && (
                  <button
                    type="button"
                    onClick={onOpenSavedVault}
                    className="font-bold underline underline-offset-2 cursor-pointer"
                  >
                    View in Document Vault →
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

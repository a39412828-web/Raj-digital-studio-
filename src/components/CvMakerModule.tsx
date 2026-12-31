import React, { useRef } from 'react';
import { jsPDF } from 'jspdf';
import { Upload, Plus, Trash2, Printer, FileDown } from 'lucide-react';
import { CvState } from '../types/studio';
import { readFileAsDataUrl } from '../utils/imageEngine';

interface CvMakerModuleProps {
  state: CvState;
  onChange: (next: CvState) => void;
}

export const CvMakerModule: React.FC<CvMakerModuleProps> = ({ state, onChange }) => {
  const photoRef = useRef<HTMLInputElement | null>(null);

  const handleExportPdf = () => {
    const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const left = 18;
    const right = 192;
    let y = 20;

    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(22);
    pdf.setTextColor(24, 24, 27);
    pdf.text(state.fullName, left, y);
    y += 7;
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(11);
    pdf.setTextColor(80, 80, 90);
    pdf.text(state.headline, left, y);
    y += 6;
    pdf.setFontSize(9.5);
    pdf.text(`${state.phone}  |  ${state.email}  |  ${state.location}`, left, y);
    y += 4;
    pdf.setDrawColor(217, 119, 6);
    pdf.setLineWidth(0.7);
    pdf.line(left, y, right, y);
    y += 9;

    const sectionTitle = (title: string) => {
      if (y > 265) {
        pdf.addPage();
        y = 18;
      }
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(11);
      pdf.setTextColor(24, 24, 27);
      pdf.text(title.toUpperCase(), left, y);
      y += 2;
      pdf.setDrawColor(228, 228, 231);
      pdf.setLineWidth(0.3);
      pdf.line(left, y, right, y);
      y += 5;
    };

    sectionTitle('Career Objective');
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(9.5);
    pdf.setTextColor(45, 45, 50);
    const objLines = pdf.splitTextToSize(state.objective, right - left);
    pdf.text(objLines, left, y);
    y += objLines.length * 4.8 + 5;

    sectionTitle('Work Experience');
    state.experience.forEach((ex) => {
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(10);
      pdf.text(`${ex.role} — ${ex.company}`, left, y);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(9);
      pdf.text(ex.period, right, y, { align: 'right' });
      y += 4.8;
      const lines = pdf.splitTextToSize(ex.summary, right - left);
      pdf.text(lines, left, y);
      y += lines.length * 4.4 + 4;
    });

    sectionTitle('Education');
    state.education.forEach((ed) => {
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(10);
      pdf.text(ed.degree, left, y);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(9);
      pdf.text(ed.year, right, y, { align: 'right' });
      y += 4.6;
      pdf.text(`${ed.institution}  ${ed.score ? `· ${ed.score}` : ''}`, left, y);
      y += 6;
    });

    sectionTitle('Skills & Languages');
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(9.5);
    pdf.text(`Skills: ${state.skills.join(', ')}`, left, y);
    y += 5;
    if (state.languages) {
      pdf.text(`Languages: ${state.languages}`, left, y);
      y += 7;
    }

    state.customSections.forEach((cs) => {
      sectionTitle(cs.title);
      const lines = pdf.splitTextToSize(cs.content, right - left);
      pdf.text(lines, left, y);
      y += lines.length * 4.5 + 5;
    });

    pdf.save(`cv_${state.fullName.replace(/[^a-z0-9]/gi, '_').toLowerCase()}.pdf`);
  };

  return (
    <div className="h-full flex flex-col xl:flex-row overflow-hidden bg-[#141416]">
      <input
        ref={photoRef}
        type="file"
        accept="image/*"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          onChange({ ...state, photoDataUrl: await readFileAsDataUrl(f) });
          e.target.value = '';
        }}
        className="hidden"
      />

      {/* Left Editor */}
      <div className="no-print w-full xl:w-[350px] shrink-0 bg-[#1e1e22] border-b xl:border-b-0 xl:border-r border-[#303038] overflow-y-auto studio-scroll p-3.5 space-y-3 text-[12px]">
        <div className="grid grid-cols-3 gap-1">
          {(['executive', 'classic', 'compact'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => onChange({ ...state, template: t })}
              className={`py-1.5 rounded text-[11px] capitalize ${
                state.template === t
                  ? 'bg-amber-500 text-zinc-950 font-semibold'
                  : 'bg-[#2a2a31] text-zinc-300'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => photoRef.current?.click()}
            className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded bg-[#2d2d35] hover:bg-[#3a3a44] border border-[#42424d] text-zinc-100"
          >
            <Upload className="w-3.5 h-3.5 text-amber-400" /> Upload Photo
          </button>
          <input
            type="color"
            value={state.accentColor}
            onChange={(e) => onChange({ ...state, accentColor: e.target.value })}
            className="w-9 h-8 rounded bg-[#2a2a31] border border-[#42424d] p-0.5"
            title="Accent Color"
          />
          <select
            value={state.fontFamily}
            onChange={(e) => onChange({ ...state, fontFamily: e.target.value as CvState['fontFamily'] })}
            className="rounded bg-[#2a2a31] border border-[#42424d] px-1.5 py-1.5 text-[11px] text-zinc-100"
          >
            <option value="Plus Jakarta Sans">Jakarta</option>
            <option value="DM Sans">DM Sans</option>
            <option value="Georgia">Georgia</option>
          </select>
        </div>

        <div className="space-y-1.5 border-t border-[#32323a] pt-2">
          <div className="text-[11px] font-semibold text-amber-400">Personal Info</div>
          <Field label="Full Name" value={state.fullName} onChange={(v) => onChange({ ...state, fullName: v })} />
          <Field label="Headline / Role" value={state.headline} onChange={(v) => onChange({ ...state, headline: v })} />
          <div className="grid grid-cols-2 gap-1.5">
            <Field label="Phone" value={state.phone} onChange={(v) => onChange({ ...state, phone: v })} />
            <Field label="Location" value={state.location} onChange={(v) => onChange({ ...state, location: v })} />
          </div>
          <Field label="Email" value={state.email} onChange={(v) => onChange({ ...state, email: v })} />
          <label className="block space-y-0.5">
            <span className="text-[10px] text-zinc-400">Objective</span>
            <textarea
              rows={3}
              value={state.objective}
              onChange={(e) => onChange({ ...state, objective: e.target.value })}
              className="w-full rounded bg-[#2a2a31] border border-[#3d3d46] px-2 py-1 text-[12px] text-zinc-100 focus:border-amber-500 focus:outline-none"
            />
          </label>
        </div>

        <div className="space-y-2 border-t border-[#32323a] pt-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-amber-400">Work Experience</span>
            <button
              type="button"
              onClick={() =>
                onChange({
                  ...state,
                  experience: [
                    ...state.experience,
                    { id: `ex_${Date.now()}`, role: 'Role', company: 'Company', period: '2024 – Present', summary: 'Key work done.' },
                  ],
                })
              }
              className="p-1 rounded bg-[#2d2d35] text-amber-400"
            >
              <Plus className="w-3 h-3" />
            </button>
          </div>
          {state.experience.map((ex) => (
            <div key={ex.id} className="rounded bg-[#26262c] p-2 space-y-1">
              <div className="flex justify-between gap-1">
                <input
                  value={ex.role}
                  onChange={(e) =>
                    onChange({
                      ...state,
                      experience: state.experience.map((x) => (x.id === ex.id ? { ...x, role: e.target.value } : x)),
                    })
                  }
                  className="flex-1 bg-[#1e1e22] rounded px-1.5 py-0.5 text-[11px]"
                />
                <button
                  type="button"
                  onClick={() => onChange({ ...state, experience: state.experience.filter((x) => x.id !== ex.id) })}
                  className="text-zinc-500 hover:text-red-300"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1">
                <input
                  value={ex.company}
                  onChange={(e) =>
                    onChange({
                      ...state,
                      experience: state.experience.map((x) => (x.id === ex.id ? { ...x, company: e.target.value } : x)),
                    })
                  }
                  className="bg-[#1e1e22] rounded px-1.5 py-0.5 text-[11px]"
                />
                <input
                  value={ex.period}
                  onChange={(e) =>
                    onChange({
                      ...state,
                      experience: state.experience.map((x) => (x.id === ex.id ? { ...x, period: e.target.value } : x)),
                    })
                  }
                  className="bg-[#1e1e22] rounded px-1.5 py-0.5 text-[11px] font-mono"
                />
              </div>
              <textarea
                rows={2}
                value={ex.summary}
                onChange={(e) =>
                  onChange({
                    ...state,
                    experience: state.experience.map((x) => (x.id === ex.id ? { ...x, summary: e.target.value } : x)),
                  })
                }
                className="w-full bg-[#1e1e22] rounded px-1.5 py-0.5 text-[11px]"
              />
            </div>
          ))}
        </div>

        <div className="space-y-2 border-t border-[#32323a] pt-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-amber-400">Education</span>
            <button
              type="button"
              onClick={() =>
                onChange({
                  ...state,
                  education: [
                    ...state.education,
                    { id: `ed_${Date.now()}`, degree: 'Degree', institution: 'Institution', year: '2024', score: '80%' },
                  ],
                })
              }
              className="p-1 rounded bg-[#2d2d35] text-amber-400"
            >
              <Plus className="w-3 h-3" />
            </button>
          </div>
          {state.education.map((ed) => (
            <div key={ed.id} className="rounded bg-[#26262c] p-2 space-y-1">
              <div className="flex justify-between gap-1">
                <input
                  value={ed.degree}
                  onChange={(e) =>
                    onChange({
                      ...state,
                      education: state.education.map((x) => (x.id === ed.id ? { ...x, degree: e.target.value } : x)),
                    })
                  }
                  className="flex-1 bg-[#1e1e22] rounded px-1.5 py-0.5 text-[11px]"
                />
                <button
                  type="button"
                  onClick={() => onChange({ ...state, education: state.education.filter((x) => x.id !== ed.id) })}
                  className="text-zinc-500 hover:text-red-300"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
              <input
                value={ed.institution}
                onChange={(e) =>
                  onChange({
                    ...state,
                    education: state.education.map((x) => (x.id === ed.id ? { ...x, institution: e.target.value } : x)),
                  })
                }
                className="w-full bg-[#1e1e22] rounded px-1.5 py-0.5 text-[11px]"
              />
              <div className="grid grid-cols-2 gap-1">
                <input
                  value={ed.year}
                  onChange={(e) =>
                    onChange({
                      ...state,
                      education: state.education.map((x) => (x.id === ed.id ? { ...x, year: e.target.value } : x)),
                    })
                  }
                  className="bg-[#1e1e22] rounded px-1.5 py-0.5 text-[11px] font-mono"
                />
                <input
                  value={ed.score}
                  onChange={(e) =>
                    onChange({
                      ...state,
                      education: state.education.map((x) => (x.id === ed.id ? { ...x, score: e.target.value } : x)),
                    })
                  }
                  className="bg-[#1e1e22] rounded px-1.5 py-0.5 text-[11px] font-mono"
                />
              </div>
            </div>
          ))}
        </div>

        <div className="space-y-1.5 border-t border-[#32323a] pt-2">
          <Field
            label="Skills (comma-separated)"
            value={state.skills.join(', ')}
            onChange={(v) =>
              onChange({
                ...state,
                skills: v
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean),
              })
            }
          />
          <Field label="Languages" value={state.languages} onChange={(v) => onChange({ ...state, languages: v })} />
        </div>

        <div className="space-y-2 border-t border-[#32323a] pt-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-amber-400">Custom Sections</span>
            <button
              type="button"
              onClick={() =>
                onChange({
                  ...state,
                  customSections: [
                    ...state.customSections,
                    { id: `cs_${Date.now()}`, title: 'Certifications', content: 'Add certificate details.' },
                  ],
                })
              }
              className="p-1 rounded bg-[#2d2d35] text-amber-400"
            >
              <Plus className="w-3 h-3" />
            </button>
          </div>
          {state.customSections.map((cs) => (
            <div key={cs.id} className="rounded bg-[#26262c] p-2 space-y-1">
              <div className="flex justify-between gap-1">
                <input
                  value={cs.title}
                  onChange={(e) =>
                    onChange({
                      ...state,
                      customSections: state.customSections.map((x) =>
                        x.id === cs.id ? { ...x, title: e.target.value } : x
                      ),
                    })
                  }
                  className="flex-1 bg-[#1e1e22] rounded px-1.5 py-0.5 text-[11px]"
                />
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...state,
                      customSections: state.customSections.filter((x) => x.id !== cs.id),
                    })
                  }
                  className="text-zinc-500 hover:text-red-300"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
              <textarea
                rows={2}
                value={cs.content}
                onChange={(e) =>
                  onChange({
                    ...state,
                    customSections: state.customSections.map((x) =>
                      x.id === cs.id ? { ...x, content: e.target.value } : x
                    ),
                  })
                }
                className="w-full bg-[#1e1e22] rounded px-1.5 py-0.5 text-[11px]"
              />
            </div>
          ))}
        </div>
      </div>

      {/* Right Preview */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <div className="no-print px-4 py-2 bg-[#1c1c20] border-b border-[#2e2e36] flex items-center justify-between gap-2">
          <span className="text-[12px] text-zinc-300 font-medium">A4 Resume Preview</span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleExportPdf}
              className="flex items-center gap-1 px-3 py-1 rounded bg-amber-500 hover:bg-amber-400 text-zinc-950 text-[12px] font-semibold"
            >
              <FileDown className="w-3.5 h-3.5" /> Export PDF
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="flex items-center gap-1 px-2.5 py-1 rounded bg-[#2d2d35] hover:bg-[#3a3a44] text-[12px] text-zinc-100"
            >
              <Printer className="w-3.5 h-3.5" /> Print
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto studio-scroll p-6 flex justify-center">
          <div
            className="print-only-area bg-white text-zinc-900 shadow-2xl w-full max-w-[740px] min-h-[960px] rounded-sm overflow-hidden border border-zinc-300"
            style={{ fontFamily: `"${state.fontFamily}", sans-serif` }}
          >
            {/* Header */}
            <div
              className={`px-8 py-6 flex items-center justify-between gap-6 ${
                state.template === 'executive' ? 'bg-zinc-900 text-white' : 'bg-white border-b-2'
              }`}
              style={{ borderColor: state.accentColor }}
            >
              <div>
                <h1 className="text-3xl font-bold tracking-tight">{state.fullName}</h1>
                <p
                  className="text-sm font-medium mt-1"
                  style={{ color: state.template === 'executive' ? '#fbbf24' : state.accentColor }}
                >
                  {state.headline}
                </p>
                <div className="text-xs opacity-80 mt-2 flex flex-wrap gap-3">
                  <span>{state.phone}</span>
                  <span>·</span>
                  <span>{state.email}</span>
                  <span>·</span>
                  <span>{state.location}</span>
                </div>
              </div>
              {state.photoDataUrl && (
                <img
                  src={state.photoDataUrl}
                  alt={state.fullName}
                  referrerPolicy="no-referrer"
                  className="w-24 h-28 object-cover rounded border-2 shrink-0 bg-zinc-200"
                  style={{ borderColor: state.accentColor }}
                />
              )}
            </div>

            {/* Body */}
            <div className={`px-8 py-6 ${state.template === 'compact' ? 'space-y-4 text-xs' : 'space-y-6 text-sm'}`}>
              <section>
                <h2
                  className="text-xs font-bold uppercase tracking-wider pb-1 border-b mb-2"
                  style={{ color: state.accentColor, borderColor: '#e4e4e7' }}
                >
                  Career Objective
                </h2>
                <p className="text-zinc-700 leading-relaxed">{state.objective}</p>
              </section>

              <section>
                <h2
                  className="text-xs font-bold uppercase tracking-wider pb-1 border-b mb-3"
                  style={{ color: state.accentColor, borderColor: '#e4e4e7' }}
                >
                  Work Experience
                </h2>
                <div className="space-y-3.5">
                  {state.experience.map((ex) => (
                    <div key={ex.id}>
                      <div className="flex justify-between gap-2">
                        <div className="font-bold text-zinc-900">
                          {ex.role} <span className="font-normal text-zinc-600">— {ex.company}</span>
                        </div>
                        <div className="text-xs font-mono text-zinc-500 shrink-0">{ex.period}</div>
                      </div>
                      <p className="text-zinc-700 mt-1 leading-relaxed">{ex.summary}</p>
                    </div>
                  ))}
                </div>
              </section>

              <section>
                <h2
                  className="text-xs font-bold uppercase tracking-wider pb-1 border-b mb-3"
                  style={{ color: state.accentColor, borderColor: '#e4e4e7' }}
                >
                  Education
                </h2>
                <div className="space-y-2.5">
                  {state.education.map((ed) => (
                    <div key={ed.id} className="flex justify-between gap-2">
                      <div>
                        <div className="font-semibold text-zinc-900">{ed.degree}</div>
                        <div className="text-zinc-600">
                          {ed.institution} {ed.score ? `· ${ed.score}` : ''}
                        </div>
                      </div>
                      <div className="text-xs font-mono text-zinc-500 shrink-0">{ed.year}</div>
                    </div>
                  ))}
                </div>
              </section>

              <section>
                <h2
                  className="text-xs font-bold uppercase tracking-wider pb-1 border-b mb-2"
                  style={{ color: state.accentColor, borderColor: '#e4e4e7' }}
                >
                  Skills & Languages
                </h2>
                <p className="text-zinc-700">{state.skills.join(' · ')}</p>
                {state.languages && (
                  <p className="text-zinc-600 mt-1">Languages: {state.languages}</p>
                )}
              </section>

              {state.customSections.map((cs) => (
                <section key={cs.id}>
                  <h2
                    className="text-xs font-bold uppercase tracking-wider pb-1 border-b mb-2"
                    style={{ color: state.accentColor, borderColor: '#e4e4e7' }}
                  >
                    {cs.title}
                  </h2>
                  <p className="text-zinc-700 whitespace-pre-line leading-relaxed">{cs.content}</p>
                </section>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

const Field: React.FC<{ label: string; value: string; onChange: (v: string) => void }> = ({
  label,
  value,
  onChange,
}) => (
  <label className="block space-y-0.5">
    <span className="text-[10px] text-zinc-400">{label}</span>
    <input
      type="text"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="w-full rounded bg-[#2a2a31] border border-[#3d3d46] px-2 py-1 text-[12px] text-zinc-100 focus:border-amber-500 focus:outline-none"
    />
  </label>
);

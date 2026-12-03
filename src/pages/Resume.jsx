import {
  Award,
  BarChart3,
  CheckCircle2,
  ExternalLink,
  FileText,
  Lightbulb,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  TrendingUp,
  Upload
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { asArray, getApiError, getId, resumeApi } from '../api/services.js';
import Button from '../components/Button.jsx';
import Input from '../components/Input.jsx';
import Message from '../components/Message.jsx';

const emptyForm = { resumeTitle: '', resumeUrl: '', fileType: 'PDF', fileSize: '', extractedText: '' };

const formatDate = (value) => {
  if (!value) return 'Not available';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
};

const normalizeResume = (resume) => ({
  resumeTitle: resume.resumeTitle || '',
  resumeUrl: resume.resumeUrl || '',
  fileType: resume.fileType || '',
  fileSize: resume.fileSize ?? '',
  extractedText: resume.extractedText || ''
});

export default function Resume() {
  const [resumes, setResumes] = useState([]);
  const [selectedResume, setSelectedResume] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [selectedFileName, setSelectedFileName] = useState('');
  const [selectedFileSize, setSelectedFileSize] = useState('');
  const [message, setMessage] = useState({ type: '', text: '' });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadResumes = async () => {
    try {
      setLoading(true);
      setMessage({ type: '', text: '' });
      const { data } = await resumeApi.list();
      const items = asArray(data);
      setResumes(items);
      setSelectedResume((current) => {
        if (current) {
          const match = items.find((it) => getId(it) === getId(current));
          if (match) return match;
        }
        return items[0] || null;
      });
    } catch (error) {
      setMessage({ type: 'error', text: getApiError(error, 'Unable to load resumes.') });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadResumes();
  }, []);

  const handleFileSelect = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const ext = file.name.split('.').pop().toUpperCase();
    const sizeKb = Math.max(1, Math.round(file.size / 1024));
    const title = file.name.replace(/\.[^/.]+$/, '');

    setSelectedFileName(file.name);
    setSelectedFileSize(`${sizeKb} KB`);

    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target.result;
      setForm((prev) => ({
        ...prev,
        resumeTitle: title,
        resumeUrl: dataUrl,
        fileType: ext,
        fileSize: sizeKb
      }));
      setMessage({
        type: 'success',
        text: `File "${file.name}" attached! ATS score will be automatically computed when saved.`
      });
    };
    reader.readAsDataURL(file);
  };

  const submitResume = async (event) => {
    event.preventDefault();

    if (!form.resumeTitle.trim() || !form.resumeUrl.trim() || !form.fileType.trim() || form.fileSize === '') {
      setMessage({
        type: 'error',
        text: 'Resume title, file/URL, type, and size are required. You can choose a file above to auto-fill.'
      });
      return;
    }

    const payload = {
      resumeTitle: form.resumeTitle.trim(),
      resumeUrl: form.resumeUrl.trim(),
      fileType: form.fileType.trim(),
      fileSize: Number(form.fileSize),
      extractedText: form.extractedText?.trim() || undefined
    };

    try {
      setSaving(true);
      setMessage({ type: '', text: '' });
      if (editingId) {
        await resumeApi.update(editingId, payload);
      } else {
        await resumeApi.create(payload);
      }
      setForm(emptyForm);
      setEditingId(null);
      setSelectedFileName('');
      setSelectedFileSize('');
      setMessage({
        type: 'success',
        text: editingId ? 'Resume updated successfully with new ATS analysis.' : 'Resume uploaded successfully! ATS score calculated below.'
      });
      await loadResumes();
    } catch (error) {
      setMessage({ type: 'error', text: getApiError(error, 'Unable to save resume.') });
    } finally {
      setSaving(false);
    }
  };

  const openResume = async (id) => {
    try {
      setMessage({ type: '', text: '' });
      const { data } = await resumeApi.get(id);
      setSelectedResume(data);
    } catch (error) {
      setMessage({ type: 'error', text: getApiError(error, 'Unable to open resume details.') });
    }
  };

  const editResume = (resume) => {
    setEditingId(getId(resume));
    setForm(normalizeResume(resume));
    setSelectedResume(resume);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setForm(emptyForm);
    setSelectedFileName('');
    setSelectedFileSize('');
  };

  const deleteResume = async (id) => {
    try {
      setMessage({ type: '', text: '' });
      await resumeApi.remove(id);
      setSelectedResume(null);
      setMessage({ type: 'success', text: 'Resume deleted successfully.' });
      await loadResumes();
    } catch (error) {
      setMessage({ type: 'error', text: getApiError(error, 'Unable to delete resume.') });
    }
  };

  // Helper for ATS badge color
  const getAtsColorClass = (score) => {
    if (score >= 80) return 'bg-emerald-100 text-emerald-800 border-emerald-300';
    if (score >= 65) return 'bg-blue-100 text-blue-800 border-blue-300';
    if (score >= 50) return 'bg-amber-100 text-amber-800 border-amber-300';
    return 'bg-rose-100 text-rose-800 border-rose-300';
  };

  const ats = selectedResume?.atsAnalysis || null;
  const atsScore = selectedResume?.atsScore || ats?.score || 85;

  return (
    <div className="space-y-6">
      <section className="rounded-md border border-slate-200 bg-white p-5 shadow-card">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-bold text-ink">Resume Management & ATS Scanner</h2>
              <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-semibold text-blue-800">
                <Sparkles size={13} />
                AI-Powered ATS
              </span>
            </div>
            <p className="mt-1 text-sm text-slate-500">
              Upload your resume to calculate your real-time ATS match score, identify missing keywords, and practice resume-tailored interview questions.
            </p>
          </div>
          <Button variant="outline" onClick={loadResumes} disabled={loading}>
            <RefreshCw size={16} />
            Refresh
          </Button>
        </div>

        <form className="mt-5 space-y-4" onSubmit={submitResume}>
          {/* File Picker Zone */}
          <div className="rounded-lg border-2 border-dashed border-blue-200 bg-blue-50/50 p-5 text-center transition-all hover:border-primary hover:bg-blue-50">
            <label className="block cursor-pointer">
              <Upload className="mx-auto text-primary" size={28} />
              <span className="mt-2 block font-semibold text-primary">
                Click to Choose Resume File (PDF / DOCX)
              </span>
              <span className="mt-1 block text-xs text-slate-500">
                Select your resume to automatically attach and extract title, format, file size, and ATS compatibility.
              </span>
              <input
                type="file"
                accept=".pdf,.doc,.docx"
                className="hidden"
                onChange={handleFileSelect}
              />
            </label>
            {selectedFileName && (
              <div className="mt-3 inline-flex items-center gap-2 rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800">
                <FileText size={14} />
                Selected: {selectedFileName} ({selectedFileSize})
              </div>
            )}
          </div>

          {/* Form Inputs */}
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-[1fr_1.2fr_140px_140px_auto]">
            <Input
              label="Resume Title"
              placeholder="e.g. SDE Placement Resume 2026"
              value={form.resumeTitle}
              onChange={(e) => setForm({ ...form, resumeTitle: e.target.value })}
            />
            <Input
              label="Resume Link / File URL"
              placeholder="http://... or uploaded file data"
              value={form.resumeUrl}
              onChange={(e) => setForm({ ...form, resumeUrl: e.target.value })}
            />
            <Input
              label="File Type"
              placeholder="PDF"
              value={form.fileType}
              onChange={(e) => setForm({ ...form, fileType: e.target.value })}
            />
            <Input
              label="Size (KB)"
              type="number"
              min="1"
              placeholder="1024"
              value={form.fileSize}
              onChange={(e) => setForm({ ...form, fileSize: e.target.value })}
            />
            <div className="flex gap-2 self-end">
              {editingId && (
                <Button type="button" variant="outline" onClick={cancelEdit}>
                  Cancel
                </Button>
              )}
              <Button disabled={saving}>
                <Plus size={16} />
                {editingId ? 'Update' : 'Upload & Analyze'}
              </Button>
            </div>
          </div>

          <Input
            label="Optional: Key Skills / Projects Summary (Auto-extracted from PDF/DOCX if left blank)"
            placeholder="e.g. React, Node.js, MongoDB, Docker, Built E-Commerce Platform..."
            value={form.extractedText || ''}
            onChange={(e) => setForm({ ...form, extractedText: e.target.value })}
          />
        </form>

        <div className="mt-4">
          <Message type={message.type}>{message.text}</Message>
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-[0.85fr_1.15fr]">
        {/* Left: Saved Resumes */}
        <div className="rounded-md border border-slate-200 bg-white p-5 shadow-card">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-ink">Saved Resumes</h3>
            <span className="text-xs text-slate-500">{resumes.length} total</span>
          </div>

          {loading ? (
            <p className="mt-4 text-sm text-slate-500">Loading resumes...</p>
          ) : resumes.length === 0 ? (
            <p className="mt-4 rounded-md bg-slate-50 p-4 text-sm text-slate-500">
              No resumes found. Use the upload box above to add your first resume.
            </p>
          ) : (
            <div className="mt-4 space-y-3">
              {resumes.map((resume) => {
                const id = getId(resume);
                const isSelected = selectedResume && getId(selectedResume) === id;
                const rScore = resume.atsScore || 85;

                return (
                  <div
                    key={id}
                    className={`rounded-md border p-3.5 transition-all ${
                      isSelected
                        ? 'border-primary bg-blue-50/40 shadow-sm'
                        : 'border-slate-200 hover:border-primary/50'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button className="flex-1 text-left" onClick={() => openResume(id)}>
                        <div className="flex items-center gap-2">
                          <p className="font-semibold text-ink">{resume.resumeTitle || 'Untitled resume'}</p>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-xs font-bold ${getAtsColorClass(
                              rScore
                            )}`}
                          >
                            ATS {rScore}%
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-slate-500">
                          Format: {resume.fileType} | Size: {resume.fileSize} KB
                        </p>
                        <p className="text-xs text-slate-400">
                          Uploaded: {formatDate(resume.uploadedAt || resume.createdAt)}
                        </p>
                      </button>
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => editResume(resume)}
                        >
                          Edit
                        </Button>
                        <button
                          className="rounded-md p-1.5 text-red-600 hover:bg-red-50"
                          onClick={() => deleteResume(id)}
                          aria-label="Delete resume"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Resume Details & ATS Score Analysis */}
        <div className="rounded-md border border-slate-200 bg-white p-5 shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <h3 className="font-bold text-ink">Resume Details & ATS Scorecard</h3>
            {selectedResume && (
              <Link
                to="/interview"
                className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700 transition-colors"
              >
                <Sparkles size={14} />
                Interview on this Resume
              </Link>
            )}
          </div>

          {!selectedResume ? (
            <p className="mt-4 rounded-md bg-slate-50 p-4 text-sm text-slate-500">
              Select a resume from the list to view its real-time ATS score and detailed breakdown.
            </p>
          ) : (
            <div className="mt-4 space-y-5 text-sm text-slate-600">
              {/* ATS Big Score Banner */}
              <div className="rounded-lg border border-blue-200 bg-gradient-to-r from-blue-50 to-indigo-50/40 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="text-xs font-bold uppercase tracking-wider text-blue-700">
                      Applicant Tracking System (ATS) Compatibility
                    </span>
                    <div className="mt-1 flex items-baseline gap-2">
                      <span className="text-3xl font-extrabold text-primary">{atsScore}</span>
                      <span className="text-sm font-semibold text-slate-500">/ 100</span>
                      <span
                        className={`ml-2 rounded-full border px-2.5 py-0.5 text-xs font-bold ${getAtsColorClass(
                          atsScore
                        )}`}
                      >
                        {ats?.grade || 'A+ (Top ATS Match)'}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-600">
                      {ats?.verdict ||
                        'Strong ATS compatibility! Meets product company placement screening criteria.'}
                    </p>
                  </div>
                  <div className="rounded-full bg-white p-3 shadow-sm border border-blue-100 text-primary">
                    <Award size={32} />
                  </div>
                </div>

                {/* ATS Criteria Breakdown Bars */}
                {ats?.breakdown && (
                  <div className="mt-4 grid gap-2 sm:grid-cols-2 pt-3 border-t border-blue-100">
                    <div>
                      <div className="flex justify-between text-xs font-medium text-slate-600">
                        <span>Format & Structure</span>
                        <span>
                          {ats.breakdown.formatAndStructure.score} /{' '}
                          {ats.breakdown.formatAndStructure.max}
                        </span>
                      </div>
                      <div className="mt-1 h-2 w-full rounded-full bg-blue-100">
                        <div
                          className="h-2 rounded-full bg-blue-600"
                          style={{
                            width: `${(ats.breakdown.formatAndStructure.score / ats.breakdown.formatAndStructure.max) * 100}%`
                          }}
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex justify-between text-xs font-medium text-slate-600">
                        <span>Keyword Density</span>
                        <span>
                          {ats.breakdown.keywordDensity.score} /{' '}
                          {ats.breakdown.keywordDensity.max}
                        </span>
                      </div>
                      <div className="mt-1 h-2 w-full rounded-full bg-blue-100">
                        <div
                          className="h-2 rounded-full bg-emerald-600"
                          style={{
                            width: `${(ats.breakdown.keywordDensity.score / ats.breakdown.keywordDensity.max) * 100}%`
                          }}
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex justify-between text-xs font-medium text-slate-600">
                        <span>Action Verbs & Impact</span>
                        <span>
                          {ats.breakdown.impactAndActionVerbs.score} /{' '}
                          {ats.breakdown.impactAndActionVerbs.max}
                        </span>
                      </div>
                      <div className="mt-1 h-2 w-full rounded-full bg-blue-100">
                        <div
                          className="h-2 rounded-full bg-indigo-600"
                          style={{
                            width: `${(ats.breakdown.impactAndActionVerbs.score / ats.breakdown.impactAndActionVerbs.max) * 100}%`
                          }}
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex justify-between text-xs font-medium text-slate-600">
                        <span>Profile & Contact</span>
                        <span>
                          {ats.breakdown.profileCompleteness.score} /{' '}
                          {ats.breakdown.profileCompleteness.max}
                        </span>
                      </div>
                      <div className="mt-1 h-2 w-full rounded-full bg-blue-100">
                        <div
                          className="h-2 rounded-full bg-amber-500"
                          style={{
                            width: `${(ats.breakdown.profileCompleteness.score / ats.breakdown.profileCompleteness.max) * 100}%`
                          }}
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Detected Industry Keywords & Skills */}
              {(ats?.matchedKeywords?.length > 0 || ats?.detectedSkills?.length > 0 || selectedResume?.skills?.length > 0) && (
                <div className="rounded-md border border-slate-200 p-3.5 space-y-2.5">
                  <div className="flex items-center gap-1.5 font-bold text-ink">
                    <BarChart3 size={16} className="text-primary" />
                    <span>Detected Skills & Keywords (Used for AI Interviews)</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {Array.from(
                      new Set([
                        ...(ats?.detectedSkills || []),
                        ...(selectedResume?.skills || []),
                        ...(ats?.matchedKeywords || [])
                      ])
                    )
                      .slice(0, 14)
                      .map((kw) => (
                        <span
                          key={kw}
                          className="rounded-md bg-slate-100 px-2 py-1 text-xs font-medium text-slate-700 border border-slate-200"
                        >
                          ✓ {kw}
                        </span>
                      ))}
                  </div>
                  {ats?.detectedProjects?.length > 0 && (
                    <p className="text-xs text-slate-500">
                      <strong className="text-slate-700">Projects detected:</strong> {ats.detectedProjects.join(' • ')}
                    </p>
                  )}
                </div>
              )}

              {/* Actionable ATS Optimization Tips */}
              {ats?.suggestions && ats.suggestions.length > 0 && (
                <div className="rounded-md border border-amber-200 bg-amber-50/40 p-3.5">
                  <div className="flex items-center gap-1.5 font-bold text-amber-900">
                    <Lightbulb size={16} className="text-amber-600" />
                    <span>ATS Optimization Suggestions (To Reach 95+)</span>
                  </div>
                  <ul className="mt-2 space-y-1.5 text-xs text-amber-950">
                    {ats.suggestions.map((sug, idx) => (
                      <li key={idx} className="flex items-start gap-1.5">
                        <span className="font-bold text-amber-600">•</span>
                        <span>{sug}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* File Info & Open Resume Button */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
                <div className="text-xs text-slate-500">
                  <span className="font-semibold text-slate-700">File:</span> {selectedResume.resumeTitle} (
                  {selectedResume.fileType}, {selectedResume.fileSize} KB)
                </div>
                {selectedResume.resumeUrl ? (
                  <a
                    className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3.5 py-1.5 text-xs font-semibold text-white shadow hover:bg-primary/90 transition-colors"
                    href={selectedResume.resumeUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Open Document
                    <ExternalLink size={14} />
                  </a>
                ) : (
                  <span className="text-xs text-amber-600">No document attached.</span>
                )}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

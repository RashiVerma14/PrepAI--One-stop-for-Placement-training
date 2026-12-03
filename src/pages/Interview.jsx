import {
  AlertCircle,
  ArrowRight,
  Award,
  BookOpen,
  Brain,
  CheckCircle2,
  ChevronRight,
  FileCheck,
  FileText,
  RotateCcw,
  Sparkles,
  TrendingUp
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { asArray, getApiError, getId, interviewApi, resumeApi } from '../api/services.js';
import Button from '../components/Button.jsx';
import Input from '../components/Input.jsx';
import Message from '../components/Message.jsx';

const isCompleted = (value) => String(value || '').toUpperCase() === 'COMPLETED';

const emptySettings = {
  role: 'Software Development Engineer',
  difficulty: 'MEDIUM',
  experienceLevel: 'FRESHER',
  totalQuestions: 5,
  resumeId: ''
};

export default function Interview() {
  const [settings, setSettings] = useState(emptySettings);
  const [resumes, setResumes] = useState([]);
  const [interviewId, setInterviewId] = useState(null);
  const [question, setQuestion] = useState('');
  const [questionTopic, setQuestionTopic] = useState('');
  const [isResumeBased, setIsResumeBased] = useState(false);
  const [resumeSkill, setResumeSkill] = useState('');
  const [activeResumeTitle, setActiveResumeTitle] = useState('');
  const [questionNumber, setQuestionNumber] = useState(null);
  const [totalQuestions, setTotalQuestions] = useState(null);
  const [answer, setAnswer] = useState('');
  const [feedback, setFeedback] = useState('');
  const [score, setScore] = useState(null);
  const [status, setStatus] = useState('');
  const [report, setReport] = useState(null);
  const [message, setMessage] = useState({ type: '', text: '' });
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Load candidate resumes on mount
  useEffect(() => {
    const fetchResumes = async () => {
      try {
        const { data } = await resumeApi.list();
        const items = asArray(data);
        setResumes(items);
        if (items.length > 0) {
          const firstId = getId(items[0]);
          setSettings((prev) => ({ ...prev, resumeId: firstId }));
        }
      } catch (err) {
        console.error('Could not load resumes for interview:', err);
      }
    };
    fetchResumes();
  }, []);

  const selectedResumeObj = resumes.find((r) => getId(r) === settings.resumeId) || null;

  const startInterview = async () => {
    if (!settings.role.trim() || !settings.difficulty.trim() || !settings.experienceLevel.trim()) {
      setMessage({ type: 'error', text: 'Role, difficulty, and experience level are required.' });
      return;
    }

    try {
      setLoading(true);
      setMessage({ type: '', text: '' });
      setReport(null);
      setFeedback('');
      setScore(null);
      setAnswer('');

      const payload = {
        role: settings.role.trim(),
        difficulty: settings.difficulty,
        experienceLevel: settings.experienceLevel,
        totalQuestions: Number(settings.totalQuestions),
        resumeId: settings.resumeId || undefined
      };

      const { data } = await interviewApi.start(payload);
      const id = data.interviewId || data.id;
      if (!id || !data.firstQuestion) {
        throw new Error('Interview start response must contain interviewId and firstQuestion.');
      }

      setInterviewId(id);
      setQuestion(data.firstQuestion);
      setQuestionTopic(data.topic || '');
      setIsResumeBased(Boolean(data.isResumeBased));
      setResumeSkill(data.resumeSkill || '');
      setActiveResumeTitle(data.resumeTitle || (selectedResumeObj?.resumeTitle ?? ''));
      setQuestionNumber(data.currentQuestion ?? 1);
      setTotalQuestions(data.totalQuestions ?? payload.totalQuestions);
      setStatus(data.status || 'IN_PROGRESS');
    } catch (error) {
      setMessage({ type: 'error', text: getApiError(error, 'Unable to start interview.') });
    } finally {
      setLoading(false);
    }
  };

  const loadReport = async (id) => {
    try {
      setLoading(true);
      const { data } = await interviewApi.report(id);
      setReport(data);
    } catch (error) {
      setMessage({ type: 'error', text: getApiError(error, 'Unable to load interview report.') });
    } finally {
      setLoading(false);
    }
  };

  const submitAnswer = async () => {
    if (!answer.trim() || !interviewId) return;

    try {
      setSubmitting(true);
      setMessage({ type: '', text: '' });
      const { data } = await interviewApi.answer(interviewId, { answer: answer.trim() });
      setAnswer('');
      setFeedback(data.feedback || '');
      setScore(data.score ?? null);
      setStatus(data.status || '');
      setQuestionNumber(data.currentQuestion ?? questionNumber);
      setTotalQuestions(data.totalQuestions ?? totalQuestions);

      if (isCompleted(data.status)) {
        setQuestion('');
        await loadReport(interviewId);
      } else if (data.nextQuestion) {
        setQuestion(data.nextQuestion);
        setQuestionTopic(data.nextTopic || '');
        setIsResumeBased(Boolean(data.nextIsResumeBased));
        setResumeSkill(data.nextResumeSkill || '');
      } else {
        setMessage({ type: 'error', text: 'Backend did not return nextQuestion or COMPLETED status.' });
      }
    } catch (error) {
      setMessage({ type: 'error', text: getApiError(error, 'Unable to submit answer.') });
    } finally {
      setSubmitting(false);
    }
  };

  const reset = () => {
    setInterviewId(null);
    setQuestion('');
    setQuestionTopic('');
    setIsResumeBased(false);
    setResumeSkill('');
    setActiveResumeTitle('');
    setQuestionNumber(null);
    setTotalQuestions(null);
    setAnswer('');
    setFeedback('');
    setScore(null);
    setStatus('');
    setReport(null);
    setMessage({ type: '', text: '' });
  };

  // Helper for score badge colors
  const getScoreBadgeClass = (s) => {
    if (s >= 8) return 'bg-emerald-100 text-emerald-800 border-emerald-300';
    if (s >= 5) return 'bg-blue-100 text-blue-800 border-blue-300';
    if (s >= 3) return 'bg-amber-100 text-amber-800 border-amber-300';
    return 'bg-rose-100 text-rose-800 border-rose-300';
  };

  // 1. Polished Report View
  if (report) {
    const reportSections = [
      ['Candidate Strengths', asArray(report.strengths), 'emerald'],
      ['Key Knowledge Gaps', asArray(report.weaknesses), 'rose'],
      ['Tactical Improvement Advice', asArray(report.suggestions), 'blue']
    ];

    const questionsReview = asArray(report.questionReviews);
    const actionPlan = asArray(report.actionPlan);

    return (
      <div className="space-y-6">
        {/* Executive Header Banner */}
        <section className="rounded-lg border border-slate-200 bg-white p-6 shadow-card">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-5">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-2xl font-extrabold text-ink">Comprehensive AI Interview Assessment</h2>
                <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800 border border-emerald-300">
                  {report.candidateLevel || 'Tier-1 Placement Ready'}
                </span>
                <span className="rounded-full bg-purple-100 px-3 py-1 text-xs font-bold text-purple-800 border border-purple-300">
                  {report.percentile || 'Top 10% Candidate'}
                </span>
              </div>
              <p className="mt-1 text-sm text-slate-500">
                Placement assessment for <strong className="text-slate-700">{report.role || settings.role}</strong> ({report.difficulty || settings.difficulty} Difficulty)
                {report.resumeTitle && (
                  <span> • Evaluated against resume: <strong className="text-primary">{report.resumeTitle}</strong></span>
                )}
              </p>
            </div>
            <div className="flex gap-2">
              <Link to="/resume" className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                <FileText size={14} />
                View Resumes & ATS
              </Link>
              <Button variant="outline" onClick={reset}>
                <RotateCcw size={16} />
                New Interview
              </Button>
            </div>
          </div>

          {/* 5 Core Competency Metric Cards */}
          <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            {[
              ['Overall Score', report.overallScore, 'primary', 'bg-blue-50 text-blue-700'],
              ['Technical Depth', report.technicalScore, 'emerald', 'bg-emerald-50 text-emerald-700'],
              ['Problem Solving', report.problemSolvingScore, 'purple', 'bg-purple-50 text-purple-700'],
              ['Communication', report.communicationScore, 'indigo', 'bg-indigo-50 text-indigo-700'],
              ['Confidence & Poise', report.confidenceScore, 'amber', 'bg-amber-50 text-amber-700']
            ].map(([label, value, color, bgClass]) => (
              <div key={label} className={`rounded-lg p-4 text-center border border-slate-100 ${bgClass}`}>
                <p className="text-xs font-semibold uppercase tracking-wider">{label}</p>
                <p className="mt-1.5 text-3xl font-extrabold">{value ?? 'N/A'}<span className="text-sm font-normal text-slate-400">/100</span></p>
                <div className="mt-2 h-1.5 w-full rounded-full bg-slate-200/60">
                  <div
                    className="h-1.5 rounded-full bg-current opacity-80"
                    style={{ width: `${Math.min(100, Math.max(10, Number(value) || 0))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          {/* Strategic Placement Verdict */}
          <div className="mt-6 rounded-lg border border-blue-200 bg-blue-50/50 p-4">
            <div className="flex items-center gap-2 text-primary font-bold">
              <Award size={18} />
              <span>Strategic Placement Readiness Verdict</span>
            </div>
            <p className="mt-2 text-sm leading-6 text-slate-700">
              {report.overallFeedback || 'Assessment completed successfully.'}
            </p>
            {report.readinessStatus && (
              <div className="mt-3 flex items-center gap-2 text-xs font-semibold text-emerald-800 bg-emerald-100/70 p-2 rounded-md border border-emerald-200">
                <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
                <span>{report.readinessStatus}</span>
              </div>
            )}
          </div>

          {/* Strengths, Weaknesses, Suggestions 3-Column */}
          <div className="mt-6 grid gap-4 lg:grid-cols-3">
            {reportSections.map(([title, items, color]) => (
              <div key={title} className="rounded-lg border border-slate-200 p-4 bg-slate-50/40">
                <h3 className="font-bold text-ink flex items-center gap-2">
                  {color === 'emerald' && <CheckCircle2 size={16} className="text-emerald-600" />}
                  {color === 'rose' && <AlertCircle size={16} className="text-rose-600" />}
                  {color === 'blue' && <TrendingUp size={16} className="text-blue-600" />}
                  <span>{title}</span>
                </h3>
                {items.length === 0 ? (
                  <p className="mt-3 text-xs text-slate-500">None identified.</p>
                ) : (
                  <ul className="mt-3 space-y-2 text-xs text-slate-600">
                    {items.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-1.5">
                        <span className="font-bold text-slate-400">•</span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* Detailed Question-by-Question Review Breakdown */}
        {questionsReview.length > 0 && (
          <section className="rounded-lg border border-slate-200 bg-white p-6 shadow-card">
            <div className="border-b border-slate-100 pb-3">
              <h3 className="text-lg font-bold text-ink flex items-center gap-2">
                <BookOpen size={18} className="text-primary" />
                <span>Detailed Question-by-Question Technical Review</span>
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Review your submitted answers, scores, detailed interviewer feedback, and expected model concepts.
              </p>
            </div>

            <div className="mt-4 space-y-4">
              {questionsReview.map((qRev) => (
                <div key={qRev.questionNumber} className="rounded-lg border border-slate-200 p-4 hover:border-primary/40 transition-colors">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-700">
                        Q{qRev.questionNumber}
                      </span>
                      <span className="font-bold text-ink text-sm">{qRev.topic}</span>
                      {qRev.isResumeBased && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-purple-100 px-2.5 py-0.5 text-xs font-semibold text-purple-800 border border-purple-200">
                          <Sparkles size={11} />
                          Resume Question {qRev.resumeSkill ? `(${qRev.resumeSkill})` : ''}
                        </span>
                      )}
                    </div>
                    <span className={`rounded-full border px-2.5 py-0.5 text-xs font-extrabold ${getScoreBadgeClass(qRev.score)}`}>
                      Score: {qRev.score} / 10
                    </span>
                  </div>

                  <p className="mt-3 text-sm font-semibold text-slate-800">{qRev.question}</p>

                  <div className="mt-3 grid gap-3 lg:grid-cols-2">
                    {/* Candidate Answer */}
                    <div className="rounded-md bg-slate-50 p-3 border border-slate-100">
                      <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Your Submitted Answer</p>
                      <p className="mt-1.5 text-xs text-slate-700 italic whitespace-pre-wrap leading-relaxed">
                        "{qRev.userAnswer}"
                      </p>
                    </div>

                    {/* AI Feedback & Evaluator Comments */}
                    <div className="rounded-md bg-blue-50/60 p-3 border border-blue-100">
                      <p className="text-xs font-bold text-blue-700 uppercase tracking-wider">AI Evaluation & Feedback</p>
                      <p className="mt-1.5 text-xs text-slate-700 leading-relaxed">{qRev.feedback}</p>
                    </div>
                  </div>

                  {/* Model Answer / Expected Concepts */}
                  {qRev.modelSummary && (
                    <div className="mt-3 rounded-md bg-emerald-50/50 p-3 border border-emerald-100">
                      <p className="text-xs font-bold text-emerald-800 uppercase tracking-wider">
                        Expected Key Concepts for Full Marks
                      </p>
                      <p className="mt-1 text-xs text-slate-700 leading-relaxed">{qRev.modelSummary}</p>
                      {qRev.keyPoints && qRev.keyPoints.length > 0 && (
                        <ul className="mt-2 space-y-1 text-xs text-emerald-900/80">
                          {qRev.keyPoints.map((kp, kIdx) => (
                            <li key={kIdx} className="flex items-start gap-1">
                              <span>✓</span>
                              <span>{kp}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* 4-Step Placement Preparation Action Plan */}
        {actionPlan.length > 0 && (
          <section className="rounded-lg border border-slate-200 bg-white p-6 shadow-card">
            <h3 className="text-lg font-bold text-ink flex items-center gap-2">
              <FileCheck size={18} className="text-primary" />
              <span>Prioritized Placement Preparation Action Plan</span>
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Follow these personalized steps before your next campus placement assessment or live tech interview.
            </p>

            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {actionPlan.map((step) => (
                <div key={step.step} className="rounded-lg border border-slate-200 p-4 bg-gradient-to-b from-white to-slate-50">
                  <div className="flex items-center gap-2">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-xs font-bold text-white">
                      {step.step}
                    </span>
                    <h4 className="font-bold text-ink text-sm">{step.title}</h4>
                  </div>
                  <p className="mt-2 text-xs text-slate-600 leading-relaxed">{step.description}</p>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    );
  }

  // 2. Setup & Active Interview View
  return (
    <div className="space-y-6">
      {!interviewId ? (
        <section className="rounded-md border border-slate-200 bg-white p-6 shadow-card">
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-blue-100 p-2.5 text-primary">
              <Brain size={32} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-bold text-ink">AI Placement Technical Interview</h2>
                <span className="rounded-full bg-purple-100 px-2.5 py-0.5 text-xs font-semibold text-purple-800 border border-purple-200 flex items-center gap-1">
                  <Sparkles size={12} />
                  Resume-Aware AI
                </span>
              </div>
              <p className="mt-0.5 text-sm text-slate-500">
                Practice realistic technical placement rounds with questions tailored specifically to your resume skills and projects.
              </p>
            </div>
          </div>

          {/* Form Settings */}
          <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <Input
              label="Target Role"
              placeholder="e.g. Software Engineer / SDE-1"
              value={settings.role}
              onChange={(e) => setSettings({ ...settings, role: e.target.value })}
            />

            {/* Resume Selector */}
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-slate-700">Select Resume for Context</span>
              <select
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm bg-white"
                value={settings.resumeId}
                onChange={(e) => setSettings({ ...settings, resumeId: e.target.value })}
              >
                {resumes.length === 0 ? (
                  <option value="">General Technical Profile (No Resume Uploaded)</option>
                ) : (
                  resumes.map((r) => (
                    <option key={getId(r)} value={getId(r)}>
                      {r.resumeTitle || 'Placement Resume'} (ATS: {r.atsScore || 85}%)
                    </option>
                  ))
                )}
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block text-sm font-medium text-slate-700">Difficulty</span>
              <select
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm bg-white"
                value={settings.difficulty}
                onChange={(e) => setSettings({ ...settings, difficulty: e.target.value })}
              >
                <option value="EASY">EASY (Foundations)</option>
                <option value="MEDIUM">MEDIUM (Standard Placement Round)</option>
                <option value="HARD">HARD (Tier-1 SDE / FAANG)</option>
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block text-sm font-medium text-slate-700">Experience Level</span>
              <select
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm bg-white"
                value={settings.experienceLevel}
                onChange={(e) => setSettings({ ...settings, experienceLevel: e.target.value })}
              >
                <option value="FRESHER">FRESHER (Campus 2026)</option>
                <option value="INTERMEDIATE">INTERMEDIATE (1-2 Years)</option>
                <option value="EXPERIENCED">EXPERIENCED</option>
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block text-sm font-medium text-slate-700">Questions</span>
              <select
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm bg-white"
                value={settings.totalQuestions}
                onChange={(e) => setSettings({ ...settings, totalQuestions: Number(e.target.value) })}
              >
                <option value={3}>3 Questions</option>
                <option value={5}>5 Questions</option>
                <option value={7}>7 Questions</option>
              </select>
            </label>
          </div>

          {/* Resume Match Info Pill */}
          {selectedResumeObj ? (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-blue-200 bg-blue-50/60 p-3.5 text-xs text-blue-900">
              <div className="flex items-start gap-2">
                <Sparkles size={16} className="text-primary shrink-0 mt-0.5" />
                <div>
                  <span>
                    <strong>Resume Linked:</strong> {selectedResumeObj.resumeTitle} (ATS Score: <strong>{selectedResumeObj.atsScore || 88}%</strong>) — AI will generate fresh, non-repeating questions tailored to your resume skills and projects.
                  </span>
                  {(selectedResumeObj.skills?.length > 0 || selectedResumeObj.atsAnalysis?.detectedSkills?.length > 0) && (
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {Array.from(
                        new Set([
                          ...(selectedResumeObj.atsAnalysis?.detectedSkills || []),
                          ...(selectedResumeObj.skills || [])
                        ])
                      )
                        .slice(0, 8)
                        .map((sk) => (
                          <span key={sk} className="rounded bg-white px-2 py-0.5 text-[11px] font-semibold text-blue-800 border border-blue-200">
                            {sk}
                          </span>
                        ))}
                    </div>
                  )}
                </div>
              </div>
              <Link to="/resume" className="text-primary font-semibold hover:underline shrink-0 ml-2">
                Manage Resumes
              </Link>
            </div>
          ) : (
            <div className="mt-4 flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
              <span>Tip: Upload your resume in the Resume Manager to get personalized questions and ATS score analysis!</span>
              <Link to="/resume" className="text-primary font-semibold hover:underline ml-2">
                Upload Resume
              </Link>
            </div>
          )}

          <div className="mt-5 space-y-4">
            <Message type={message.type}>{message.text}</Message>
            <Button onClick={startInterview} disabled={loading} size="lg">
              {loading ? 'Initializing Interview with Resume Context...' : 'Start Technical Interview'}
              <ArrowRight size={16} />
            </Button>
          </div>
        </section>
      ) : (
        <section className="rounded-md border border-slate-200 bg-white p-6 shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-primary">Interview Session</span>
                <span className="text-xs text-slate-400">({interviewId})</span>
              </div>
              <div className="mt-1 flex items-center gap-2">
                <p className="text-xs font-semibold text-slate-600">
                  Question <span className="text-primary font-bold">{questionNumber ?? '-'}</span> of {totalQuestions ?? '-'}
                </p>
                {activeResumeTitle && (
                  <span className="text-xs text-slate-400">
                    • Based on: <strong className="text-slate-600">{activeResumeTitle}</strong>
                  </span>
                )}
              </div>
            </div>
            <Button variant="outline" size="sm" onClick={reset}>
              <RotateCcw size={15} />
              Restart
            </Button>
          </div>

          {/* Previous Answer AI Feedback Toast */}
          {feedback && (
            <div className={`mt-4 rounded-md border p-4 text-sm ${getScoreBadgeClass(score ?? 5)}`}>
              <div className="flex items-center justify-between">
                <p className="font-bold flex items-center gap-1.5">
                  <CheckCircle2 size={16} />
                  <span>AI Feedback on Previous Question</span>
                </p>
                <span className="font-extrabold text-sm">Score: {score}/10</span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed">{feedback}</p>
            </div>
          )}

          <div className="mt-4">
            <Message type={message.type}>{message.text}</Message>
          </div>

          {isCompleted(status) ? (
            <div className="mt-6 rounded-lg bg-blue-50 p-6 text-center">
              <Brain className="mx-auto text-primary animate-pulse" size={36} />
              <p className="mt-3 font-bold text-ink">Interview Completed!</p>
              <p className="mt-1 text-sm text-slate-500">Generating polished comprehensive assessment report...</p>
            </div>
          ) : (
            <div className="mt-5 space-y-4">
              {/* Question Header & Resume Badge */}
              <div className="flex flex-wrap items-center gap-2">
                {isResumeBased && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-purple-100 px-3 py-1 text-xs font-bold text-purple-800 border border-purple-200">
                    <Sparkles size={13} />
                    Personalized to Your Resume {resumeSkill ? `• ${resumeSkill}` : ''}
                  </span>
                )}
                {questionTopic && (
                  <span className="rounded bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                    Topic: {questionTopic}
                  </span>
                )}
              </div>

              <h2 className="text-xl font-bold text-ink leading-snug">
                {question || 'Loading question from backend...'}
              </h2>

              <textarea
                className="mt-3 min-h-44 w-full rounded-md border border-slate-300 p-3.5 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-blue-100 placeholder:text-slate-400 leading-relaxed"
                placeholder="Type your structured answer here. Include technical terms, trade-offs, and examples for higher evaluation scores..."
                value={answer}
                onChange={(e) => setAnswer(e.target.value)}
              />

              <div className="flex items-center justify-between pt-2">
                <span className="text-xs text-slate-400">
                  {answer.trim().split(/\s+/).filter(Boolean).length} words typed
                </span>
                <Button onClick={submitAnswer} disabled={!answer.trim() || submitting}>
                  {submitting ? 'Evaluating Technical Depth...' : 'Submit Answer'}
                  <ArrowRight size={16} />
                </Button>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

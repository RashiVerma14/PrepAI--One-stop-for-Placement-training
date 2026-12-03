import crypto from 'crypto';
import fs from 'fs';
import http from 'http';
import nodePath from 'path';
import { fileURLToPath, URL } from 'url';
import {
  calculateAtsScore,
  evaluateAnswer,
  extractResumeProfile,
  generatePolishedReport,
  selectResumeQuestions
} from './resume-interview-engine.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = nodePath.dirname(__filename);
const DIST_DIR = nodePath.join(__dirname, 'dist');
const DATA_DIR = nodePath.join(__dirname, 'data');
const DB_FILE = nodePath.join(DATA_DIR, 'prepai-db.json');
const PORT = Number(process.env.PORT) || 8081;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8'
};

// Password & Token Helpers
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, user) {
  if (!password || !user) return false;
  if (user.passwordHash && user.passwordHash.includes(':')) {
    const [salt, storedHash] = user.passwordHash.split(':');
    const derived = crypto.scryptSync(password, salt, 64);
    const storedBuf = Buffer.from(storedHash, 'hex');
    return derived.length === storedBuf.length && crypto.timingSafeEqual(derived, storedBuf);
  }
  return typeof user.password === 'string' && user.password === password;
}

function sanitizeUser(user) {
  if (!user) return null;
  const { password, passwordHash, ...safeUser } = user;
  return safeUser;
}

function createDefaultUser(overrides = {}) {
  return {
    id: overrides.id || 'usr_' + Date.now(),
    firstName: overrides.firstName || 'Student',
    lastName: overrides.lastName || 'User',
    email: (overrides.email || 'student@example.com').trim().toLowerCase(),
    passwordHash: overrides.passwordHash || hashPassword(overrides.password || 'Password@123'),
    phone: overrides.phone || '',
    bio: overrides.bio || 'Preparing for technical campus placements.',
    profileImage: overrides.profileImage || '',
    college: overrides.college || '',
    branch: overrides.branch || '',
    cgpa: overrides.cgpa ?? '',
    graduationYear: overrides.graduationYear ?? 2026,
    skills: Array.isArray(overrides.skills) ? overrides.skills : ['C++', 'Python', 'React', 'Data Structures & Algorithms', 'SQL'],
    github: overrides.github || '',
    linkedin: overrides.linkedin || '',
    leetcode: overrides.leetcode || '',
    resumeUrl: overrides.resumeUrl || '',
    createdAt: overrides.createdAt || new Date().toISOString(),
    updatedAt: overrides.updatedAt || new Date().toISOString()
  };
}

let jwtSecret = crypto.randomBytes(32).toString('hex');

// Persistent User Store
let users = [
  createDefaultUser({
    id: 'usr_1',
    firstName: 'Student',
    lastName: 'User',
    email: 'student@example.com',
    password: 'Password@123',
    phone: '+91 9876543210',
    bio: 'Final year CSE student preparing for product company placements.',
    college: 'VIT Bhopal University',
    branch: 'Computer Science & Engineering',
    cgpa: 8.8,
    graduationYear: 2026,
    skills: ['C++', 'Python', 'React', 'Data Structures & Algorithms', 'System Design', 'SQL', 'Node.js', 'Docker'],
    github: 'https://github.com/student',
    linkedin: 'https://linkedin.com/in/student',
    leetcode: 'https://leetcode.com/student'
  })
];

let currentUser = users[0];

// Resumes store with initial pre-calculated ATS
let resumes = [
  {
    id: 'res_1',
    resumeTitle: 'Software Engineer Placement Resume',
    resumeUrl: 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf',
    fileType: 'PDF',
    fileSize: 1204,
    skills: ['C++', 'Python', 'React', 'Data Structures & Algorithms', 'System Design', 'SQL'],
    projects: ['Distributed Risk Engine', 'Full Stack Placement Portal', 'Realtime Chat Application'],
    uploadedAt: new Date(Date.now() - 86400000).toISOString(),
    updatedAt: new Date(Date.now() - 86400000).toISOString()
  }
];

// Attach initial ATS score
resumes[0].atsAnalysis = calculateAtsScore(resumes[0], currentUser);
resumes[0].atsScore = resumes[0].atsAnalysis.score;

// Companies store
let companies = [
  {
    id: 'comp_1',
    name: 'Google',
    role: 'Software Development Engineer',
    location: 'Bangalore',
    eligibleCgpa: 8.0,
    deadline: '2026-12-15',
    packageOffered: '32 LPA'
  },
  {
    id: 'comp_2',
    name: 'Microsoft',
    role: 'SDE-1',
    location: 'Hyderabad',
    eligibleCgpa: 7.5,
    deadline: '2026-12-20',
    packageOffered: '26 LPA'
  },
  {
    id: 'comp_3',
    name: 'Amazon',
    role: 'Software Development Engineer - I',
    location: 'Bangalore',
    eligibleCgpa: 7.0,
    deadline: '2026-12-25',
    packageOffered: '24 LPA'
  },
  {
    id: 'comp_4',
    name: 'NVIDIA',
    role: 'AI Infrastructure Engineer',
    location: 'Pune',
    eligibleCgpa: 8.0,
    deadline: '2027-01-05',
    packageOffered: '30 LPA'
  }
];

// Placements store
let placements = [
  {
    id: 'plc_1',
    companyName: 'Google',
    role: 'Software Engineer',
    status: 'Interviewing',
    appliedDate: '2026-11-15',
    notes: 'Round 1 technical interview cleared with positive feedback.'
  },
  {
    id: 'plc_2',
    companyName: 'Microsoft',
    role: 'SDE-1',
    status: 'Shortlisted',
    appliedDate: '2026-11-18',
    notes: 'Online assessment completed.'
  }
];

const interviewSessions = {};

function saveDb() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const payload = JSON.stringify({ jwtSecret, users, resumes, companies, placements }, null, 2);
    const tmpFile = `${DB_FILE}.tmp`;
    fs.writeFileSync(tmpFile, payload, 'utf8');
    fs.renameSync(tmpFile, DB_FILE);
  } catch (err) {
    console.error('Failed to persist database:', err);
  }
}

function loadDb() {
  try {
    if (!fs.existsSync(DB_FILE)) {
      saveDb();
      return;
    }
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    if (!raw.trim()) return;
    const data = JSON.parse(raw);

    if (typeof data.jwtSecret === 'string' && data.jwtSecret.length >= 16) {
      jwtSecret = data.jwtSecret;
    }
    if (Array.isArray(data.users) && data.users.length > 0) {
      users = data.users.map((u) => ({
        ...u,
        email: (u.email || '').trim().toLowerCase()
      }));
      // Ensure demo student account remains present
      if (!users.some((u) => u.email === 'student@example.com')) {
        users.push(createDefaultUser({ id: 'usr_1', email: 'student@example.com', password: 'Password@123' }));
      }
      currentUser = users[0];
    }
    if (Array.isArray(data.resumes)) {
      resumes = data.resumes;
    }
    if (Array.isArray(data.companies)) {
      companies = data.companies;
    }
    if (Array.isArray(data.placements)) {
      placements = data.placements;
    }
    console.log(`Loaded persistent store (${users.length} users, ${resumes.length} resumes)`);
  } catch (err) {
    console.error('Failed to load persistent database, using defaults:', err);
  }
}

loadDb();

function createToken(user) {
  const payload = Buffer.from(
    JSON.stringify({ id: user.id, email: user.email, iat: Date.now() }),
    'utf8'
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', jwtSecret).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function getAuthenticatedUser(req) {
  const auth = req.headers.authorization || '';
  if (auth.startsWith('Bearer ')) {
    const token = auth.slice(7).trim();
    const parts = token.split('.');
    if (parts.length === 2) {
      const [payloadB64, sig] = parts;
      const expected = crypto.createHmac('sha256', jwtSecret).update(payloadB64).digest('base64url');
      if (sig === expected) {
        try {
          const decoded = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
          const matched = users.find(
            (u) => (decoded.id && u.id === decoded.id) || (decoded.email && u.email === decoded.email)
          );
          if (matched) return matched;
        } catch {
          // ignore malformed token payload
        }
      }
    }
  }
  return currentUser || users[0];
}

function sendJson(res, statusCode, data) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization'
  });
  res.end(JSON.stringify(data));
}

function parseBody(req) {
  return new Promise((resolve) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk.toString();
    });
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        resolve({});
      }
    });
  });
}

function serveStaticFile(res, filePath) {
  const ext = nodePath.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const stream = fs.createReadStream(filePath);
  stream.on('error', () => {
    if (!res.headersSent) {
      sendJson(res, 500, { message: 'Failed to read static asset' });
    }
  });
  res.writeHead(200, {
    'Content-Type': contentType,
    'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=31536000, immutable'
  });
  stream.pipe(res);
}

const server = http.createServer(async (req, res) => {
  // CORS Preflight
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization'
    });
    return res.end();
  }

  const parsedUrl = new URL(req.url, `http://localhost:${PORT}`);
  const rawPath = parsedUrl.pathname;
  const isApiPrefix = rawPath === '/api' || rawPath.startsWith('/api/');
  const path = isApiPrefix ? (rawPath.slice(4) || '/') : rawPath;
  const method = req.method;

  // Serve built frontend assets & SPA routes for non-/api GET requests
  if (!isApiPrefix && method === 'GET' && fs.existsSync(DIST_DIR)) {
    const cleanRel = rawPath === '/' ? 'index.html' : rawPath.replace(/^\/+/, '');
    const resolved = nodePath.resolve(DIST_DIR, cleanRel);
    const inDist = resolved === DIST_DIR || resolved.startsWith(DIST_DIR + nodePath.sep);

    if (inDist && fs.existsSync(resolved) && fs.statSync(resolved).isFile()) {
      return serveStaticFile(res, resolved);
    }

    const acceptsHtml = (req.headers.accept || '').includes('text/html');
    const isDirectApiPath =
      path === '/user/profile' ||
      path === '/resume' ||
      path.startsWith('/resume/') ||
      path === '/company' ||
      path.startsWith('/company/') ||
      path === '/placement' ||
      path.startsWith('/placement/') ||
      path.startsWith('/interview/') ||
      path === '/health';

    if (acceptsHtml || !isDirectApiPath) {
      const indexHtml = nodePath.join(DIST_DIR, 'index.html');
      if (fs.existsSync(indexHtml)) {
        return serveStaticFile(res, indexHtml);
      }
    }
  }

  try {
    if (method === 'GET' && path === '/health') {
      return sendJson(res, 200, { status: 'ok', service: 'PrepAI', port: PORT });
    }
    // 1. Auth Register
    if (method === 'POST' && path === '/auth/register') {
      const body = await parseBody(req);
      const email = (body.email || '').trim().toLowerCase();
      const password = typeof body.password === 'string' ? body.password : '';

      if (!email || !password) {
        return sendJson(res, 400, { message: 'Email and password are required.' });
      }

      const existing = users.find((u) => u.email === email);
      if (existing) {
        return sendJson(res, 400, { message: 'An account with this email already exists. Please login instead.' });
      }

      const newUser = createDefaultUser({
        id: 'usr_' + Date.now(),
        firstName: (body.firstName || '').trim() || 'Student',
        lastName: (body.lastName || '').trim() || 'User',
        email,
        password
      });

      users.push(newUser);
      currentUser = newUser;
      saveDb();

      return sendJson(res, 200, {
        message: 'Registration successful. You can now login.',
        email: newUser.email
      });
    }

    // 2. Auth Login
    if (method === 'POST' && path === '/auth/login') {
      const body = await parseBody(req);
      const email = (body.email || '').trim().toLowerCase();
      const password = typeof body.password === 'string' ? body.password : '';

      const user = users.find((u) => u.email === email && verifyPassword(password, u));

      if (!user) {
        return sendJson(res, 401, { message: 'Invalid email or password.' });
      }

      currentUser = user;
      const token = createToken(user);

      return sendJson(res, 200, {
        token,
        message: 'Login successful',
        email: user.email,
        user: sanitizeUser(user)
      });
    }

    // 3. User Profile
    if (method === 'GET' && path === '/user/profile') {
      const activeUser = getAuthenticatedUser(req);
      return sendJson(res, 200, sanitizeUser(activeUser));
    }
    if (method === 'PUT' && path === '/user/profile') {
      const activeUser = getAuthenticatedUser(req);
      const body = await parseBody(req);
      const { id, email, password, passwordHash, ...allowedUpdates } = body;
      Object.assign(activeUser, allowedUpdates, { updatedAt: new Date().toISOString() });
      saveDb();
      return sendJson(res, 200, sanitizeUser(activeUser));
    }

    // 4. Resumes
    if (method === 'GET' && path === '/resume') {
      const activeUser = getAuthenticatedUser(req);
      resumes.forEach((r) => {
        if (!r.atsAnalysis) {
          r.atsAnalysis = calculateAtsScore(r, activeUser);
          r.atsScore = r.atsAnalysis.score;
        }
      });
      return sendJson(res, 200, resumes);
    }

    if (method === 'POST' && path === '/resume') {
      const activeUser = getAuthenticatedUser(req);
      const body = await parseBody(req);
      const newResume = {
        id: 'res_' + Date.now(),
        userId: activeUser?.id,
        resumeTitle: body.resumeTitle || 'Placement Resume',
        resumeUrl: body.resumeUrl || 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf',
        fileType: body.fileType || 'PDF',
        fileSize: Number(body.fileSize) || 1024,
        extractedText: body.extractedText || '',
        uploadedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      const profile = extractResumeProfile(newResume, activeUser);
      newResume.extractedText = profile.extractedText;
      newResume.skills = profile.detectedSkills;
      newResume.projects = profile.detectedProjects;
      newResume.atsAnalysis = calculateAtsScore(newResume, activeUser);
      newResume.atsScore = newResume.atsAnalysis.score;

      resumes.unshift(newResume);
      saveDb();
      return sendJson(res, 200, newResume);
    }

    // ATS Dedicated Analysis Endpoint
    if (method === 'GET' && path.includes('/ats') && path.startsWith('/resume/')) {
      const id = path.replace('/resume/', '').replace('/ats', '');
      const found = resumes.find((r) => r.id === id);
      if (!found) {
        return sendJson(res, 404, { message: 'Resume not found' });
      }
      const ats = calculateAtsScore(found, getAuthenticatedUser(req));
      found.atsAnalysis = ats;
      found.atsScore = ats.score;
      return sendJson(res, 200, ats);
    }

    if (method === 'POST' && path === '/resume/analyze-ats') {
      const body = await parseBody(req);
      const analysis = calculateAtsScore(body, getAuthenticatedUser(req));
      return sendJson(res, 200, analysis);
    }

    if (method === 'GET' && path.startsWith('/resume/')) {
      const id = path.replace('/resume/', '');
      const found = resumes.find((r) => r.id === id);
      if (found) {
        if (!found.atsAnalysis) {
          found.atsAnalysis = calculateAtsScore(found, getAuthenticatedUser(req));
          found.atsScore = found.atsAnalysis.score;
        }
        return sendJson(res, 200, found);
      }
      return sendJson(res, 404, { message: 'Resume not found' });
    }

    if (method === 'PUT' && path.startsWith('/resume/')) {
      const id = path.replace('/resume/', '');
      const body = await parseBody(req);
      const index = resumes.findIndex((r) => r.id === id);
      if (index !== -1) {
        const activeUser = getAuthenticatedUser(req);
        resumes[index] = {
          ...resumes[index],
          ...body,
          updatedAt: new Date().toISOString()
        };
        const profile = extractResumeProfile(resumes[index], activeUser);
        resumes[index].extractedText = profile.extractedText;
        resumes[index].skills = profile.detectedSkills;
        resumes[index].projects = profile.detectedProjects;
        resumes[index].atsAnalysis = calculateAtsScore(resumes[index], activeUser);
        resumes[index].atsScore = resumes[index].atsAnalysis.score;
        saveDb();
        return sendJson(res, 200, resumes[index]);
      }
      return sendJson(res, 404, { message: 'Resume not found' });
    }

    if (method === 'DELETE' && path.startsWith('/resume/')) {
      const id = path.replace('/resume/', '');
      resumes = resumes.filter((r) => r.id !== id);
      saveDb();
      return sendJson(res, 200, { message: 'Resume deleted successfully' });
    }

    // 5. Companies
    if (method === 'GET' && path === '/company') {
      return sendJson(res, 200, companies);
    }
    if (method === 'GET' && path.startsWith('/company/location/')) {
      const loc = decodeURIComponent(path.replace('/company/location/', '')).toLowerCase();
      return sendJson(res, 200, companies.filter((c) => (c.location || '').toLowerCase().includes(loc)));
    }
    if (method === 'GET' && path.startsWith('/company/role/')) {
      const role = decodeURIComponent(path.replace('/company/role/', '')).toLowerCase();
      return sendJson(res, 200, companies.filter((c) => (c.role || '').toLowerCase().includes(role)));
    }
    if (method === 'GET' && path.startsWith('/company/eligible/')) {
      const cgpa = Number(decodeURIComponent(path.replace('/company/eligible/', '')));
      return sendJson(res, 200, companies.filter((c) => Number(c.eligibleCgpa || 0) <= cgpa));
    }
    if (method === 'GET' && path.startsWith('/company/')) {
      const id = path.replace('/company/', '');
      const found = companies.find((c) => c.id === id);
      return found ? sendJson(res, 200, found) : sendJson(res, 404, { message: 'Company not found' });
    }
    if (method === 'POST' && path === '/company') {
      const body = await parseBody(req);
      const newComp = { id: 'comp_' + Date.now(), ...body };
      companies.push(newComp);
      saveDb();
      return sendJson(res, 200, newComp);
    }
    if (method === 'PUT' && path.startsWith('/company/')) {
      const id = path.replace('/company/', '');
      const body = await parseBody(req);
      const idx = companies.findIndex((c) => c.id === id);
      if (idx === -1) return sendJson(res, 404, { message: 'Company not found' });
      companies[idx] = { ...companies[idx], ...body };
      saveDb();
      return sendJson(res, 200, companies[idx]);
    }
    if (method === 'DELETE' && path.startsWith('/company/')) {
      const id = path.replace('/company/', '');
      companies = companies.filter((c) => c.id !== id);
      saveDb();
      return sendJson(res, 200, { message: 'Company deleted successfully' });
    }

    // 6. Placements
    if (method === 'GET' && path === '/placement') {
      return sendJson(res, 200, placements);
    }
    if (method === 'GET' && path.startsWith('/placement/status/')) {
      const statusFilter = decodeURIComponent(path.replace('/placement/status/', '')).toLowerCase();
      return sendJson(res, 200, placements.filter((p) => (p.status || '').toLowerCase() === statusFilter));
    }
    if (method === 'GET' && path.startsWith('/placement/')) {
      const id = path.replace('/placement/', '');
      const found = placements.find((p) => p.id === id);
      return found ? sendJson(res, 200, found) : sendJson(res, 404, { message: 'Placement not found' });
    }
    if (method === 'POST' && path === '/placement') {
      const body = await parseBody(req);
      const newPlc = { id: 'plc_' + Date.now(), ...body };
      placements.push(newPlc);
      saveDb();
      return sendJson(res, 200, newPlc);
    }
    if (method === 'PUT' && path.startsWith('/placement/')) {
      const id = path.replace('/placement/', '');
      const body = await parseBody(req);
      const idx = placements.findIndex((p) => p.id === id);
      if (idx === -1) return sendJson(res, 404, { message: 'Placement not found' });
      placements[idx] = { ...placements[idx], ...body };
      saveDb();
      return sendJson(res, 200, placements[idx]);
    }
    if (method === 'DELETE' && path.startsWith('/placement/')) {
      const id = path.replace('/placement/', '');
      placements = placements.filter((p) => p.id !== id);
      saveDb();
      return sendJson(res, 200, { message: 'Placement deleted successfully' });
    }

    // 7. Interview Start (Resume-Driven + Anti-Repeat Question Generation)
    if (method === 'POST' && path === '/interview/start') {
      const body = await parseBody(req);
      const intId = 'int_' + Date.now();
      const requestedQ = Math.max(1, Math.min(10, Number(body.totalQuestions) || 5));

      let selectedResume = null;
      if (body.resumeId) {
        selectedResume = resumes.find((r) => r.id === body.resumeId);
      }
      if (!selectedResume && resumes.length > 0) {
        selectedResume = resumes[0];
      }

      const generated = selectResumeQuestions({
        resume: selectedResume,
        role: body.role || 'Software Engineer',
        difficulty: body.difficulty || 'MEDIUM',
        experienceLevel: body.experienceLevel || 'FRESHER',
        totalQuestions: requestedQ,
        user: getAuthenticatedUser(req)
      });

      const selectedQuestions = generated.questions;

      interviewSessions[intId] = {
        id: intId,
        role: body.role || 'Software Engineer',
        difficulty: body.difficulty || 'MEDIUM',
        resumeId: selectedResume ? selectedResume.id : null,
        resumeTitle: selectedResume ? selectedResume.resumeTitle : null,
        detectedSkills: generated.detectedSkills,
        currentQuestionIndex: 0,
        totalQuestions: selectedQuestions.length,
        questions: selectedQuestions,
        scores: [],
        evaluations: []
      };

      const firstQ = selectedQuestions[0];

      return sendJson(res, 200, {
        interviewId: intId,
        firstQuestion: firstQ.question,
        topic: firstQ.topic,
        isResumeBased: Boolean(firstQ.isResumeBased),
        resumeSkill: firstQ.resumeSkill || null,
        resumeTitle: selectedResume ? selectedResume.resumeTitle : null,
        detectedSkills: generated.detectedSkills,
        currentQuestion: 1,
        totalQuestions: selectedQuestions.length,
        status: 'IN_PROGRESS'
      });
    }

    // 8. Interview Submit Answer (Real Evaluation)
    if (method === 'POST' && path.includes('/answer')) {
      const parts = path.split('/');
      const intId = parts[2];
      const session = interviewSessions[intId];

      if (!session) {
        return sendJson(res, 404, { message: 'Interview session not found or expired.' });
      }

      const body = await parseBody(req);
      const currentQObj = session.questions[session.currentQuestionIndex];

      // Perform genuine semantic / keyword evaluation
      const evalResult = evaluateAnswer(currentQObj, body.answer);

      session.scores.push(evalResult.score);
      session.evaluations.push({
        topic: currentQObj.topic,
        question: currentQObj.question,
        userAnswer: body.answer,
        score: evalResult.score,
        feedback: evalResult.feedback
      });

      session.currentQuestionIndex += 1;
      const isDone = session.currentQuestionIndex >= session.totalQuestions;
      const nextQObj = isDone ? null : session.questions[session.currentQuestionIndex];

      return sendJson(res, 200, {
        feedback: evalResult.feedback,
        score: evalResult.score,
        currentQuestion: session.currentQuestionIndex + 1,
        totalQuestions: session.totalQuestions,
        status: isDone ? 'COMPLETED' : 'IN_PROGRESS',
        nextQuestion: nextQObj ? nextQObj.question : null,
        nextTopic: nextQObj ? nextQObj.topic : null,
        nextIsResumeBased: nextQObj ? Boolean(nextQObj.isResumeBased) : false,
        nextResumeSkill: nextQObj ? nextQObj.resumeSkill : null
      });
    }

    // 9. Interview Polished Report
    if (method === 'GET' && path.includes('/report/')) {
      const parts = path.split('/');
      const intId = parts[3];
      const session = interviewSessions[intId];

      if (!session) {
        return sendJson(res, 404, { message: 'Interview report not found.' });
      }

      const reportData = generatePolishedReport(session);
      return sendJson(res, 200, reportData);
    }

    // 10. Fallback
    return sendJson(res, 404, { message: 'Endpoint Not Found' });
  } catch (err) {
    console.error('API Error:', err);
    return sendJson(res, 500, { message: 'Internal Server Error' });
  }
});

server.listen(PORT, () => {
  console.log(`PrepAI Backend API running at http://localhost:${PORT}`);
});

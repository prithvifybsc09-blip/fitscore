require('dotenv').config();
const express = require('express');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const multer = require('multer');
const cors = require('cors');
const extractResumeText = require('./text-extract');
const { GoogleGenerativeAI } = require('@google/generative-ai');
const { getUsers, getReports, connectDb } = require('./db');

const app = express();
const upload = multer({ storage: multer.memoryStorage() });
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

app.use(cors());
app.use(express.json());
app.use(
  session({
    secret: process.env.SESSION_SECRET || 'fitscore-dev-secret-change-me',
    resave: false,
    saveUninitialized: false,
    cookie: { maxAge: 1000 * 60 * 60 * 24 * 7 }, // 1 week
  })
);
app.use(express.static('public'));

function requireAuth(req, res, next) {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Please log in first.' });
  }
  next();
}

function publicUser(user) {
  return { id: user.id, name: user.name, email: user.email };
}

// ---------- Auth routes ----------

app.post('/api/signup', async (req, res) => {
  try {
    const { name, email, password } = req.body;
    if (!name || !email || !password) {
      return res.status(400).json({ error: 'Name, email, and password are all required.' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }

    const users = await getUsers();
    const existing = await users.findOne({ emailLower: email.toLowerCase() });
    if (existing) {
      return res.status(400).json({ error: 'An account with that email already exists.' });
    }

    const user = {
      id: crypto.randomUUID(),
      name,
      email,
      emailLower: email.toLowerCase(),
      passwordHash: bcrypt.hashSync(password, 10),
      createdAt: new Date().toISOString(),
    };
    await users.insertOne(user);

    req.session.userId = user.id;
    res.json(publicUser(user));
  } catch (err) {
    console.error('Signup error:', err);
    res.status(500).json({ error: 'Something went wrong creating your account.' });
  }
});

app.post('/api/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const users = await getUsers();
    const user = await users.findOne({ emailLower: (email || '').toLowerCase() });

    if (!user || !bcrypt.compareSync(password || '', user.passwordHash)) {
      return res.status(401).json({ error: 'Incorrect email or password.' });
    }

    req.session.userId = user.id;
    res.json(publicUser(user));
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Something went wrong logging in.' });
  }
});

app.post('/api/logout', (req, res) => {
  req.session.destroy(() => res.json({ ok: true }));
});

app.get('/api/me', async (req, res) => {
  try {
    if (!req.session.userId) return res.status(401).json({ error: 'Not logged in.' });
    const users = await getUsers();
    const user = await users.findOne({ id: req.session.userId });
    if (!user) return res.status(401).json({ error: 'Not logged in.' });
    res.json(publicUser(user));
  } catch (err) {
    console.error('Me error:', err);
    res.status(500).json({ error: 'Something went wrong.' });
  }
});

// ---------- Reports ----------

app.get('/api/reports', requireAuth, async (req, res) => {
  try {
    const reports = await getReports();
    const list = await reports
      .find({ userId: req.session.userId })
      .sort({ createdAt: -1 })
      .toArray();

    res.json(
      list.map((r) => ({
        id: r.id,
        filename: r.filename,
        createdAt: r.createdAt,
        score: r.data.score,
        verdict: r.data.verdict,
      }))
    );
  } catch (err) {
    console.error('Reports list error:', err);
    res.status(500).json({ error: 'Something went wrong loading your reports.' });
  }
});

app.get('/api/reports/:id', requireAuth, async (req, res) => {
  try {
    const reports = await getReports();
    const report = await reports.findOne({ id: req.params.id, userId: req.session.userId });
    if (!report) return res.status(404).json({ error: 'Report not found.' });
    res.json({ ...report.data, filename: report.filename, createdAt: report.createdAt, reportId: report.id });
  } catch (err) {
    console.error('Report fetch error:', err);
    res.status(500).json({ error: 'Something went wrong loading that report.' });
  }
});

async function saveToSheet(row) {
  if (!process.env.SHEETS_URL) return;          // skip if not set up
  try {
    await fetch(process.env.SHEETS_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ secret: process.env.SHEETS_SECRET, ...row }),
      redirect: 'follow',
    });
  } catch (e) {
    console.error('Google Sheet save failed:', e.message);   // never break the analysis
  }
}
// ---------- Analyze ----------

app.post('/analyze', requireAuth, upload.single('resume'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No resume file was uploaded.' });
    }

    const jobDescription = req.body.jobDescription || '';
    let resumeText;
    try {
      resumeText = await extractResumeText(req.file.buffer, req.file.originalname);
    } catch (extractErr) {
      return res.status(400).json({ error: extractErr.message });
    }

    if (!resumeText || resumeText.trim().length === 0) {
      return res.status(400).json({ error: 'Could not extract text from that file. Try a different one.' });
    }

    const prompt = `You are an expert resume reviewer and recruiter. Analyze the resume below against the job description.

Respond with ONLY valid JSON (no markdown code fences, no extra text before or after) in exactly this shape:

{
  "score": <integer 0-100>,
  "verdict": "<one of: Strong Match, Good Match, Moderate Match, Weak Match>",
  "summary": "<one or two sentence overview of the fit>",
  "strengths": ["<short point>", "<short point>", ...],
  "gaps": ["<short point>", "<short point>", ...],
  "suggestions": ["<short, specific, actionable point>", "<short point>", ...]
}

Include 3-6 items in each of strengths, gaps, and suggestions. Keep each point concise (under 25 words).

RESUME:
${resumeText}

JOB DESCRIPTION:
${jobDescription || '(No job description provided — give a general resume quality review instead, treating "gaps" as general weaknesses.)'}`;

    const model = genAI.getGenerativeModel({ model: 'gemini-3.6-flash' });
    const result = await model.generateContent(prompt);
    const rawText = result.response.text();
    const cleaned = rawText.replace(/```json|```/g, '').trim();

    let analysis;
    try {
      analysis = JSON.parse(cleaned);
    } catch (parseErr) {
      console.error('Could not parse JSON from model, falling back to raw text:', parseErr);
      analysis = {
        score: null,
        verdict: 'Analysis complete',
        summary: 'The analysis could not be structured automatically — showing the raw response below.',
        strengths: [],
        gaps: [],
        suggestions: [],
        raw: rawText,
      };
    }

    const reports = await getReports();
    const report = {
      id: crypto.randomUUID(),
      userId: req.session.userId,
      filename: req.file.originalname,
      createdAt: new Date().toISOString(),
      data: analysis,
      resumeText,
      jobDescription,
    };
    await reports.insertOne(report);

        saveToSheet({
      time: report.createdAt,
      user: req.session.name,
      filename: report.filename,
      jobDescription: report.jobDescription,
      score: analysis.score,
      verdict: analysis.verdict,
      summary: analysis.summary,
      strengths: analysis.strengths,
      gaps: analysis.gaps,
      suggestions: analysis.suggestions,
    });

    res.json({ ...analysis, reportId: report.id, filename: report.filename });
  } catch (err) {
    console.error('Analyze error:', err);
    res.status(500).json({ error: 'Something went wrong analyzing the resume. Check the server logs.' });
  }
});

// ---------- Chat about a report ----------

app.post('/api/chat', requireAuth, async (req, res) => {
  try {
    const { reportId, message, history } = req.body;
    if (!reportId || !message || !message.trim()) {
      return res.status(400).json({ error: 'Missing a question or report reference.' });
    }

    const reports = await getReports();
    const report = await reports.findOne({ id: reportId, userId: req.session.userId });
    if (!report) {
      return res.status(404).json({ error: 'Report not found.' });
    }

    const historyText = (history || [])
      .slice(-6)
      .map((h) => `${h.role === 'user' ? 'Candidate' : 'Assistant'}: ${h.text}`)
      .join('\n');

    const chatPrompt = `You are Fitscore's assistant, helping someone understand their resume analysis report. Answer their question clearly and specifically, referencing details from their resume, the job description, or the report below where useful. Keep it conversational and concise — a few sentences, unless the question genuinely needs a longer answer. Do not just repeat the whole report back.

RESUME:
${report.resumeText || '(not available)'}

JOB DESCRIPTION:
${report.jobDescription || '(none provided)'}

ANALYSIS REPORT (JSON):
${JSON.stringify(report.data)}
${historyText ? `\nCONVERSATION SO FAR:\n${historyText}` : ''}

Candidate's question: ${message}`;

    const model = genAI.getGenerativeModel({ model: 'gemini-3.6-flash' });
    const result = await model.generateContent(chatPrompt);
    const reply = result.response.text();

    res.json({ reply });
  } catch (err) {
    console.error('Chat error:', err);
    res.status(500).json({ error: 'Something went wrong answering that. Try again.' });
  }
});

const PORT = process.env.PORT || 3000;

connectDb()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Server running at http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Could not connect to the database. Check your MONGODB_URI in .env:', err.message);
    process.exit(1);
  });

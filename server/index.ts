import express from 'express';
import http from 'node:http';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import cors from 'cors';
import multer from 'multer';
import { Server } from 'socket.io';
import {
  createQuiz,
  deleteQuiz,
  getQuiz,
  initDb,
  listQuizzes,
  updateQuiz,
} from './db.js';
import { registerGameHandlers } from './gameManager.js';
import type { Choice, Question, QuestionType, QuizInput } from '../shared/types.js';

const PORT = Number(process.env.PORT) || 3000;
const UPLOADS_DIR = process.env.UPLOADS_DIR
  ? path.resolve(process.env.UPLOADS_DIR)
  : path.resolve(process.cwd(), 'uploads');
const CLIENT_DIST_DIR = path.resolve(process.cwd(), 'dist', 'client');

fs.mkdirSync(UPLOADS_DIR, { recursive: true });
initDb();

const app = express();
app.use(cors());
app.use(express.json({ limit: '5mb' }));
app.use('/uploads', express.static(UPLOADS_DIR));

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || '.png';
    const safeExt = ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg'].includes(ext)
      ? ext
      : '.png';
    cb(null, `${crypto.randomUUID()}${safeExt}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed'));
    }
  },
});

function validateQuizPayload(body: unknown): { valid: true; data: QuizInput } | { valid: false; error: string } {
  if (!body || typeof body !== 'object') {
    return { valid: false, error: 'Invalid request body' };
  }
  const raw = body as Record<string, unknown>;
  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  if (!title) {
    return { valid: false, error: 'Quiz title is required' };
  }
  if (!Array.isArray(raw.questions) || raw.questions.length === 0) {
    return { valid: false, error: 'At least one question is required' };
  }

  const questions: Question[] = [];
  for (let i = 0; i < raw.questions.length; i++) {
    const q = raw.questions[i] as Record<string, unknown>;
    const type: QuestionType =
      q.type === 'true_false' || q.type === 'poll' ? q.type : 'quiz';
    const text = typeof q.text === 'string' ? q.text.trim() : '';
    if (!text) {
      return { valid: false, error: `Question ${i + 1} text is required` };
    }
    const timeLimit = [10, 20, 30, 60].includes(Number(q.timeLimit))
      ? Number(q.timeLimit)
      : 20;
    const pointsMultiplier: 1 | 2 = Number(q.pointsMultiplier) === 2 ? 2 : 1;

    if (!Array.isArray(q.choices) || q.choices.length < 2 || q.choices.length > 4) {
      return { valid: false, error: `Question ${i + 1} must have 2 to 4 choices` };
    }

    const choices: Choice[] = q.choices.map((c, idx) => {
      const ch = (c && typeof c === 'object' ? c : {}) as Record<string, unknown>;
      return {
        id: typeof ch.id === 'string' && ch.id ? ch.id : `c${idx + 1}`,
        text: typeof ch.text === 'string' ? ch.text.trim() : '',
        isCorrect: type === 'poll' ? false : Boolean(ch.isCorrect),
      };
    });

    if (choices.some((c) => !c.text)) {
      return { valid: false, error: `All choices in Question ${i + 1} must have text` };
    }
    if (type !== 'poll' && !choices.some((c) => c.isCorrect)) {
      return { valid: false, error: `Question ${i + 1} must have at least one correct answer` };
    }

    const imageUrl =
      typeof q.imageUrl === 'string' && q.imageUrl.trim() ? q.imageUrl.trim() : undefined;

    questions.push({
      id: typeof q.id === 'string' && q.id ? q.id : crypto.randomUUID(),
      type,
      text,
      imageUrl,
      timeLimit,
      pointsMultiplier,
      choices,
    });
  }

  return {
    valid: true,
    data: {
      title,
      description: typeof raw.description === 'string' ? raw.description.trim() : '',
      coverColor:
        typeof raw.coverColor === 'string' && raw.coverColor.trim()
          ? raw.coverColor.trim()
          : '#46178f',
      questions,
    },
  };
}

function getLanIp(): string | null {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    const entries = nets[name];
    if (!entries) continue;
    for (const net of entries) {
      if (net.family === 'IPv4' && !net.internal) {
        return net.address;
      }
    }
  }
  return null;
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.get('/api/network-info', (_req, res) => {
  res.json({ lanIp: getLanIp(), port: PORT });
});

app.post('/api/upload', upload.single('image'), (req, res) => {
  if (!req.file) {
    res.status(400).json({ error: 'No image file uploaded' });
    return;
  }
  res.json({ url: `/uploads/${req.file.filename}` });
});

app.get('/api/quizzes', (_req, res) => {
  res.json(listQuizzes());
});

app.get('/api/quizzes/:id', (req, res) => {
  const quiz = getQuiz(req.params.id);
  if (!quiz) {
    res.status(404).json({ error: 'Quiz not found' });
    return;
  }
  res.json(quiz);
});

app.post('/api/quizzes', (req, res) => {
  const check = validateQuizPayload(req.body);
  if (!check.valid) {
    res.status(400).json({ error: check.error });
    return;
  }
  const created = createQuiz(check.data);
  res.status(201).json(created);
});

app.put('/api/quizzes/:id', (req, res) => {
  const check = validateQuizPayload(req.body);
  if (!check.valid) {
    res.status(400).json({ error: check.error });
    return;
  }
  const updated = updateQuiz(req.params.id, check.data);
  if (!updated) {
    res.status(404).json({ error: 'Quiz not found' });
    return;
  }
  res.json(updated);
});

app.delete('/api/quizzes/:id', (req, res) => {
  const deleted = deleteQuiz(req.params.id);
  if (!deleted) {
    res.status(404).json({ error: 'Quiz not found' });
    return;
  }
  res.json({ ok: true });
});

app.get('/api/quizzes/:id/export', (req, res) => {
  const quiz = getQuiz(req.params.id);
  if (!quiz) {
    res.status(404).json({ error: 'Quiz not found' });
    return;
  }
  const exportData = {
    schema: 'quizpop-v1',
    exportedAt: new Date().toISOString(),
    quiz: {
      title: quiz.title,
      description: quiz.description,
      coverColor: quiz.coverColor,
      questions: quiz.questions,
    },
  };
  const safeName = quiz.title.replace(/[^a-zA-Z0-9ก-๙_-]+/g, '_').slice(0, 40) || 'quiz';
  res.setHeader('Content-Disposition', `attachment; filename="${safeName}.quizpop.json"`);
  res.json(exportData);
});

app.post('/api/quizzes/import', (req, res) => {
  const raw = req.body as Record<string, unknown>;
  const candidate = raw && typeof raw === 'object' && 'quiz' in raw ? raw.quiz : raw;
  const check = validateQuizPayload(candidate);
  if (!check.valid) {
    res.status(400).json({ error: check.error });
    return;
  }
  const created = createQuiz(check.data);
  res.status(201).json(created);
});

// Serve built client in production
if (fs.existsSync(CLIENT_DIST_DIR)) {
  app.use(express.static(CLIENT_DIST_DIR));
  app.get('/{*splat}', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/socket.io') || req.path.startsWith('/uploads')) {
      next();
      return;
    }
    res.sendFile(path.join(CLIENT_DIST_DIR, 'index.html'));
  });
}

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
  },
});

registerGameHandlers(io);

server.listen(PORT, '0.0.0.0', () => {
  const lan = getLanIp();
  console.log(`QuizPop! server running at http://localhost:${PORT}`);
  if (lan) {
    console.log(`LAN URL for mobile QR join: http://${lan}:${PORT}`);
  }
});

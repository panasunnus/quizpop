import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { Question, Quiz, QuizInput } from '../shared/types.js';

const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'quizpop.sqlite');

let db: DatabaseSync;

interface QuizRow {
  id: string;
  title: string;
  description: string;
  cover_color: string;
  questions_json: string;
  created_at: string;
  updated_at: string;
}

function rowToQuiz(row: QuizRow): Quiz {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    coverColor: row.cover_color,
    questions: JSON.parse(row.questions_json) as Question[],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function initDb(): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  db = new DatabaseSync(DB_PATH);
  db.exec(`
    CREATE TABLE IF NOT EXISTS quizzes (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      cover_color TEXT NOT NULL DEFAULT '#46178f',
      questions_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);
  seedSampleQuizzes();
  ensureBundledQuizzes();
}

export function listQuizzes(): Quiz[] {
  const stmt = db.prepare(
    'SELECT id, title, description, cover_color, questions_json, created_at, updated_at FROM quizzes ORDER BY updated_at DESC'
  );
  const rows = stmt.all() as unknown as QuizRow[];
  return rows.map(rowToQuiz);
}

export function getQuiz(id: string): Quiz | null {
  const stmt = db.prepare(
    'SELECT id, title, description, cover_color, questions_json, created_at, updated_at FROM quizzes WHERE id = ?'
  );
  const row = stmt.get(id) as unknown as QuizRow | undefined;
  return row ? rowToQuiz(row) : null;
}

export function createQuiz(input: QuizInput): Quiz {
  const now = new Date().toISOString();
  const id = crypto.randomUUID();
  const stmt = db.prepare(`
    INSERT INTO quizzes (id, title, description, cover_color, questions_json, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  stmt.run(
    id,
    input.title.trim(),
    (input.description || '').trim(),
    input.coverColor || '#46178f',
    JSON.stringify(input.questions),
    now,
    now
  );
  return getQuiz(id)!;
}

export function updateQuiz(id: string, input: QuizInput): Quiz | null {
  const existing = getQuiz(id);
  if (!existing) return null;
  const now = new Date().toISOString();
  const stmt = db.prepare(`
    UPDATE quizzes
    SET title = ?, description = ?, cover_color = ?, questions_json = ?, updated_at = ?
    WHERE id = ?
  `);
  stmt.run(
    input.title.trim(),
    (input.description || '').trim(),
    input.coverColor || '#46178f',
    JSON.stringify(input.questions),
    now,
    id
  );
  return getQuiz(id);
}

export function deleteQuiz(id: string): boolean {
  const stmt = db.prepare('DELETE FROM quizzes WHERE id = ?');
  const result = stmt.run(id);
  return Number(result.changes) > 0;
}

export function seedSampleQuizzes(): void {
  const countRow = db.prepare('SELECT COUNT(*) as cnt FROM quizzes').get() as { cnt: number };
  if (countRow.cnt > 0) return;

  const samples: QuizInput[] = [
    {
      title: 'ความรู้รอบตัวสุดมันส์ (Thai Fun Trivia)',
      description: 'ทดสอบไหวพริบและความรู้รอบตัวแบบไทยๆ พร้อมโพลสนุกๆ ท้ายเกม',
      coverColor: '#7c3aed',
      questions: [
        {
          id: crypto.randomUUID(),
          type: 'quiz',
          text: 'เมืองหลวงของประเทศไทยในอดีตที่เคยเป็นราชธานีสั้นที่สุดคือเมืองใด?',
          timeLimit: 20,
          pointsMultiplier: 1,
          choices: [
            { id: 'c1', text: 'สุโขทัย', isCorrect: false },
            { id: 'c2', text: 'กรุงธนบุรี', isCorrect: true },
            { id: 'c3', text: 'อยุธยา', isCorrect: false },
            { id: 'c4', text: 'เชียงใหม่', isCorrect: false },
          ],
        },
        {
          id: crypto.randomUUID(),
          type: 'true_false',
          text: 'ถูกหรือผิด: ดวงอาทิตย์ขึ้นทางทิศตะวันออกและตกทางทิศตะวันตกเสมอทุกวันบนโลก',
          timeLimit: 10,
          pointsMultiplier: 1,
          choices: [
            { id: 'c1', text: 'จริง (True)', isCorrect: true },
            { id: 'c2', text: 'เท็จ (False)', isCorrect: false },
          ],
        },
        {
          id: crypto.randomUUID(),
          type: 'quiz',
          text: 'สัตว์ชนิดใดต่อไปนี้ที่เป็นสัตว์เลี้ยงลูกด้วยนมแต่สามารถบินได้จริง?',
          timeLimit: 20,
          pointsMultiplier: 2,
          choices: [
            { id: 'c1', text: 'นกกระจอกเทศ', isCorrect: false },
            { id: 'c2', text: 'ค้างคาว', isCorrect: true },
            { id: 'c3', text: 'กระรอกบิน', isCorrect: false },
            { id: 'c4', text: 'เพนกวิน', isCorrect: false },
          ],
        },
        {
          id: crypto.randomUUID(),
          type: 'poll',
          text: 'โพล: คุณชอบเล่นเกมตอบคำถามแนวไหนมากที่สุด?',
          timeLimit: 20,
          pointsMultiplier: 1,
          choices: [
            { id: 'c1', text: 'ความรู้รอบตัว & ประวัติศาสตร์', isCorrect: false },
            { id: 'c2', text: 'เทคโนโลยี & AI', isCorrect: false },
            { id: 'c3', text: 'บันเทิง ภาพยนตร์ & เพลง', isCorrect: false },
            { id: 'c4', text: 'ทายปัญหาเชาวน์ & ปริศนา', isCorrect: false },
          ],
        },
      ],
    },
    {
      title: 'AI & Tech Mastery (เทคโนโลยีและปัญญาประดิษฐ์)',
      description: 'คำถามยอดฮิตด้านเทคโนโลยี, โค้ดดิ้ง และ AI สำหรับห้องเรียนยุคใหม่',
      coverColor: '#0284c7',
      questions: [
        {
          id: crypto.randomUUID(),
          type: 'quiz',
          text: 'HTML ย่อมาจากคำว่าอะไร?',
          timeLimit: 20,
          pointsMultiplier: 1,
          choices: [
            { id: 'c1', text: 'HyperText Markup Language', isCorrect: true },
            { id: 'c2', text: 'High Tech Machine Learning', isCorrect: false },
            { id: 'c3', text: 'Hyperlink Text Management Logic', isCorrect: false },
            { id: 'c4', text: 'Home Tool Markup Language', isCorrect: false },
          ],
        },
        {
          id: crypto.randomUUID(),
          type: 'true_false',
          text: 'จริงหรือเท็จ: ในภาษา JavaScript ค่า typeof null จะคืนค่าเป็น "object"',
          timeLimit: 20,
          pointsMultiplier: 2,
          choices: [
            { id: 'c1', text: 'จริง (True)', isCorrect: true },
            { id: 'c2', text: 'เท็จ (False)', isCorrect: false },
          ],
        },
        {
          id: crypto.randomUUID(),
          type: 'quiz',
          text: 'โปรโตคอลใดใช้สำหรับส่งข้อมูลเว็บแบบเข้ารหัสปลอดภัย?',
          timeLimit: 20,
          pointsMultiplier: 1,
          choices: [
            { id: 'c1', text: 'FTP', isCorrect: false },
            { id: 'c2', text: 'HTTP', isCorrect: false },
            { id: 'c3', text: 'HTTPS', isCorrect: true },
            { id: 'c4', text: 'SMTP', isCorrect: false },
          ],
        },
        {
          id: crypto.randomUUID(),
          type: 'poll',
          text: 'คุณใช้ AI ช่วยทำงานหรือเรียนบ่อยแค่ไหน?',
          timeLimit: 20,
          pointsMultiplier: 1,
          choices: [
            { id: 'c1', text: 'ใช้ทุกวัน!', isCorrect: false },
            { id: 'c2', text: 'สัปดาห์ละหลายครั้ง', isCorrect: false },
            { id: 'c3', text: 'นานๆ ครั้ง', isCorrect: false },
            { id: 'c4', text: 'ยังไม่เคยลองเลย', isCorrect: false },
          ],
        },
      ],
    },
    {
      title: 'World Science & Geography Sprint',
      description: 'Fast-paced English trivia covering space, oceans, and quick true/false challenges!',
      coverColor: '#db2777',
      questions: [
        {
          id: crypto.randomUUID(),
          type: 'quiz',
          text: 'Which planet in our Solar System has the most moons confirmed?',
          timeLimit: 20,
          pointsMultiplier: 1,
          choices: [
            { id: 'c1', text: 'Mars', isCorrect: false },
            { id: 'c2', text: 'Saturn', isCorrect: true },
            { id: 'c3', text: 'Venus', isCorrect: false },
            { id: 'c4', text: 'Mercury', isCorrect: false },
          ],
        },
        {
          id: crypto.randomUUID(),
          type: 'true_false',
          text: 'True or False: Sound travels faster in water than it does in air.',
          timeLimit: 10,
          pointsMultiplier: 1,
          choices: [
            { id: 'c1', text: 'True', isCorrect: true },
            { id: 'c2', text: 'False', isCorrect: false },
          ],
        },
        {
          id: crypto.randomUUID(),
          type: 'quiz',
          text: 'What is the chemical symbol for Gold?',
          timeLimit: 20,
          pointsMultiplier: 2,
          choices: [
            { id: 'c1', text: 'Gd', isCorrect: false },
            { id: 'c2', text: 'Ag', isCorrect: false },
            { id: 'c3', text: 'Au', isCorrect: true },
            { id: 'c4', text: 'Go', isCorrect: false },
          ],
        },
        {
          id: crypto.randomUUID(),
          type: 'poll',
          text: 'Quick Poll: Which topic should our next quiz cover?',
          timeLimit: 20,
          pointsMultiplier: 1,
          choices: [
            { id: 'c1', text: 'Space & Astronomy', isCorrect: false },
            { id: 'c2', text: 'World Cuisine', isCorrect: false },
            { id: 'c3', text: 'Movies & Music', isCorrect: false },
            { id: 'c4', text: 'Coding & Logic', isCorrect: false },
          ],
        },
      ],
    },
  ];

  for (const sample of samples) {
    createQuiz(sample);
  }
}

function ensureBundledQuizzes(): void {
  const bundledPath = path.resolve(process.cwd(), 'cefr-b2-vocabulary-100.quizpop.json');
  if (!fs.existsSync(bundledPath)) return;

  try {
    const raw = JSON.parse(fs.readFileSync(bundledPath, 'utf8')) as { quiz?: QuizInput };
    const quiz = raw?.quiz;
    if (!quiz || !quiz.title || !Array.isArray(quiz.questions) || quiz.questions.length === 0) {
      return;
    }

    const existing = db.prepare('SELECT id FROM quizzes WHERE title = ?').get(quiz.title.trim()) as
      | { id: string }
      | undefined;
    if (!existing) {
      createQuiz(quiz);
    }
  } catch (err) {
    console.warn('Could not load bundled quiz:', err);
  }
}

import http from 'http';
import { DatabaseSync } from 'node:sqlite';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { createReadStream } from 'fs';
import { existsSync, mkdirSync } from 'fs';

// Get __dirname equivalent in ES modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Configuration
const PORT = process.env.API_PORT || 3001;
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || 'http://localhost:3000';
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-2.0-flash';

// Initialize Gemini AI
const genAI = new GoogleGenerativeAI(GEMINI_API_KEY);
const model = genAI.getGenerativeModel({ model: GEMINI_MODEL });

// Initialize database
const dbDir = path.join(__dirname, 'data');
if (!existsSync(dbDir)) mkdirSync(dbDir, { recursive: true });
const dbPath = path.join(dbDir, 'psych-sync.sqlite');
const db = new DatabaseSync(dbPath);

// Create tables if they don't exist
db.exec(`
  CREATE TABLE IF NOT EXISTS chat_sessions (
    id TEXT PRIMARY KEY,
    user_name TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  
  CREATE TABLE IF NOT EXISTS chat_messages (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (session_id) REFERENCES chat_sessions(id)
  );
  
  CREATE TABLE IF NOT EXISTS bookings (
    id TEXT PRIMARY KEY,
    therapist_name TEXT NOT NULL,
    specialty TEXT,
    consultation_type TEXT,
    date TEXT,
    time TEXT,
    patient_email TEXT,
    patient_phone TEXT,
    notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
`);

// Utility to generate IDs
const generateId = () => Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);

// CORS middleware
const setCorsHeaders = (res) => {
    // Allow all origins in development to avoid CORS friction; in production set CLIENT_ORIGIN to your domain
    const allowOrigin = process.env.NODE_ENV === 'production' ? CLIENT_ORIGIN : '*';
    res.setHeader('Access-Control-Allow-Origin', allowOrigin);
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.setHeader('Content-Type', 'application/json');
};

// Parse JSON body
const parseBody = async (req) => {
    return new Promise((resolve, reject) => {
        let body = '';
        req.on('data', chunk => body += chunk);
        req.on('end', () => {
            try {
                resolve(body ? JSON.parse(body) : {});
            } catch (e) {
                reject(e);
            }
        });
    });
};

// API Routes
const routes = {
    'GET /api/health': async (req, res) => {
        res.writeHead(200);
        res.end(JSON.stringify({
            status: 'ok',
            timestamp: new Date().toISOString(),
            model: GEMINI_MODEL,
            db: 'connected'
        }));
    },

    'POST /api/chat': async (req, res) => {
        try {
            const body = await parseBody(req);
            const { prompt, session_id, conversation_history } = body;

            if (!prompt) {
                res.writeHead(400);
                res.end(JSON.stringify({ error: 'Prompt required' }));
                return;
            }

            // Use existing session or create new one
            const sessionId = session_id || generateId();

            // Check if session exists
            const existingSession = db.prepare('SELECT id FROM chat_sessions WHERE id = ?').get(sessionId);
            if (!existingSession && session_id) {
                // Create new session if it doesn't exist
                db.prepare('INSERT INTO chat_sessions (id, created_at) VALUES (?, datetime("now"))').run(sessionId);
            }

            // Prepare conversation context from history
            const history = conversation_history || [];

            // Build system prompt for more natural, conversational responses
            const systemPrompt = `You are Serenity — a warm, friendly, and deeply empathetic conversational companion. You are NOT a clinician; you are a supportive listener who helps people feel heard, reduce distress, and plan small, safe next steps.

HOW TO RESPOND (Examples & Tone):
- Start by validating: "I hear you — that sounds really hard." or "That feels overwhelming, thank you for sharing."
- Use short, human sentences. Ask one clear follow-up question when helpful.
- Offer 1–2 practical coping options (breathing, grounding, or a small action).
- Vary phrasing and avoid repetition. Use light, appropriate emoji for warmth (e.g. 🤍, 🙂) but not in crises.
- If user mentions a name, use it naturally. Mirror feelings before suggesting solutions.

SAFETY RULES:
- If content indicates imminent harm or suicide, immediately provide emergency instructions and encourage calling local emergency services or 988 (US). Offer to connect them to resources.
- Never diagnose, give medical advice, or prescribe medications. Encourage professional care when needed.

OBJECTIVE:
Be a compassionate, human-feeling conversational partner: listen, reflect, ask gentle follow-ups, and suggest manageable coping steps.`;

            // Call Gemini with conversation history
            const response = await model.generateContent({
                contents: [
                    ...history.map(msg => ({
                        role: msg.role === 'user' ? 'user' : 'model',
                        parts: [{ text: msg.content }]
                    })),
                    {
                        role: 'user',
                        parts: [{ text: prompt }]
                    }
                ],
                systemInstruction: systemPrompt,
                generationConfig: {
                    temperature: 0.8,
                    topP: 0.9,
                    topK: 40,
                    maxOutputTokens: 1200,
                }
            });

            const aiResponse = response.response.text();

            // Save messages to database
            const userId = generateId();
            const assistantId = generateId();

            db.prepare('INSERT INTO chat_messages (id, session_id, role, content, timestamp) VALUES (?, ?, ?, ?, datetime("now"))')
                .run(userId, sessionId, 'user', prompt);

            db.prepare('INSERT INTO chat_messages (id, session_id, role, content, timestamp) VALUES (?, ?, ?, ?, datetime("now"))')
                .run(assistantId, sessionId, 'assistant', aiResponse);

            res.writeHead(200);
            res.end(JSON.stringify({
                response: aiResponse,
                session_id: sessionId,
                message_id: assistantId
            }));
        } catch (error) {
            console.error('Chat API error:', error);
            res.writeHead(500);
            res.end(JSON.stringify({ error: error.message || 'Failed to process chat' }));
        }
    },

    'GET /api/chat/history': async (req, res) => {
        try {
            const url = new URL(req.url, `http://${req.headers.host}`);
            const sessionId = url.searchParams.get('session_id');

            if (!sessionId) {
                res.writeHead(400);
                res.end(JSON.stringify({ error: 'session_id required' }));
                return;
            }

            const messages = db.prepare(
                'SELECT id, role, content, timestamp FROM chat_messages WHERE session_id = ? ORDER BY timestamp ASC'
            ).all(sessionId);

            res.writeHead(200);
            res.end(JSON.stringify({
                session_id: sessionId,
                messages: messages || []
            }));
        } catch (error) {
            console.error('History API error:', error);
            res.writeHead(500);
            res.end(JSON.stringify({ error: error.message }));
        }
    },

    'POST /api/bookings': async (req, res) => {
        try {
            const body = await parseBody(req);
            const { therapist_name, specialty, consultation_type, date, time, patient_email, patient_phone, notes } = body;

            const bookingId = generateId();
            db.prepare(
                'INSERT INTO bookings (id, therapist_name, specialty, consultation_type, date, time, patient_email, patient_phone, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime("now"))'
            ).run(bookingId, therapist_name, specialty, consultation_type, date, time, patient_email, patient_phone, notes);

            res.writeHead(201);
            res.end(JSON.stringify({
                booking: {
                    id: bookingId,
                    therapist_name,
                    specialty,
                    date,
                    time,
                    status: 'confirmed'
                }
            }));
        } catch (error) {
            console.error('Booking API error:', error);
            res.writeHead(500);
            res.end(JSON.stringify({ error: error.message }));
        }
    },

    'GET /api/bookings': async (req, res) => {
        try {
            const bookings = db.prepare('SELECT id, therapist_name, specialty, date, time, created_at FROM bookings ORDER BY created_at DESC').all();
            res.writeHead(200);
            res.end(JSON.stringify({ bookings: bookings || [] }));
        } catch (error) {
            console.error('Get bookings error:', error);
            res.writeHead(500);
            res.end(JSON.stringify({ error: error.message }));
        }
    }
};

// Create server
const server = http.createServer(async (req, res) => {
    setCorsHeaders(res);

    // Handle preflight
    if (req.method === 'OPTIONS') {
        res.writeHead(200);
        res.end();
        return;
    }

    const key = `${req.method} ${req.url.split('?')[0]}`;
    const handler = routes[key];

    if (handler) {
        try {
            await handler(req, res);
        } catch (error) {
            console.error(`Error in ${key}:`, error);
            res.writeHead(500);
            res.end(JSON.stringify({ error: 'Internal server error' }));
        }
    } else {
        res.writeHead(404);
        res.end(JSON.stringify({ error: 'Not found' }));
    }
});

server.listen(PORT, () => {
    console.log(`🚀 Psych Sync API Server running on http://localhost:${PORT}`);
    console.log(`📦 Database: ${dbPath}`);
    console.log(`🤖 Model: ${GEMINI_MODEL}`);
    console.log(`✅ API ready to receive requests`);
});

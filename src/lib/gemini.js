// src/lib/gemini.js
// Utility to call Gemini API with ethical safeguards

// Crisis keywords to detect stress levels
const CRISIS_KEYWORDS = [
    'suicide', 'kill myself', 'end my life', 'hurt myself',
    'self harm', 'overdose', 'jump', 'hang myself',
    'death', 'dying', 'die', 'emergency'
];

const HIGH_STRESS_KEYWORDS = [
    'panic', 'anxiety attack', 'severe depression', 'breakdown',
    'desperate', 'hopeless', 'helpless', 'overwhelmed',
    'can\'t cope', 'falling apart', 'can\'t handle', 'nightmare'
];

// Detect stress level in user message
export function detectStressLevel(message) {
    const lowerMsg = message.toLowerCase();

    if (CRISIS_KEYWORDS.some(keyword => lowerMsg.includes(keyword))) {
        return 'crisis';
    }
    if (HIGH_STRESS_KEYWORDS.some(keyword => lowerMsg.includes(keyword))) {
        return 'high';
    }
    return 'normal';
}
// Ask the backend to proxy Gemini. Pass session and recent conversation for context.
export async function askGemini(sessionId, conversationHistory = [], userMessage = '') {
    try {
        const payload = {
            session_id: sessionId,
            // backend expects conversation_history array of { role, content }
            conversation_history: conversationHistory.slice(-8).map(m => ({ role: m.role, content: m.content })),
            prompt: userMessage
        };

        const res = await fetch('/api/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        const data = await res.json().catch(() => null);
        if (!res.ok) {
            const err = (data && data.error) ? data.error : 'Chat backend error';
            throw new Error(err);
        }

        // Expect backend to return { response, session_id, message_id }
        return data;
    } catch (err) {
        throw err;
    }
}

// Fetch stored chat history for a session from the backend
export async function getChatHistory(sessionId) {
    if (!sessionId) return [];
    try {
        const res = await fetch(`/api/chat/history?session_id=${encodeURIComponent(sessionId)}`);
        if (!res.ok) return [];
        const data = await res.json().catch(() => ({}));
        // backend returns { session_id, messages: [...] }
        return Array.isArray(data.messages) ? data.messages : [];
    } catch (err) {
        return [];
    }
}

import React, { useState, useRef, useEffect } from 'react';
import { detectStressLevel, askGemini, getChatHistory } from '../lib/gemini';

// Emergency Resources
const EMERGENCY_RESOURCES = {
  crisis: {
    title: "🚨 IMMEDIATE CRISIS SUPPORT",
    resources: [
      { name: "National Suicide Prevention Lifeline", number: "988", url: "https://988lifeline.org" },
      { name: "Crisis Text Line", number: "Text HOME to 741741", url: "https://www.crisistextline.org" },
      { name: "International Association for Suicide Prevention", url: "https://www.iasp.info/resources/Crisis_Centres/" },
      { name: "Emergency Services", number: "911 (US) or Local Emergency", url: "" }
    ]
  },
  high: {
    title: "⚠️ HIGH STRESS SUPPORT RESOURCES",
    resources: [
      { name: "SAMHSA National Helpline", number: "1-800-662-4357", url: "https://www.samhsa.gov/find-help/national-helpline" },
      { name: "Mental Health America", url: "https://www.mhanational.org" },
      { name: "NAMI Helpline", number: "1-800-950-NAMI", url: "https://www.nami.org/help" }
    ]
  }
};

// Therapist Recommendations - Based on conditions and preferences
const THERAPIST_RECOMMENDATIONS = {
  anxiety: [
    { name: "Dr. Emily Patterson", specialization: "Anxiety Disorders", rating: 4.9, reviews: 156, type: "CBT Specialist", price: "$120/session" },
    { name: "Dr. Michael Chen", specialization: "Panic Disorder & Phobias", rating: 4.8, reviews: 142, type: "Behavioral Therapist", price: "$110/session" },
    { name: "Dr. Sarah Williams", specialization: "Social Anxiety", rating: 4.7, reviews: 98, type: "Psychotherapist", price: "$100/session" }
  ],
  depression: [
    { name: "Dr. James Rodriguez", specialization: "Clinical Depression", rating: 4.9, reviews: 201, type: "Psychologist", price: "$130/session" },
    { name: "Dr. Lisa Thompson", specialization: "Mood Disorders", rating: 4.8, reviews: 175, type: "Psychiatrist", price: "$140/session" },
    { name: "Dr. Robert Kim", specialization: "Depression Recovery", rating: 4.7, reviews: 123, type: "Therapist", price: "$115/session" }
  ],
  stress: [
    { name: "Dr. Amanda Foster", specialization: "Stress Management", rating: 4.9, reviews: 189, type: "Counselor", price: "$95/session" },
    { name: "Dr. David Martinez", specialization: "Burnout Recovery", rating: 4.8, reviews: 167, type: "Life Coach Therapist", price: "$105/session" },
    { name: "Dr. Jennifer Park", specialization: "Corporate Stress", rating: 4.6, reviews: 134, type: "Wellness Coach", price: "$90/session" }
  ],
  general: [
    { name: "Dr. Victoria Hayes", specialization: "General Therapy", rating: 4.8, reviews: 224, type: "Licensed Therapist", price: "$110/session" },
    { name: "Dr. Christopher Bell", specialization: "Mental Wellness", rating: 4.7, reviews: 198, type: "Counselor", price: "$100/session" },
    { name: "Dr. Rachel Green", specialization: "Holistic Support", rating: 4.9, reviews: 212, type: "Psychotherapist", price: "$120/session" }
  ]
};

import Navigation from '../components/Navigation';
import Footer from '../components/Footer';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Badge } from '../components/ui/badge';
import { ScrollArea } from '../components/ui/scroll-area';
import { Send, Bot, User, Brain, Heart, Loader2, AlertCircle, Phone, Star, MessageSquare } from 'lucide-react';

const Chat = () => {
  const [messages, setMessages] = useState([
    {
      id: 1,
      type: 'bot',
      content: "Hello! I'm your AI Mental Health Assistant. I'm here to provide emotional support, guidance, and coping strategies. How are you feeling today?",
      timestamp: new Date()
    }
  ]);
  const [sessionId, setSessionId] = useState(null);
  const [conversationHistory, setConversationHistory] = useState([
    { role: 'assistant', content: "Hello! I'm your AI Mental Health Assistant. I'm here to provide emotional support, guidance, and coping strategies. How are you feeling today?" }
  ]);
  const [isTyping, setIsTyping] = useState(false);
  const [inputMessage, setInputMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef(null);

  // Mock user profile for demonstration
  const mockUserProfile = {
    mbtiType: 'INFP',
    assessmentResults: {
      phq9: { score: 8, level: 'Mild' },
      gad7: { score: 12, level: 'Moderate' },
      ghq: { score: 18, level: 'Mild Distress' }
    },
    preferences: ['anxiety management', 'stress reduction', 'self-care']
  };

  // Determine therapist type based on user message
  const getTherapistCategory = (message) => {
    const lowerMsg = message.toLowerCase();
    if (lowerMsg.includes('anxious') || lowerMsg.includes('anxiety') || lowerMsg.includes('panic')) return 'anxiety';
    if (lowerMsg.includes('depressed') || lowerMsg.includes('depression') || lowerMsg.includes('sad') || lowerMsg.includes('down')) return 'depression';
    if (lowerMsg.includes('stress') || lowerMsg.includes('overwhelm') || lowerMsg.includes('pressure')) return 'stress';
    return 'general';
  };

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // Load session and history on mount
  useEffect(() => {
    const load = async () => {
      let sid = localStorage.getItem('psych_sync_session_id');
      if (!sid) {
        sid = `sess_${Date.now()}_${Math.floor(Math.random() * 100000)}`;
        localStorage.setItem('psych_sync_session_id', sid);
        setSessionId(sid);
        return;
      }
      setSessionId(sid);
      // fetch history from backend
      const history = await getChatHistory(sid);
      if (history && history.length > 0) {
        // map backend roles to UI messages
        const uiMessages = history.map((m, idx) => {
          if (m.role === 'support') return { id: idx + 1, type: 'support', ...m };
          return {
            id: idx + 1,
            type: m.role === 'user' ? 'user' : 'bot',
            content: m.content,
            timestamp: m.timestamp ? new Date(m.timestamp) : new Date()
          };
        });
        setMessages(uiMessages);
        // ensure conversation history is the raw role/content list
        setConversationHistory(history.map(h => ({ role: h.role, content: h.content })));
      }
    };
    load();
  }, []);

  // Ethical Safeguards Component
  const EthicalSafeguardsSection = () => (
    <Card className="mb-6 bg-gradient-to-r from-amber-50 to-orange-50 border-amber-200">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg text-amber-900">
          <AlertCircle className="h-5 w-5" />
          Ethical Safeguards & Support Information
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid md:grid-cols-2 gap-4 text-sm">
          <div className="space-y-2">
            <div className="flex items-start gap-2">
              <span className="text-lg">✅</span>
              <p><strong>Non-Clinical Support:</strong> I provide emotional support, not medical diagnosis or treatment.</p>
            </div>
            <div className="flex items-start gap-2">
              <span className="text-lg">✅</span>
              <p><strong>Professional Help:</strong> Serious concerns should be discussed with a licensed therapist.</p>
            </div>
          </div>
          <div className="space-y-2">
            <div className="flex items-start gap-2">
              <span className="text-lg">✅</span>
              <p><strong>Confidential:</strong> Your conversations are private and secure.</p>
            </div>
            <div className="flex items-start gap-2">
              <span className="text-lg">✅</span>
              <p><strong>Crisis Support:</strong> In emergencies, call 988 or emergency services.</p>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );

  // Therapist Recommendation Tiles Component
  const TherapistTiles = ({ therapists }) => (
    <div className="mt-6 w-full">
      <h3 className="font-semibold text-lg mb-4 text-gray-900">Recommended Therapists</h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {therapists.map((therapist, idx) => (
          <Card key={idx} className="hover:shadow-lg transition-shadow border-blue-200 bg-white">
            <CardHeader className="pb-3">
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <CardTitle className="text-base text-blue-900">{therapist.name}</CardTitle>
                  <CardDescription className="text-xs mt-1">{therapist.type}</CardDescription>
                </div>
              </div>
              <Badge className="w-fit bg-yellow-100 text-yellow-800 border-yellow-300">
                <Star className="h-3 w-3 mr-1" fill="currentColor" />
                {therapist.rating} ({therapist.reviews} reviews)
              </Badge>
            </CardHeader>
            <CardContent className="pb-3">
              <div className="space-y-2 text-sm">
                <p className="text-gray-700"><strong>Specialization:</strong> {therapist.specialization}</p>
                <p className="text-green-700 font-semibold">{therapist.price}</p>
              </div>
            </CardContent>
            <div className="px-4 pb-4">
              <Button className="w-full bg-blue-600 hover:bg-blue-700 text-white text-sm">
                <MessageSquare className="h-4 w-4 mr-2" />
                Schedule Consultation
              </Button>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );

  // Render resources or self-help suggestions based on detected level and severity
  const renderResources = (level, severity, therapists = []) => {
    // Crisis -> show emergency resources with phone numbers
    if (level === 'crisis' || (severity && severity.toLowerCase() === 'severe')) {
      const resourceData = EMERGENCY_RESOURCES.crisis;
      return (
        <Card className="mb-4 bg-red-50 border-red-200">
          <CardHeader className="pb-3">
            <CardTitle className="text-lg text-red-700">{resourceData.title}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {resourceData.resources.map((resource, idx) => (
              <div key={idx} className="p-3 bg-white rounded border border-red-200">
                <div className="font-semibold text-sm text-red-700">{resource.name}</div>
                {resource.number && <div className="text-sm text-gray-700 flex items-center gap-2"><Phone size={14} /> {resource.number}</div>}
                {resource.url && <a href={resource.url} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline text-sm">Learn More →</a>}
              </div>
            ))}
          </CardContent>
        </Card>
      );
    }

    // High stress or moderate severity -> suggest therapist tiles (no emergency numbers)
    if (level === 'high' || (severity && severity.toLowerCase() === 'moderate')) {
      return (
        <Card className="mb-4 bg-yellow-50 border-yellow-200">
          <CardHeader>
            <CardTitle className="text-lg text-yellow-800">Supportive Resources & Referrals</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground mb-3">Based on what you've shared, here are some supportive resources and recommended therapists you can consider.</p>
            <TherapistTiles therapists={therapists} />
          </CardContent>
        </Card>
      );
    }

    // Normal / Mild -> provide self-help suggestions and gentle therapy recommendations without doctor contact
    return (
      <Card className="mb-4 bg-green-50 border-green-200">
        <CardHeader>
          <CardTitle className="text-lg text-green-800">Self-Help Suggestions</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="list-disc list-inside text-sm space-y-2">
            <li>Try a 5-minute mindfulness breathing exercise (inhale 4s, hold 4s, exhale 6s).</li>
            <li>Use CBT techniques: write down one thought, one evidence for it, one alternative.</li>
            <li>Improve sleep hygiene: fixed bedtime, limit screens 1 hour before bed.</li>
            <li>Short physical activity: 10–20 minutes walk to reduce stress.</li>
            <li>If you'd like, I can suggest therapists for ongoing support (no emergency numbers provided).</li>
          </ul>
          <div className="mt-4">
            <TherapistTiles therapists={therapists} />
          </div>
        </CardContent>
      </Card>
    );
  };

  // Ask backend for a context-aware response. Returns { response, session_id, message_id }
  const generatePersonalizedResponse = async (userMessage) => {
    try {
      const res = await askGemini(sessionId, conversationHistory, userMessage);
      if (!res || !res.response) {
        return { response: "I understand you're going through something difficult. I'm having trouble connecting to my assistant right now. Please consider reaching out to a trusted person or professional for immediate support.", session_id: res?.session_id || sessionId };
      }
      return { response: res.response, session_id: res.session_id || sessionId, message_id: res.message_id };
    } catch (err) {
      return { response: "I'm here to support you. I'm having some technical trouble right now. If you feel unsafe or in crisis, please call emergency services or a crisis line immediately.", session_id: sessionId };
    }
  };


  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!inputMessage.trim() || isLoading) return;

    const userText = inputMessage.trim();

    // add user message to both UI and conversationHistory
    const userUiMessage = {
      id: messages.length + 1,
      type: 'user',
      content: userText,
      timestamp: new Date()
    };

    setMessages(prev => [...prev, userUiMessage]);
    setConversationHistory(prev => [...prev, { role: 'user', content: userText }]);
    setInputMessage('');
    setIsLoading(true);
    setIsTyping(true);

    // detect stress and show support card inline
    const stressLevel = detectStressLevel(userText);
    const therapistCategory = getTherapistCategory(userText);
    const severity = mockUserProfile?.assessmentResults?.phq9?.level || null;
    const therapists = THERAPIST_RECOMMENDATIONS[therapistCategory] || THERAPIST_RECOMMENDATIONS.general;

    const supportMessage = {
      id: messages.length + 2,
      type: 'support',
      stressLevel,
      severity,
      therapists,
      timestamp: new Date()
    };
    setMessages(prev => [...prev, supportMessage]);

    try {
      const { response, session_id } = await generatePersonalizedResponse(userText);

      // persist session id
      if (session_id) {
        localStorage.setItem('psych_sync_session_id', session_id);
        setSessionId(session_id);
      }

      // add assistant to conversationHistory
      setConversationHistory(prev => [...prev, { role: 'assistant', content: response }]);

      // Streaming effect: append characters one by one
      const botMessageId = Date.now();
      const botUiMessage = { id: botMessageId, type: 'bot', content: '', timestamp: new Date() };
      setMessages(prev => [...prev, botUiMessage]);

      let index = 0;
      const text = response || "I'm here to listen.";
      const speed = 15; // ms per char
      await new Promise((resolve) => {
        const interval = setInterval(() => {
          index += 1;
          setMessages(prev => prev.map(m => m.id === botMessageId ? { ...m, content: text.slice(0, index) } : m));
          if (index >= text.length) {
            clearInterval(interval);
            resolve();
          }
        }, speed);
      });

    } catch (error) {
      const errorMessage = {
        id: messages.length + 3,
        type: 'bot',
        content: "I apologize, but I'm having trouble responding right now. If you feel unsafe, please call emergency services or a crisis line.",
        timestamp: new Date()
      };
      setMessages(prev => [...prev, errorMessage]);
    } finally {
      setIsTyping(false);
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-50 flex flex-col">
      <Navigation />

      <main className="pt-20 sm:pt-24 pb-4 flex-1 flex flex-col">
        <div className="container mx-auto px-3 sm:px-4 max-w-6xl flex-1 flex flex-col">
          {/* Header */}
          <div className="text-center mb-4 sm:mb-6">
            <div className="flex items-center justify-center gap-2 mb-2 sm:mb-4 flex-wrap">
              <Bot className="h-6 w-6 sm:h-8 sm:w-8 text-blue-500" />
              <h1 className="text-2xl sm:text-3xl md:text-4xl font-bold text-gray-900">AI Mental Health Assistant</h1>
            </div>
            <p className="text-sm sm:text-base text-muted-foreground max-w-2xl mx-auto">
              Get personalized support and guidance for your mental health journey
            </p>
          </div>

          {/* Ethical Safeguards Section - Mobile Responsive */}
          <EthicalSafeguardsSection />

          {/* User Profile Info */}
          {mockUserProfile && (
            <Card className="mb-4 sm:mb-6 bg-gradient-to-r from-blue-50 to-purple-50 border-blue-200">
              <CardHeader className="pb-2 sm:pb-3">
                <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
                  <Brain className="h-4 w-4 sm:h-5 sm:w-5" />
                  Personalized Session Active
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex flex-wrap gap-2 mb-3">
                  <Badge variant="secondary" className="text-xs sm:text-sm">MBTI: {mockUserProfile.mbtiType}</Badge>
                  <Badge variant="outline" className="text-xs sm:text-sm">Depression: {mockUserProfile.assessmentResults.phq9.level}</Badge>
                  <Badge variant="outline" className="text-xs sm:text-sm">Anxiety: {mockUserProfile.assessmentResults.gad7.level}</Badge>
                </div>
                <p className="text-xs sm:text-sm text-muted-foreground">
                  I'll provide guidance tailored to your personality type and assessment results.
                </p>
              </CardContent>
            </Card>
          )}

          {/* Main Chat Card - Responsive */}
          <Card className="flex-1 flex flex-col mb-4 sm:mb-6">
            <CardHeader className="pb-3 sm:pb-4">
              <CardTitle className="flex items-center gap-2 text-lg sm:text-xl">
                <Heart className="h-5 w-5 sm:h-6 sm:w-6 text-red-500" />
                Mental Health Chat
              </CardTitle>
              <CardDescription className="text-xs sm:text-sm">
                Share your thoughts and feelings in a safe, supportive environment
              </CardDescription>
            </CardHeader>

            <CardContent className="flex-1 flex flex-col p-0">
              <ScrollArea className="flex-1 p-3 sm:p-4">
                <div className="space-y-3 sm:space-y-4">
                  {messages.map((message) => (
                    <div key={message.id}>
                      {message.type === 'support' ? (
                        <div className="px-1 sm:px-0">
                          {renderResources(message.stressLevel, message.severity, message.therapists)}
                        </div>
                      ) : (
                        <div
                          className={`flex ${message.type === 'user' ? 'justify-end' : 'justify-start'}`}
                        >
                          <div
                            className={`max-w-[85%] sm:max-w-[75%] rounded-lg p-3 sm:p-4 ${message.type === 'user'
                              ? 'bg-blue-600 text-white'
                              : 'bg-gray-100 text-gray-900'
                              }`}
                          >
                            <div className="flex items-start gap-2">
                              {message.type === 'bot' && <Bot className="h-4 w-4 mt-1 flex-shrink-0" />}
                              {message.type === 'user' && <User className="h-4 w-4 mt-1 flex-shrink-0" />}
                              <div className="flex-1 min-w-0">
                                <p className="text-xs sm:text-sm break-words">{message.content}</p>
                                <p className={`text-xs mt-1 ${message.type === 'user' ? 'text-blue-100' : 'text-gray-500'
                                  }`}>
                                  {message.timestamp.toLocaleTimeString()}
                                </p>
                              </div>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}

                  {isTyping && (
                    <div className="flex justify-start">
                      <div className="bg-gray-100 rounded-lg p-3 sm:p-4 max-w-[85%] sm:max-w-[75%]">
                        <div className="flex items-center gap-2">
                          <Bot className="h-4 w-4" />
                          <span className="text-xs sm:text-sm text-gray-600">Thinking
                            <span className="inline-block ml-1 animate-pulse">...</span>
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  <div ref={messagesEndRef} />
                </div>
              </ScrollArea>

              {/* Message Input - Responsive */}
              <div className="p-3 sm:p-4 border-t">
                <form onSubmit={handleSendMessage} className="flex gap-2">
                  <Input
                    value={inputMessage}
                    onChange={(e) => setInputMessage(e.target.value)}
                    placeholder="Type your message..."
                    className="flex-1 text-xs sm:text-sm"
                    disabled={isLoading}
                  />
                  <Button type="submit" disabled={isLoading || !inputMessage.trim()} className="px-2 sm:px-4">
                    <Send className="h-4 w-4" />
                  </Button>
                </form>
                <p className="text-xs text-muted-foreground mt-2 text-center">
                  💡 This AI provides support but is <strong>NOT a replacement for professional therapy</strong>
                </p>
              </div>
            </CardContent>
          </Card>

          {/* API is proxied through backend; no client API key required */}

          {/* Quick Action Buttons - Fully Responsive */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 sm:gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setInputMessage("I'm feeling anxious")}
              className="text-xs sm:text-sm"
            >
              😰 Anxious
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setInputMessage("I'm feeling down")}
              className="text-xs sm:text-sm"
            >
              😢 Sad
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setInputMessage("I'm stressed")}
              className="text-xs sm:text-sm"
            >
              😣 Stressed
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setInputMessage("I need coping strategies")}
              className="text-xs sm:text-sm"
            >
              🆘 Help
            </Button>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
};

export default Chat;
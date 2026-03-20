import { useState, useRef, useEffect } from "react";

type Message = { role: "user" | "assistant"; content: string };
type Conversation = {
  id: string;
  title: string;
  messages: Message[];
  createdAt: number;
};
type MemorizedInfo = Record<string, string>;

export default function Home() {
  const [input, setInput] = useState("");
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [currentConversationId, setCurrentConversationId] =
    useState<string>("");
  const [loading, setLoading] = useState(false);
  const [memorizedInfo, setMemorizedInfo] = useState<MemorizedInfo>({});
  const controllerRef = useRef<AbortController | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Load conversations and memorized info from localStorage on mount
  useEffect(() => {
    const saved = localStorage.getItem("julius-conversations");
    const savedMemory = localStorage.getItem("julius-memory");

    if (saved) {
      const parsed = JSON.parse(saved);
      setConversations(parsed);
      if (parsed.length > 0) {
        setCurrentConversationId(parsed[0].id);
      }
    } else {
      createNewConversation();
    }

    if (savedMemory) {
      setMemorizedInfo(JSON.parse(savedMemory));
    }
  }, []);

  // Save conversations to localStorage
  useEffect(() => {
    localStorage.setItem("julius-conversations", JSON.stringify(conversations));
  }, [conversations]);

  // Save memorized info to localStorage
  useEffect(() => {
    localStorage.setItem("julius-memory", JSON.stringify(memorizedInfo));
  }, [memorizedInfo]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  const generateTitleFromMessage = (content: string): string => {
    const cleaned = content.replace(/\n/g, " ").trim();
    return cleaned.length > 50 ? cleaned.substring(0, 50) + "..." : cleaned;
  };

  const extractAndMemorizeInfo = (text: string) => {
    const patterns = [
      {
        key: "prénom",
        regex:
          /(?:je m'appelle|mon prénom est|c'est|appelle[s]?-moi|suis)\s+([A-Za-zÀ-ÿ]+)(?:\s|[.,]|$)/i,
      },
      {
        key: "nom",
        regex:
          /(?:mon nom est|mon nom de famille est|mon dernier nom est|mon patronyme est)\s+([A-Za-zÀ-ÿ]+)/i,
      },
      {
        key: "âge",
        regex:
          /(?:j'ai|j'en ai|je suis âgé de|j'ai actuellement)\s+(\d{1,3})\s*(?:ans|year|yo|années)/i,
      },
      {
        key: "ville",
        regex:
          /(?:j'habite|je suis de|je viens de|ma ville c'est|j'habite à|je vis à|habite)\s+([A-Za-zÀ-ÿ]{2,})(?:[.,]|$)/i,
      },
      {
        key: "emploi",
        regex:
          /(?:je travaille comme|je suis\s+(?!de|pour)|mon emploi est|mon boulot est|je fais)\s+(?:un|une|de la)?\s*([A-Za-zÀ-ÿ\s]{2,}?)(?:[.,]|$)/i,
      },
      {
        key: "compétence",
        regex:
          /(?:je sais|je maîtrise|je connais|je parle|je pratique)\s+([A-Za-zÀ-ÿ\s]+?)(?:[.,]|$)/i,
      },
      {
        key: "passion",
        regex:
          /(?:j'aime|j'adore|ma passion c'est|je suis passionné par|j'aime bien|j'aime vraiment)\s+([A-Za-zÀ-ÿ\s]+?)(?:[.,]|$)/i,
      },
      {
        key: "expérience",
        regex:
          /(?:j'ai\s+\d+\s+ans\s+d'expérience|je travaille depuis|je suis|j'ai travaillé\s+\d+\s+ans)\s+([A-Za-zÀ-ÿ\s]+?)(?:[.,]|$)/i,
      },
    ];

    const newInfo = { ...memorizedInfo };
    let changed = false;

    for (const { key, regex } of patterns) {
      const match = text.match(regex);
      if (match && match[1]) {
        const value = match[1].trim().replace(/\s+/g, " ");
        if (value.length > 1) {
          if (!newInfo[key] || value.length > newInfo[key].length) {
            newInfo[key] = value;
            changed = true;
          }
        }
      }
    }

    if (changed) {
      setMemorizedInfo(newInfo);
    }
  };

  const createNewConversation = () => {
    const newId = Date.now().toString();
    const newConv: Conversation = {
      id: newId,
      title: "Nouvelle conversation",
      messages: [],
      createdAt: Date.now(),
    };
    setConversations([newConv, ...conversations]);
    setCurrentConversationId(newId);
  };

  const getCurrentConversation = (): Conversation | undefined => {
    return conversations.find((c) => c.id === currentConversationId);
  };

  const getCurrentMessages = (): Message[] => {
    return getCurrentConversation()?.messages || [];
  };

  const updateCurrentConversation = (
    updater: (c: Conversation) => Conversation,
  ) => {
    setConversations(
      conversations.map((c) =>
        c.id === currentConversationId ? updater(c) : c,
      ),
    );
  };

  const deleteConversation = (id: string) => {
    const remaining = conversations.filter((c) => c.id !== id);
    setConversations(remaining);
    if (currentConversationId === id) {
      setCurrentConversationId(remaining.length > 0 ? remaining[0].id : "");
      if (remaining.length === 0) {
        createNewConversation();
      }
    }
  };

  const sendMessage = async (e?: any) => {
    e?.preventDefault();
    if (!input.trim()) return;

    const messages = getCurrentMessages();
    const userMsg: Message = { role: "user", content: input };
    const newMessages = [...messages, userMsg];

    extractAndMemorizeInfo(input);

    if (messages.length === 0) {
      updateCurrentConversation((c) => ({
        ...c,
        messages: newMessages,
        title: generateTitleFromMessage(input),
      }));
    } else {
      updateCurrentConversation((c) => ({ ...c, messages: newMessages }));
    }

    setInput("");
    setLoading(true);

    let allMessages = [...newMessages];

    try {
      controllerRef.current = new AbortController();
      const res = await fetch("/api/chatbot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: newMessages,
          memorizedInfo: memorizedInfo,
        }),
        signal: controllerRef.current.signal,
      });

      if (!res.ok) {
        const err = await res.text();
        throw new Error(err || "API error");
      }

      const reader = res.body!.getReader();
      const decoder = new TextDecoder();
      let assistantText = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value, { stream: true });
        const parts = chunk.split(/\n\n/);
        for (const part of parts) {
          if (!part.trim()) continue;
          const line = part.replace(/^data: /, "").trim();
          if (line === "[DONE]") {
            setLoading(false);
            controllerRef.current = null;
            break;
          }

          try {
            const parsed = JSON.parse(line);
            if (parsed.type === "delta" && parsed.content) {
              assistantText += parsed.content;

              if (
                allMessages.length === 0 ||
                allMessages[allMessages.length - 1].role !== "assistant"
              ) {
                allMessages = [
                  ...allMessages,
                  { role: "assistant", content: assistantText },
                ];
              } else {
                allMessages[allMessages.length - 1] = {
                  role: "assistant",
                  content: assistantText,
                };
              }

              updateCurrentConversation((c) => ({
                ...c,
                messages: allMessages,
              }));
            }
          } catch (err) {
            // ignore
          }
        }
      }
    } catch (err: any) {
      console.error(err);
      setLoading(false);
    }
  };

  const currentMessages = getCurrentMessages();

  useEffect(() => {
    scrollToBottom();
  }, [currentMessages, loading]);

  return (
    <>
      <style suppressHydrationWarning>{`
        * {
          margin: 0;
          padding: 0;
          box-sizing: border-box;
        }

        body {
          background: #f8f9fa;
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
          color: #2c3e50;
          min-height: 100vh;
        }

        .app-container {
          display: flex;
          height: 100vh;
          background: #ffffff;
        }

        .sidebar {
          width: 280px;
          background: #f8f9fa;
          border-right: 1px solid #e8ecf0;
          display: flex;
          flex-direction: column;
          overflow: hidden;
        }

        .sidebar-header {
          padding: 20px;
          border-bottom: 1px solid #e8ecf0;
        }

        .new-chat-btn {
          width: 100%;
          background: #0055cc;
          color: #ffffff;
          border: none;
          border-radius: 8px;
          padding: 10px 16px;
          font-size: 14px;
          font-weight: 600;
          cursor: pointer;
          transition: all 0.2s ease;
        }

        .new-chat-btn:hover {
          background: #0045a7;
        }

        .new-chat-btn:active {
          background: #003f93;
        }

        .conversations-list {
          flex: 1;
          overflow-y: auto;
          padding: 8px;
        }

        .conversation-item {
          padding: 12px 16px;
          margin-bottom: 8px;
          background: transparent;
          border: 1px solid transparent;
          border-radius: 8px;
          cursor: pointer;
          transition: all 0.2s ease;
          display: flex;
          justify-content: space-between;
          align-items: center;
        }

        .conversation-item:hover {
          background: #e8ecf0;
        }

        .conversation-item.active {
          background: #0055cc;
          border-color: #0055cc;
        }

        .conversation-item-text {
          flex: 1;
          min-width: 0;
        }

        .conversation-item-title {
          font-size: 13px;
          font-weight: 600;
          color: #2c3e50;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          margin-bottom: 4px;
        }

        .conversation-item.active .conversation-item-title {
          color: #ffffff;
        }

        .conversation-item-date {
          font-size: 12px;
          color: #8b95a8;
        }

        .conversation-item.active .conversation-item-date {
          color: #e0e8f0;
        }

        .conversation-item-delete {
          background: none;
          border: none;
          color: #8b95a8;
          font-size: 16px;
          cursor: pointer;
          padding: 4px 8px;
          transition: all 0.2s ease;
          margin-left: 8px;
        }

        .conversation-item:hover .conversation-item-delete {
          color: #d1453b;
        }

        .conversation-item.active .conversation-item-delete {
          color: #ffffff;
        }

        .conversation-item.active .conversation-item-delete:hover {
          color: #fde2e2;
        }

        .main-container {
          flex: 1;
          display: flex;
          flex-direction: column;
          background: #ffffff;
        }

        .header {
          padding: 20px 40px;
          border-bottom: 1px solid #e8ecf0;
          display: flex;
          align-items: center;
          justify-content: space-between;
        }

        .header h1 {
          font-size: 28px;
          font-weight: 700;
          color: #1a2332;
          letter-spacing: -0.5px;
        }

        .header p {
          font-size: 13px;
          color: #8b95a8;
          margin-top: 4px;
          font-weight: 500;
          letter-spacing: 0.3px;
          text-transform: uppercase;
        }

        .messages-container {
          flex: 1;
          overflow-y: auto;
          padding: 32px 40px;
          display: flex;
          flex-direction: column;
          gap: 20px;
          scroll-behavior: smooth;
          background: #f8f9fa;
        }

        .messages-container::-webkit-scrollbar {
          width: 6px;
        }

        .messages-container::-webkit-scrollbar-track {
          background: transparent;
        }

        .messages-container::-webkit-scrollbar-thumb {
          background: #d0d7de;
          border-radius: 3px;
        }

        .messages-container::-webkit-scrollbar-thumb:hover {
          background: #bdc3c9;
        }

        .empty-state {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          height: 100%;
          text-align: center;
        }

        .empty-state p {
          font-size: 18px;
          font-weight: 600;
          color: #2c3e50;
          margin-bottom: 8px;
        }

        .empty-state span {
          font-size: 14px;
          color: #8b95a8;
        }

        .message {
          display: flex;
          animation: slideIn 0.3s ease-out;
        }

        .message.user {
          justify-content: flex-end;
        }

        .message.assistant {
          justify-content: flex-start;
        }

        .message-content {
          max-width: 65%;
          padding: 14px 18px;
          border-radius: 12px;
          line-height: 1.6;
          word-wrap: break-word;
          font-size: 15px;
        }

        .message.user .message-content {
          background: #0055cc;
          color: #ffffff;
          border-radius: 12px 12px 2px 12px;
          box-shadow: 0 1px 4px rgba(0, 0, 0, 0.1);
        }

        .message.assistant .message-content {
          background: #ffffff;
          color: #2c3e50;
          border: 1px solid #e8ecf0;
          border-radius: 12px 12px 12px 2px;
          box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
        }

        .typing-indicator {
          display: flex;
          gap: 5px;
          align-items: center;
          padding: 12px 18px;
          background: #ffffff;
          border: 1px solid #e8ecf0;
          border-radius: 12px 12px 12px 2px;
          box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
        }

        .typing-dot {
          width: 6px;
          height: 6px;
          border-radius: 50%;
          background: #cbd5e0;
          animation: pulse 1.2s infinite;
        }

        .typing-dot:nth-child(2) {
          animation-delay: 0.2s;
        }

        .typing-dot:nth-child(3) {
          animation-delay: 0.4s;
        }

        @keyframes pulse {
          0%, 60%, 100% {
            opacity: 0.4;
          }
          30% {
            opacity: 1;
          }
        }

        .input-area {
          background: #ffffff;
          padding: 24px 40px;
          border-top: 1px solid #e8ecf0;
          display: flex;
          gap: 12px;
          align-items: flex-end;
        }

        .input-area form {
          display: flex;
          gap: 12px;
          width: 100%;
        }

        .input-field {
          flex: 1;
          background: #f6f8fa;
          border: 1px solid #d0d7de;
          border-radius: 8px;
          padding: 11px 16px;
          color: #2c3e50;
          font-size: 15px;
          font-family: inherit;
          resize: none;
          max-height: 100px;
          transition: all 0.2s ease;
        }

        .input-field:focus {
          outline: none;
          background: #ffffff;
          border-color: #0055cc;
          box-shadow: 0 0 0 3px rgba(0, 85, 204, 0.08);
        }

        .input-field::placeholder {
          color: #8b95a8;
        }

        .send-btn {
          background: #0055cc;
          border: none;
          color: #ffffff;
          padding: 10px 24px;
          border-radius: 8px;
          cursor: pointer;
          font-size: 14px;
          font-weight: 600;
          transition: all 0.2s ease;
          height: 44px;
          display: flex;
          align-items: center;
          justify-content: center;
          min-width: 100px;
          box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
        }

        .send-btn:hover:not(:disabled) {
          background: #0045a7;
          box-shadow: 0 2px 6px rgba(0, 85, 204, 0.2);
        }

        .send-btn:active:not(:disabled) {
          background: #003f93;
        }

        .send-btn:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }

        @keyframes slideIn {
          from {
            opacity: 0;
            transform: translateY(8px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }

        @media (max-width: 768px) {
          .sidebar {
            display: none;
          }

          .message-content {
            max-width: 80%;
          }

          .header {
            padding: 24px 20px;
          }

          .header h1 {
            font-size: 24px;
          }

          .messages-container {
            padding: 20px;
          }

          .input-area {
            padding: 16px 20px;
          }
        }
      `}</style>

      <div className="app-container">
        {/* Sidebar */}
        <div className="sidebar">
          <div className="sidebar-header">
            <button className="new-chat-btn" onClick={createNewConversation}>
              + Nouvelle conversation
            </button>
          </div>
          <div className="conversations-list">
            {conversations.map((conv) => (
              <div
                key={conv.id}
                className={`conversation-item ${
                  conv.id === currentConversationId ? "active" : ""
                }`}
                onClick={() => setCurrentConversationId(conv.id)}
              >
                <div className="conversation-item-text">
                  <div className="conversation-item-title">{conv.title}</div>
                  <div className="conversation-item-date">
                    {new Date(conv.createdAt).toLocaleDateString("fr-FR", {
                      month: "short",
                      day: "numeric",
                    })}
                  </div>
                </div>
                <button
                  className="conversation-item-delete"
                  onClick={(e) => {
                    e.stopPropagation();
                    deleteConversation(conv.id);
                  }}
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Main Chat Area */}
        <div className="main-container">
          <div className="header">
            <div>
              <h1>Julius</h1>
              <p>Powered by OpenRouter</p>
            </div>
          </div>

          <div className="messages-container">
            {currentMessages.length === 0 ? (
              <div className="empty-state">
                <p>Commencer une conversation</p>
                <span>Écrivez votre message ci-dessous pour commencer</span>
              </div>
            ) : (
              <>
                {currentMessages.map((m, i) => (
                  <div key={i} className={`message ${m.role}`}>
                    <div className="message-content">{m.content}</div>
                  </div>
                ))}
                {loading && (
                  <div className="message assistant">
                    <div className="typing-indicator">
                      <div className="typing-dot"></div>
                      <div className="typing-dot"></div>
                      <div className="typing-dot"></div>
                    </div>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </>
            )}
          </div>

          <div className="input-area">
            <form onSubmit={sendMessage}>
              <input
                className="input-field"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Tapez votre message..."
                disabled={loading}
              />
              <button
                className="send-btn"
                type="submit"
                disabled={loading || !input.trim()}
              >
                Envoyer
              </button>
            </form>
          </div>
        </div>
      </div>
    </>
  );
}

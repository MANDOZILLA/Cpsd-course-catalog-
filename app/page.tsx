"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import type { Course } from "@/lib/types";

const INITIAL_MESSAGE = {
  role: "assistant" as const,
  content:
    "Hi! Ask me anything about CRLS courses — like 'what AP classes can I take as a junior?' or 'what are the prereqs for AP Calc?'",
};

function getLevelClass(level: string): string {
  if (level === "AP") return "tag tag-ap";
  if (level.startsWith("Honors")) return "tag tag-honors";
  return "tag tag-regular";
}

function CourseCard({ course }: { course: Course }) {
  const [expanded, setExpanded] = useState(false);
  const hasLongDesc = course.description.length > 120;

  return (
    <div className="course-card">
      <div className="card-header">
        <span className="course-id-badge">{course.id}</span>
        <span className="course-title">{course.title}</span>
      </div>

      <div className="card-meta">
        <span className="tag tag-department">{course.department}</span>
        {course.level && (
          <span className={getLevelClass(course.level)}>{course.level}</span>
        )}
        {course.earnedCollegeCredit && (
          <span className="tag tag-college">College Credit</span>
        )}
      </div>

      <div className="card-info">
        {course.grades.length > 0 && (
          <span className="card-info-item">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
              <circle cx="9" cy="7" r="4" />
              <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
              <path d="M16 3.13a4 4 0 0 1 0 7.75" />
            </svg>
            Gr. {course.grades.join(", ")}
          </span>
        )}
        {course.credits > 0 && (
          <span className="card-info-item">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="10" />
              <polyline points="12 6 12 12 16 14" />
            </svg>
            {course.credits} cr
          </span>
        )}
        {course.classType && (
          <span className="card-info-item">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
              <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
            </svg>
            {course.classType}
          </span>
        )}
      </div>

      {course.prereqs && (
        <div className="prereqs">
          <strong>Prereqs:</strong> {course.prereqs}
        </div>
      )}

      {course.description && (
        <div className="description-container">
          <div className={`description-text${expanded ? " expanded" : ""}`}>
            {course.description}
          </div>
          {hasLongDesc && (
            <button className="show-more-btn" onClick={() => setExpanded((e) => !e)}>
              {expanded ? "Show less" : "Show more"}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function SkeletonCard() {
  return (
    <div className="skeleton-card">
      <div style={{ display: "flex", gap: 10 }}>
        <div className="skeleton skeleton-line" style={{ width: 60 }} />
        <div className="skeleton skeleton-line" style={{ flex: 1 }} />
      </div>
      <div style={{ display: "flex", gap: 6 }}>
        <div className="skeleton skeleton-line" style={{ width: 80 }} />
        <div className="skeleton skeleton-line" style={{ width: 50 }} />
      </div>
      <div className="skeleton skeleton-line" style={{ width: "40%" }} />
      <div className="skeleton skeleton-line" style={{ height: 11 }} />
      <div className="skeleton skeleton-line" style={{ height: 11, width: "80%" }} />
    </div>
  );
}

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

function ChatWindow({
  courses,
  onClose,
}: {
  courses: Course[];
  onClose: () => void;
}) {
  const [messages, setMessages] = useState<ChatMessage[]>([INITIAL_MESSAGE]);
  const [input, setInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const sendMessage = useCallback(async () => {
    const trimmed = input.trim();
    if (!trimmed || isStreaming) return;

    setInput("");
    setMessages((prev) => [...prev, { role: "user", content: trimmed }]);
    setIsStreaming(true);

    const assistantIndex = messages.length + 1;

    setMessages((prev) => [
      ...prev,
      { role: "assistant", content: "" },
    ]);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: trimmed, courses }),
      });

      if (!res.ok || !res.body) {
        setMessages((prev) => {
          const updated = [...prev];
          updated[updated.length - 1] = {
            role: "assistant",
            content: "Sorry, I couldn't get a response. Please try again.",
          };
          return updated;
        });
        setIsStreaming(false);
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let accumulated = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        accumulated += decoder.decode(value, { stream: true });
        const current = accumulated;
        setMessages((prev) => {
          const updated = [...prev];
          updated[updated.length - 1] = {
            role: "assistant",
            content: current,
          };
          return updated;
        });
      }
    } catch {
      setMessages((prev) => {
        const updated = [...prev];
        updated[updated.length - 1] = {
          role: "assistant",
          content: "Network error. Please check your connection and try again.",
        };
        return updated;
      });
    } finally {
      setIsStreaming(false);
      inputRef.current?.focus();
    }

    void assistantIndex;
  }, [input, isStreaming, courses, messages.length]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const lastIsEmpty =
    messages.length > 0 &&
    messages[messages.length - 1].role === "assistant" &&
    messages[messages.length - 1].content === "" &&
    isStreaming;

  return (
    <div className="chat-window">
      <div className="chat-header">
        <div className="chat-header-icon">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
          </svg>
        </div>
        <div className="chat-header-text">
          <div className="chat-header-title">Course Advisor</div>
          <div className="chat-header-sub">AI-powered · CRLS catalog</div>
        </div>
        <button className="chat-close" onClick={onClose} aria-label="Close chat">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      </div>

      <div className="chat-messages">
        {messages.map((msg, i) => (
          <div key={i} className={`message ${msg.role}`}>
            {msg.role === "assistant" && msg.content === "" && isStreaming ? (
              <div className="message-bubble" style={{ background: "#252525", border: "1px solid var(--border)" }}>
                <div className="typing-indicator">
                  <div className="typing-dot" />
                  <div className="typing-dot" />
                  <div className="typing-dot" />
                </div>
              </div>
            ) : (
              <div className="message-bubble">{msg.content}</div>
            )}
          </div>
        ))}
        <div ref={messagesEndRef} />
      </div>

      <div className="chat-input-area">
        <textarea
          ref={inputRef}
          className="chat-input"
          placeholder="Ask about courses..."
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          rows={1}
          disabled={isStreaming}
          style={{ height: "auto" }}
        />
        <button
          className="chat-send"
          onClick={sendMessage}
          disabled={!input.trim() || isStreaming}
          aria-label="Send message"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <line x1="22" y1="2" x2="11" y2="13" />
            <polygon points="22 2 15 22 11 13 2 9 22 2" />
          </svg>
        </button>
      </div>

      {void lastIsEmpty}
    </div>
  );
}

export default function Home() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [department, setDepartment] = useState("");
  const [grade, setGrade] = useState("");
  const [level, setLevel] = useState("");
  const [chatOpen, setChatOpen] = useState(false);

  useEffect(() => {
    fetch("/api/courses")
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data)) {
          setCourses(data);
        } else {
          setError("Failed to load courses. Please refresh.");
        }
      })
      .catch(() => setError("Network error loading courses."))
      .finally(() => setLoading(false));
  }, []);

  const departments = Array.from(
    new Set(courses.map((c) => c.department).filter(Boolean))
  ).sort();

  const filtered = courses.filter((c) => {
    if (search) {
      const q = search.toLowerCase();
      if (
        !c.title.toLowerCase().includes(q) &&
        !c.id.toLowerCase().includes(q) &&
        !c.description.toLowerCase().includes(q)
      )
        return false;
    }
    if (department && c.department !== department) return false;
    if (grade && !c.grades.includes(grade)) return false;
    if (level) {
      if (level === "AP" && c.level !== "AP") return false;
      if (level === "Honors" && !c.level.startsWith("Honors")) return false;
      if (level === "Regular" && c.level !== "") return false;
    }
    return true;
  });

  return (
    <>
      <header className="header">
        <div className="header-logo">C</div>
        <span className="header-title">CRLS Course Catalog</span>
        <span className="header-subtitle">Cambridge Rindge and Latin School</span>
      </header>

      <div className="filter-bar">
        <input
          className="filter-input"
          type="text"
          placeholder="Search courses by name, ID, or description..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          className="filter-select"
          value={department}
          onChange={(e) => setDepartment(e.target.value)}
        >
          <option value="">All Departments</option>
          {departments.map((d) => (
            <option key={d} value={d}>{d}</option>
          ))}
        </select>
        <select
          className="filter-select"
          value={grade}
          onChange={(e) => setGrade(e.target.value)}
        >
          <option value="">All Grades</option>
          <option value="9">Grade 9</option>
          <option value="10">Grade 10</option>
          <option value="11">Grade 11</option>
          <option value="12">Grade 12</option>
        </select>
        <select
          className="filter-select"
          value={level}
          onChange={(e) => setLevel(e.target.value)}
        >
          <option value="">All Levels</option>
          <option value="AP">AP</option>
          <option value="Honors">Honors</option>
          <option value="Regular">Regular</option>
        </select>
        {!loading && (
          <span className="course-count">
            Showing {filtered.length} of {courses.length} courses
          </span>
        )}
      </div>

      <main className="main">
        {error && <div className="error-banner">{error}</div>}

        <div className="course-grid">
          {loading ? (
            Array.from({ length: 12 }).map((_, i) => <SkeletonCard key={i} />)
          ) : filtered.length === 0 ? (
            <div className="empty-state">
              <strong>No courses found</strong>
              <p>Try adjusting your filters or search terms.</p>
            </div>
          ) : (
            filtered.map((course) => (
              <CourseCard key={course.id} course={course} />
            ))
          )}
        </div>
      </main>

      {chatOpen && (
        <ChatWindow courses={courses} onClose={() => setChatOpen(false)} />
      )}

      <button
        className="chat-button"
        onClick={() => setChatOpen((o) => !o)}
        aria-label={chatOpen ? "Close chat" : "Open course advisor chat"}
      >
        {chatOpen ? (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        ) : (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
          </svg>
        )}
      </button>
    </>
  );
}

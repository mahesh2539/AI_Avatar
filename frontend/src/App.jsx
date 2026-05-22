import {
  MessageCircle,
  BarChart3,
  Settings,
  BookOpen,
  Puzzle
} from "lucide-react";

import {
  useEffect,
  useRef,
  useState
} from "react";

import Avatar3D from "./Avatar3D";

import "./styles.css";

export default function App() {

  // STATES

  const [messages, setMessages] =
    useState([]);

  const [input, setInput] =
    useState("");

  const [connected, setConnected] =
    useState(false);

  const [speaking, setSpeaking] =
    useState(false);

  const [emotion, setEmotion] =
    useState("neutral");

  // WEBSOCKET

  const ws = useRef(null);

  // CONNECT TO BACKEND

  useEffect(() => {

    ws.current =
      new WebSocket("ws://localhost:8000/ws");

    ws.current.onopen = () => {

      console.log("Connected");

      setConnected(true);
    };

    ws.current.onclose = () => {

      console.log("Disconnected");

      setConnected(false);
    };

    ws.current.onerror = (err) => {

      console.error(err);
    };

    // RECEIVE AI RESPONSE

    ws.current.onmessage = (event) => {

      const aiMessage = {
        role: "assistant",
        text: event.data
      };

      setMessages(prev => [
        ...prev,
        aiMessage
      ]);

      // AUTO EMOTIONS

      const lower =
        event.data.toLowerCase();

      if (
        lower.includes("great") ||
        lower.includes("excellent")
      ) {

        setEmotion("happy");

      } else if (
        lower.includes("think")
      ) {

        setEmotion("thinking");

      } else {

        setEmotion("explaining");
      }

      // SPEAK RESPONSE

      speak(event.data);

      // RESET EMOTION

      setTimeout(() => {

        setEmotion("neutral");

      }, 4000);

    };

    return () => {

      ws.current?.close();
    };

  }, []);

  // FEMALE ENTERPRISE VOICE

  const speak = (text) => {

    // STOP CURRENT SPEECH

    speechSynthesis.cancel();

    // WAIT FOR VOICES

    const loadVoices = () => {

      return new Promise((resolve) => {

        let voices =
          speechSynthesis.getVoices();

        if (voices.length) {

          resolve(voices);

        } else {

          speechSynthesis.onvoiceschanged =
            () => {

              voices =
                speechSynthesis.getVoices();

              resolve(voices);
            };
        }
      });
    };

    loadVoices().then((voices) => {

      setSpeaking(true);

      const utterance =
        new SpeechSynthesisUtterance(
          text
        );

      // FEMALE VOICE PRIORITY

      const femaleVoice =

        voices.find(v =>
          v.name.includes("Jenny")
        )

        ||

        voices.find(v =>
          v.name.includes("Aria")
        )

        ||

        voices.find(v =>
          v.name.includes("Sonia")
        )

        ||

        voices.find(v =>
          v.name.includes("Neerja")
        )

        ||

        voices.find(v =>
          v.name.includes("Female")
        )

        ||

        voices[0];

      // APPLY VOICE

      utterance.voice =
        femaleVoice;

      // VOICE SETTINGS

      utterance.rate = 0.95;

      utterance.pitch = 1;

      utterance.volume = 1;

      // DEBUG

      console.log(
        "Using voice:",
        femaleVoice?.name
      );

      // START

      utterance.onstart = () => {

        setSpeaking(true);
      };

      // END

      utterance.onend = () => {

        setSpeaking(false);
      };

      // ERROR

      utterance.onerror = (e) => {

        console.error(e);

        setSpeaking(false);
      };

      // SPEAK

      speechSynthesis.speak(
        utterance
      );

    });
  };

  // SEND MESSAGE

  const sendMessage = () => {

    if (!input.trim()) return;

    // USER MESSAGE

    const userMessage = {
      role: "user",
      text: input
    };

    setMessages(prev => [
      ...prev,
      userMessage
    ]);

    // SEND TO BACKEND

    if (
      ws.current &&
      ws.current.readyState === WebSocket.OPEN
    ) {

      ws.current.send(input);

    } else {

      console.error(
        "WebSocket not connected"
      );
    }

    // RESET INPUT

    setInput("");

    // THINKING EMOTION

    setEmotion("thinking");
  };

  // ENTER KEY SEND

  const handleKeyDown = (e) => {

    if (
      e.key === "Enter" &&
      !e.shiftKey
    ) {

      e.preventDefault();

      sendMessage();
    }
  };

  return (

    <div className="app-shell">

      {/* SIDEBAR */}

      <div className="sidebar">

        <div className="logo">
          AURA
        </div>

        <div className="nav-item active">

          <MessageCircle size={28} />

          <span>Chat</span>

        </div>

        <div className="nav-item">

          <BarChart3 size={28} />

          <span>Analytics</span>

        </div>

        <div className="nav-item">

          <BookOpen size={28} />

          <span>Knowledge</span>

        </div>

        <div className="nav-item">

          <Puzzle size={28} />

          <span>Integrations</span>

        </div>

        <div className="nav-item">

          <Settings size={28} />

          <span>Settings</span>

        </div>

      </div>

      {/* MAIN CONTENT */}

      <div className="main-content">

        {/* AVATAR SECTION */}

        <div className="avatar-stage">

          {/* STATUS */}

          <div className="top-controls">

            <div className="status-live">

              {connected
                ? "🟢 Connected"
                : "🔴 Disconnected"}

            </div>

          </div>

          {/* FEATURES */}

          <div className="feature-panel">

            <div className="feature">
              Lip Sync ON
            </div>

            <div className="feature">
              Blinking ON
            </div>

            <div className="feature">
              Expressions ON
            </div>

          </div>

          {/* AVATAR */}

          <Avatar3D
            speaking={speaking}
            emotion={emotion}
          />

          {/* EMOTION BUTTONS */}

          <div className="emotion-bar">

            <button
              onClick={() =>
                setEmotion("neutral")
              }
            >
              Neutral
            </button>

            <button
              onClick={() =>
                setEmotion("happy")
              }
            >
              Happy
            </button>

            <button
              onClick={() =>
                setEmotion("thinking")
              }
            >
              Thinking
            </button>

            <button
              className="active"
              onClick={() =>
                setEmotion("explaining")
              }
            >
              Explaining
            </button>

          </div>

        </div>

        {/* CHAT PANEL */}

        <div className="chat-panel">

          {/* HEADER */}

          <div className="chat-header">

            <h2>Chat</h2>

            <div className="streaming">
              ● Streaming Response
            </div>

          </div>

          {/* MESSAGES */}

          <div className="chat-body">

            {messages.map(
              (msg, index) => (

                <div
                  key={index}
                  className={`message ${msg.role}`}
                >

                  {msg.text}

                </div>

              )
            )}

          </div>

          {/* VOICE WAVE */}

          <div className="voice-box">

            <div className="wave-container">

              {[...Array(24)].map(
                (_, i) => (

                  <div
                    key={i}
                    className={
                      speaking
                        ? "wave-bar active"
                        : "wave-bar"
                    }
                    style={{
                      animationDelay:
                        `${i * 0.05}s`
                    }}
                  />

                )
              )}

            </div>

          </div>

          {/* INPUT */}

          <div className="input-panel">

            <textarea
              placeholder="Type your message..."
              value={input}
              onChange={(e) =>
                setInput(
                  e.target.value
                )
              }
              onKeyDown={
                handleKeyDown
              }
            />

            <button
              className="send-btn"
              onClick={sendMessage}
            >
              Send
            </button>

          </div>

        </div>

      </div>

    </div>
  );
}
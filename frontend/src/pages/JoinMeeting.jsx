import { useState } from "react";
import { useParams } from "react-router-dom";
import axios from "axios";
import VideoRoom from "../components/VideoRoom";

const API = import.meta.env.VITE_API_URL;

export default function JoinMeeting() {
  const { id } = useParams();
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [session, setSession] = useState(null);
  const [error, setError] = useState("");

  const handleJoin = async (e) => {
    e.preventDefault();
    setError("");
    try {
      const { data } = await axios.post(`${API}/api/meetings/${id}/join`, { name, password });
      setSession({ token: data.token, title: data.title });
    } catch (err) {
      setError(err.response?.data?.message || "Join failed");
    }
  };

  if (session) {
    return (
      <div style={{ padding: 24 }}>
        <h2>{session.title}</h2>
        <VideoRoom meetingId={id} token={session.token} myName={name} />
      </div>
    );
  }

  return (
    <form onSubmit={handleJoin} style={{ padding: 24, maxWidth: 420, margin: "0 auto", display: "grid", gap: 12 }}>
      <h2>Join Meeting ({id})</h2>
      {error && <p style={{ color: "#EF233C" }}>{error}</p>}
      <input placeholder="Your Name" value={name} onChange={(e) => setName(e.target.value)} required />
      <input type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} required />
      <button type="submit">Join Call</button>
    </form>
  );
}
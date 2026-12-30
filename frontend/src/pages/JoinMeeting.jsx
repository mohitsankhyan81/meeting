import { useState } from "react";
import { useParams } from "react-router-dom";
import axios from "axios";
import VideoRoom from "../components/VideoRoom";

const API = (import.meta.env.VITE_API_URL || "http://localhost:5000").replace(/\/+$/, "");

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
      <VideoRoom
        meetingId={id}
        token={session.token}
        myName={name || "Client"}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#080808] text-white flex items-center justify-center p-4">
      <form
        onSubmit={handleJoin}
        className="w-full max-w-md rounded-2xl bg-zinc-950 border border-white/10 p-6 space-y-4 shadow-2xl"
      >
        <h2 className="text-xl font-semibold">Join Meeting ({id})</h2>
        {error && (
          <p className="text-xs text-red-200 bg-[#EF233C]/15 border border-[#EF233C]/50 rounded-lg px-3 py-2">
            {error}
          </p>
        )}
        <input
          className="w-full rounded-xl bg-white/5 border border-white/10 px-3.5 py-2.5 text-sm outline-none focus:border-[#EF233C]"
          placeholder="Your Name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />
        <input
          type="password"
          className="w-full rounded-xl bg-white/5 border border-white/10 px-3.5 py-2.5 text-sm outline-none focus:border-[#EF233C]"
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        <button
          type="submit"
          className="w-full rounded-xl bg-[#EF233C] hover:bg-red-600 py-2.5 text-sm font-semibold transition cursor-pointer"
        >
          Join Call
        </button>
      </form>
    </div>
  );
}
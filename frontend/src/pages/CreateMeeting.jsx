import { useState } from "react";
import axios from "axios";
import VideoRoom from "../components/VideoRoom";

const API = (import.meta.env.VITE_API_URL || "http://localhost:5000").replace(/\/+$/, "");

export default function CreateMeeting() {
  const [form, setForm] = useState({
    title: "",
    hostName: "",
    password: "",
    startTime: "",
    endTime: "",
  });
  const [created, setCreated] = useState(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  const handleChange = (e) =>
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));

  const handleCreate = async (e) => {
    e.preventDefault();
    setError("");
    try {
      const { data } = await axios.post(`${API}/api/meetings`, form);
      setCreated(data);
    } catch (err) {
      setError(err.response?.data?.message || "Meeting create nahi ho payi");
    }
  };

  const copyInvite = async () => {
    if (!created) return;
    const text = `URL: ${created.joinUrl}\nPassword: ${form.password}\nStart: ${new Date(
      created.startTime
    ).toLocaleString()}\nEnd: ${new Date(created.endTime).toLocaleString()}`;
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (created) {
    return (
      <div className="min-h-screen bg-[#080808] text-white">
        <div className="max-w-5xl mx-auto px-4 pt-6">
          <div className="rounded-2xl bg-zinc-950 border border-white/10 p-4 flex flex-wrap items-center justify-between gap-3 text-sm">
            <div className="space-y-1">
              <p className="text-zinc-400">
                Share URL: <span className="text-white font-mono">{created.joinUrl}</span>
              </p>
              <p className="text-zinc-400">
                Password: <span className="text-white font-mono">{form.password}</span> ·{" "}
                {new Date(created.startTime).toLocaleString()} -{" "}
                {new Date(created.endTime).toLocaleString()}
              </p>
            </div>
            <button
              onClick={copyInvite}
              className="px-4 py-2 rounded-xl bg-[#EF233C] hover:bg-red-600 font-medium cursor-pointer"
            >
              {copied ? "Copied" : "Copy Invite"}
            </button>
          </div>
        </div>
        <VideoRoom
          meetingId={created.meetingId}
          token={created.hostToken}
          myName={form.hostName}
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#080808] text-white flex items-center justify-center p-4">
      <form
        onSubmit={handleCreate}
        className="w-full max-w-md rounded-2xl bg-zinc-950 border border-white/10 p-6 space-y-4 shadow-2xl"
      >
        <h2 className="text-xl font-semibold">Create Scheduled Meeting</h2>
        {error && (
          <p className="text-xs text-red-200 bg-[#EF233C]/15 border border-[#EF233C]/50 rounded-lg px-3 py-2">
            {error}
          </p>
        )}
        <input
          name="title"
          placeholder="Meeting Title"
          onChange={handleChange}
          required
          className="w-full rounded-xl bg-white/5 border border-white/10 px-3.5 py-2.5 text-sm outline-none focus:border-[#EF233C]"
        />
        <input
          name="hostName"
          placeholder="Your Name (Host)"
          onChange={handleChange}
          required
          className="w-full rounded-xl bg-white/5 border border-white/10 px-3.5 py-2.5 text-sm outline-none focus:border-[#EF233C]"
        />
        <input
          name="password"
          type="password"
          placeholder="Meeting Password"
          onChange={handleChange}
          required
          className="w-full rounded-xl bg-white/5 border border-white/10 px-3.5 py-2.5 text-sm outline-none focus:border-[#EF233C]"
        />
        <div className="space-y-1">
          <label className="text-xs text-zinc-400">Start Time</label>
          <input
            name="startTime"
            type="datetime-local"
            onChange={handleChange}
            required
            className="w-full rounded-xl bg-white/5 border border-white/10 px-3.5 py-2.5 text-sm outline-none focus:border-[#EF233C]"
          />
        </div>
        <div className="space-y-1">
          <label className="text-xs text-zinc-400">End Time</label>
          <input
            name="endTime"
            type="datetime-local"
            onChange={handleChange}
            required
            className="w-full rounded-xl bg-white/5 border border-white/10 px-3.5 py-2.5 text-sm outline-none focus:border-[#EF233C]"
          />
        </div>
        <button
          type="submit"
          className="w-full rounded-xl bg-[#EF233C] hover:bg-red-600 py-2.5 text-sm font-semibold transition cursor-pointer"
        >
          Generate Link & Start Room
        </button>
      </form>
    </div>
  );
}
import { useState } from "react";
import axios from "axios";
import VideoRoom from "../components/VideoRoom";

const API = import.meta.env.VITE_API_URL;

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

  const handleChange = (e) =>
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));

  const handleCreate = async (e) => {
    e.preventDefault();
    setError("");
    try {
      const { data } = await axios.post(`${API}/api/meetings`, form);
      setCreated(data);
    } catch (err) {
      setError(err.response?.data?.message || "Create failed");
    }
  };

  if (created) {
    return (
      <div style={{ padding: 24, maxWidth: 960, margin: "0 auto" }}>
        <h2>Meeting Ready</h2>
        <p><b>Share URL:</b> {created.joinUrl}</p>
        <p><b>Password:</b> {form.password}</p>
        <p><b>Start:</b> {new Date(created.startTime).toLocaleString()}</p>
        <p><b>End:</b> {new Date(created.endTime).toLocaleString()}</p>
        <VideoRoom meetingId={created.meetingId} token={created.hostToken} myName={form.hostName} />
      </div>
    );
  }

  return (
    <form onSubmit={handleCreate} style={{ padding: 24, maxWidth: 460, margin: "0 auto", display: "grid", gap: 12 }}>
      <h2>Create Scheduled Meeting</h2>
      {error && <p style={{ color: "#EF233C" }}>{error}</p>}
      <input name="title" placeholder="Meeting Title" onChange={handleChange} required />
      <input name="hostName" placeholder="Your Name (Host)" onChange={handleChange} required />
      <input name="password" type="password" placeholder="Meeting Password" onChange={handleChange} required />
      <label>Start Time</label>
      <input name="startTime" type="datetime-local" onChange={handleChange} required />
      <label>End Time</label>
      <input name="endTime" type="datetime-local" onChange={handleChange} required />
      <button type="submit">Generate Link & Start Room</button>
    </form>
  );
}
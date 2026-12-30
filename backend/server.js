require("dotenv").config();
const express = require("express");
const http = require("http");
const cors = require("cors");
const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { Server } = require("socket.io");
const connectDB = require("./db");
const Meeting = require("./models/Meeting.js");

const app = express();
app.use(cors({ origin: process.env.CLIENT_URL }));
app.use(express.json());

// Create scheduled meeting + URL + hashed password
app.post("/api/meetings", async (req, res) => {
  try {
    await connectDB();
    const { title, hostName, password, startTime, endTime } = req.body;

    if (!title || !hostName || !password || !startTime || !endTime) {
      return res.status(400).json({ message: "Sab fields required hain" });
    }
    if (password.length < 4) {
      return res.status(400).json({ message: "Password kam se kam 4 chars ka ho" });
    }

    const start = new Date(startTime);
    const end = new Date(endTime);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
      return res.status(400).json({ message: "Invalid schedule time" });
    }

    const meetingId = crypto.randomUUID().slice(0, 10);
    const hostId = crypto.randomUUID();
    const passwordHash = await bcrypt.hash(password, 10);

    await Meeting.create({
      meetingId,
      title,
      hostName,
      passwordHash,
      startTime: start,
      endTime: end,
      hostId,
    });

    const hostToken = jwt.sign(
      { meetingId, peerId: hostId, name: hostName, role: "host" },
      process.env.JWT_SECRET,
      { expiresIn: "24h" }
    );

    res.json({
      meetingId,
      joinUrl: `${process.env.CLIENT_URL}/join/${meetingId}`,
      hostToken,
      startTime: start,
      endTime: end,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Meeting create nahi ho payi" });
  }
});

// Verify password & schedule window
app.post("/api/meetings/:id/join", async (req, res) => {
  try {
    await connectDB();
    const { id } = req.params;
    const { name, password } = req.body;

    const meeting = await Meeting.findOne({ meetingId: id });
    if (!meeting) return res.status(404).json({ message: "Meeting nahi mili" });

    const ok = await bcrypt.compare(password || "", meeting.passwordHash);
    if (!ok) return res.status(401).json({ message: "Wrong password" });

    const now = Date.now();
    if (now < meeting.startTime.getTime()) {
      return res.status(403).json({
        message: `Meeting abhi start nahi hui. Time: ${meeting.startTime.toLocaleString()}`,
      });
    }
    if (now > meeting.endTime.getTime()) {
      return res.status(403).json({ message: "Meeting expire ho chuki hai" });
    }

    const guestToken = jwt.sign(
      { meetingId: id, peerId: crypto.randomUUID(), name: (name || "Client").trim(), role: "guest" },
      process.env.JWT_SECRET,
      { expiresIn: "6h" }
    );

    res.json({ token: guestToken, title: meeting.title, endTime: meeting.endTime });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Join verify fail hua" });
  }
});

const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: process.env.CLIENT_URL, methods: ["GET", "POST"] },
});

io.use((socket, next) => {
  try {
    const token = socket.handshake.auth?.token;
    if (!token) return next(new Error("Token missing"));
    socket.data.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch {
    next(new Error("Invalid token"));
  }
});

io.on("connection", (socket) => {
  const user = socket.data.user;

  socket.on("join-room", ({ meetingId }, ack) => {
    if (meetingId !== user.meetingId) return ack?.({ error: "Unauthorized" });

    const roomSockets = Array.from(io.sockets.adapter.rooms.get(meetingId) || []);
    const existingPeers = roomSockets
      .map((id) => io.sockets.sockets.get(id)?.data?.user)
      .filter(Boolean)
      .map((u) => ({ peerId: u.peerId, name: u.name, role: u.role }));

    socket.join(meetingId);
    socket.to(meetingId).emit("peer-joined", { peerId: user.peerId, name: user.name, role: user.role });
    ack?.({ ok: true, peers: existingPeers });
  });

  socket.on("signal", ({ to, data }) => {
    const target = Array.from(io.sockets.sockets.values()).find(
      (s) => s.data?.user?.peerId === to && s.rooms.has(user.meetingId)
    );
    if (!target) return;
    target.emit("signal", { from: user.peerId, name: user.name, data });
  });

  const notifyLeave = () => socket.to(user.meetingId).emit("peer-left", { peerId: user.peerId });
  socket.on("leave-room", () => {
    socket.leave(user.meetingId);
    notifyLeave();
  });
  socket.on("disconnecting", notifyLeave);
});

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
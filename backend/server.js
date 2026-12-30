require("dotenv").config();
const express = require("express");
const http = require("http");
const cors = require("cors");
const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { Server } = require("socket.io");
const connectDB = require("./db");
const Meeting = require("./models/Meeting");

const app = express();

const allowedOrigins = [
  "https://meeting-henna-mu.vercel.app",
  "http://localhost:5173",
  "http://localhost:3000",
  ...(process.env.CLIENT_URL
    ? process.env.CLIENT_URL.split(",").map((u) => u.trim())
    : []),
].filter(Boolean);

const corsOptions = {
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(new Error(`CORS blocked for origin: ${origin}`));
  },
  methods: ["GET", "POST", "OPTIONS"],
  credentials: true,
};

app.use(cors(corsOptions));
app.options("/{*splat}", cors(corsOptions));
app.use(express.json());

app.get("/health", (_req, res) => {
  res.status(200).json({ ok: true, service: "meeting-backend" });
});

app.post("/api/meetings", async (req, res) => {
  try {
    await connectDB();
    const { title, hostName, password, startTime, endTime } = req.body;

    if (!title || !hostName || !password || !startTime || !endTime) {
      return res.status(400).json({ message: "Sab fields required hain" });
    }
    if (String(password).length < 4) {
      return res.status(400).json({ message: "Password kam se kam 4 characters ka ho" });
    }

    const start = new Date(startTime);
    const end = new Date(endTime);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
      return res.status(400).json({ message: "Invalid start/end time" });
    }

    const meetingId = crypto.randomUUID().slice(0, 10);
    const hostId = crypto.randomUUID();
    const passwordHash = await bcrypt.hash(String(password), 10);

    await Meeting.create({
      meetingId,
      title: String(title).trim(),
      hostName: String(hostName).trim(),
      passwordHash,
      startTime: start,
      endTime: end,
      hostId,
    });

    const primaryClientUrl =
      (process.env.CLIENT_URL && process.env.CLIENT_URL.split(",")[0].trim()) ||
      "https://meeting-henna-mu.vercel.app";

    const hostToken = jwt.sign(
      { meetingId, peerId: hostId, name: String(hostName).trim(), role: "host" },
      process.env.JWT_SECRET,
      { expiresIn: "24h" }
    );

    return res.status(201).json({
      meetingId,
      joinUrl: `${primaryClientUrl}/join/${meetingId}`,
      hostToken,
      startTime: start,
      endTime: end,
    });
  } catch (err) {
    console.error("Create meeting error:", err);
    return res.status(500).json({ message: "Meeting create nahi ho payi" });
  }
});

app.post("/api/meetings/:id/join", async (req, res) => {
  try {
    await connectDB();
    const { id } = req.params;
    const { name, password } = req.body;

    const meeting = await Meeting.findOne({ meetingId: id });
    if (!meeting) {
      return res.status(404).json({ message: "Meeting nahi mili" });
    }

    const valid = await bcrypt.compare(String(password || ""), meeting.passwordHash);
    if (!valid) {
      return res.status(401).json({ message: "Password galat hai" });
    }

    const now = Date.now();
    if (now < meeting.startTime.getTime()) {
      return res.status(403).json({
        message: `Meeting abhi start nahi hui. Start time: ${meeting.startTime.toLocaleString()}`,
      });
    }
    if (now > meeting.endTime.getTime()) {
      return res.status(403).json({ message: "Meeting expire ho chuki hai" });
    }

    const guestToken = jwt.sign(
      {
        meetingId: id,
        peerId: crypto.randomUUID(),
        name: String(name || "Client").trim() || "Client",
        role: "guest",
      },
      process.env.JWT_SECRET,
      { expiresIn: "6h" }
    );

    return res.json({
      token: guestToken,
      title: meeting.title,
      startTime: meeting.startTime,
      endTime: meeting.endTime,
    });
  } catch (err) {
    console.error("Join meeting error:", err);
    return res.status(500).json({ message: "Join verify fail hua" });
  }
});

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: allowedOrigins,
    methods: ["GET", "POST"],
    credentials: true,
  },
});

io.use((socket, next) => {
  try {
    const token = socket.handshake.auth?.token;
    if (!token) return next(new Error("Token missing"));
    socket.data.user = jwt.verify(token, process.env.JWT_SECRET);
    return next();
  } catch {
    return next(new Error("Invalid token"));
  }
});

io.on("connection", (socket) => {
  const user = socket.data.user;

  socket.on("join-room", ({ meetingId }, ack) => {
    if (meetingId !== user.meetingId) {
      return ack?.({ ok: false, error: "Unauthorized room" });
    }

    const roomSockets = Array.from(io.sockets.adapter.rooms.get(meetingId) || []);
    const existingPeers = roomSockets
      .map((socketId) => io.sockets.sockets.get(socketId)?.data?.user)
      .filter(Boolean)
      .map((u) => ({ peerId: u.peerId, name: u.name, role: u.role }));

    socket.join(meetingId);
    socket.to(meetingId).emit("peer-joined", {
      peerId: user.peerId,
      name: user.name,
      role: user.role,
    });

    return ack?.({ ok: true, peers: existingPeers });
  });

  socket.on("signal", ({ to, data }) => {
    const target = Array.from(io.sockets.sockets.values()).find(
      (s) => s.data?.user?.peerId === to && s.rooms.has(user.meetingId)
    );
    if (!target) return;
    target.emit("signal", { from: user.peerId, name: user.name, data });
  });

  const notifyLeave = () => {
    socket.to(user.meetingId).emit("peer-left", { peerId: user.peerId });
  };

  socket.on("leave-room", () => {
    socket.leave(user.meetingId);
    notifyLeave();
  });

  socket.on("disconnecting", notifyLeave);
});

const PORT = Number(process.env.PORT) || 5000;
server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
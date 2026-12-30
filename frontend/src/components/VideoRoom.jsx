import { useEffect, useRef, useState } from "react";
import { createSocket } from "../socket";

const rtcConfig = {
  iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
};

export default function VideoRoom({ meetingId, token, myName }) {
  const localVideoRef = useRef(null);
  const localStreamRef = useRef(null);
  const peersRef = useRef(new Map());
  const namesRef = useRef(new Map());
  const iceQueueRef = useRef(new Map());

  const [remotes, setRemotes] = useState([]);
  const [muted, setMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);
  const [status, setStatus] = useState("Camera start ho raha hai...");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const remoteStreams = new Map();
    const socket = createSocket(token);

    const syncRemotes = () => {
      setRemotes(
        Array.from(remoteStreams.entries()).map(([peerId, item]) => ({
          peerId,
          ...item,
        }))
      );
    };

    const flushIceQueue = async (peerId, pc) => {
      const queue = iceQueueRef.current.get(peerId) || [];
      while (queue.length > 0) {
        const candidate = queue.shift();
        try {
          await pc.addIceCandidate(candidate);
        } catch (err) {
          console.error("Queued ICE error:", err);
        }
      }
    };

    const getOrCreatePeer = (peerId, name, stream) => {
      if (name) namesRef.current.set(peerId, name);
      if (!namesRef.current.has(peerId)) namesRef.current.set(peerId, "Client");

      const existing = peersRef.current.get(peerId);
      if (existing) return existing;

      const pc = new RTCPeerConnection(rtcConfig);
      iceQueueRef.current.set(peerId, []);

      stream.getTracks().forEach((track) => pc.addTrack(track, stream));

      pc.onicecandidate = (e) => {
        if (e.candidate) {
          socket.emit("signal", {
            to: peerId,
            data: { type: "candidate", candidate: e.candidate },
          });
        }
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === "connected") {
          setStatus("Connected");
        } else if (pc.connectionState === "failed") {
          setError("Peer connection fail hua (firewall/NAT — TURN server chahiye)");
        }
      };

      pc.ontrack = (e) => {
        const streamObj = e.streams[0] || new MediaStream([e.track]);
        remoteStreams.set(peerId, {
          name: namesRef.current.get(peerId),
          stream: streamObj,
        });
        syncRemotes();
      };

      peersRef.current.set(peerId, pc);
      return pc;
    };

    (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: true,
        });

        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        localStreamRef.current = stream;
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
          localVideoRef.current.play().catch(() => {});
        }

        socket.on("connect", () => {
          setStatus("Room join ho raha hai...");
          socket.emit("join-room", { meetingId }, async (res) => {
            if (!res?.ok) {
              setError(res?.error || "Room join nahi ho paya");
              return;
            }
            setStatus(
              res.peers?.length
                ? "Client se connect ho raha hai..."
                : "Client ka wait ho raha hai..."
            );

            for (const p of res.peers || []) {
              const pc = getOrCreatePeer(p.peerId, p.name, stream);
              const offer = await pc.createOffer();
              await pc.setLocalDescription(offer);
              socket.emit("signal", {
                to: p.peerId,
                data: { type: "sdp", description: pc.localDescription },
              });
            }
          });
        });

        socket.on("peer-joined", (p) => {
          namesRef.current.set(p.peerId, p.name || "Client");
          setStatus(`${p.name || "Client"} room mein aa gaya...`);
        });

        socket.on("signal", async ({ from, name, data }) => {
          const pc = getOrCreatePeer(from, name, stream);

          if (data.type === "sdp") {
            await pc.setRemoteDescription(new RTCSessionDescription(data.description));
            await flushIceQueue(from, pc);

            if (data.description.type === "offer") {
              const answer = await pc.createAnswer();
              await pc.setLocalDescription(answer);
              socket.emit("signal", {
                to: from,
                data: { type: "sdp", description: pc.localDescription },
              });
            }
          } else if (data.type === "candidate" && data.candidate) {
            const candidate = new RTCIceCandidate(data.candidate);
            if (pc.remoteDescription && pc.remoteDescription.type) {
              try {
                await pc.addIceCandidate(candidate);
              } catch (err) {
                console.error("ICE error:", err);
              }
            } else {
              iceQueueRef.current.get(from)?.push(candidate);
            }
          }
        });

        socket.on("peer-left", ({ peerId }) => {
          peersRef.current.get(peerId)?.close();
          peersRef.current.delete(peerId);
          iceQueueRef.current.delete(peerId);
          remoteStreams.delete(peerId);
          syncRemotes();
        });

        socket.on("connect_error", (err) => {
          setError(err?.message || "Signaling server se connect nahi ho paya");
        });

        socket.connect();
      } catch {
        setError("Camera ya microphone permission allow karo");
      }
    })();

    return () => {
      active = false;
      socket.emit("leave-room");
      socket.removeAllListeners();
      socket.disconnect();
      peersRef.current.forEach((pc) => pc.close());
      peersRef.current.clear();
      iceQueueRef.current.clear();
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, [meetingId, token]);

  const toggleAudio = () => {
    const next = !muted;
    localStreamRef.current?.getAudioTracks().forEach((t) => (t.enabled = !next));
    setMuted(next);
  };

  const toggleVideo = () => {
    const next = !camOff;
    localStreamRef.current?.getVideoTracks().forEach((t) => (t.enabled = !next));
    setCamOff(next);
  };

  const totalTiles = 1 + remotes.length;
  const gridClass =
    totalTiles === 1
      ? "grid-cols-1 max-w-4xl mx-auto"
      : totalTiles === 2
      ? "grid-cols-1 md:grid-cols-2"
      : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3";

  return (
    <div className="min-h-screen bg-[#080808] text-white flex flex-col">
      <header className="sticky top-0 z-10 backdrop-blur-md bg-[#080808]/80 border-b border-white/10 px-6 py-4 flex items-center justify-between">
        <div>
          <h1 className="text-base font-semibold tracking-tight">Room #{meetingId}</h1>
          <p className="text-xs text-zinc-400">
            {status} · {totalTiles} connected
          </p>
        </div>
        <span className="inline-flex items-center gap-2 text-xs px-3 py-1 rounded-full bg-white/5 border border-white/10">
          <span className="h-2 w-2 rounded-full bg-emerald-400" />
          {myName}
        </span>
      </header>

      <main className="flex-1 p-4 md:p-6 flex flex-col justify-center">
        {error && (
          <div className="mb-4 px-4 py-3 rounded-xl bg-[#EF233C]/15 border border-[#EF233C]/50 text-red-200 text-sm">
            {error}
          </div>
        )}

        <div className={`grid gap-4 w-full ${gridClass}`}>
          <div className="relative aspect-video rounded-2xl overflow-hidden bg-zinc-950 border border-white/10">
            <video
              ref={localVideoRef}
              autoPlay
              muted
              playsInline
              className="w-full h-full object-cover scale-x-[-1]"
            />
            <div className="absolute bottom-3 left-3 px-3 py-1 rounded-lg bg-black/65 backdrop-blur text-xs font-medium">
              You ({myName}) {muted ? "· Muted" : ""}
            </div>
          </div>

          {remotes.map((r) => (
            <RemoteTile key={r.peerId} name={r.name} stream={r.stream} />
          ))}
        </div>
      </main>

      <footer className="sticky bottom-0 backdrop-blur-md bg-[#080808]/85 border-t border-white/10 py-4 px-6 flex items-center justify-center gap-3">
        <button
          onClick={toggleAudio}
          className={`px-5 py-2.5 rounded-full text-sm font-medium transition cursor-pointer ${
            muted
              ? "bg-[#EF233C] text-white"
              : "bg-white/10 hover:bg-white/15 text-white border border-white/10"
          }`}
        >
          {muted ? "Unmute Mic" : "Mute Mic"}
        </button>

        <button
          onClick={toggleVideo}
          className={`px-5 py-2.5 rounded-full text-sm font-medium transition cursor-pointer ${
            camOff
              ? "bg-[#EF233C] text-white"
              : "bg-white/10 hover:bg-white/15 text-white border border-white/10"
          }`}
        >
          {camOff ? "Camera On" : "Camera Off"}
        </button>
      </footer>
    </div>
  );
}

function RemoteTile({ name, stream }) {
  const videoRef = useRef(null);

  useEffect(() => {
    const el = videoRef.current;
    if (!el || !stream) return;
    el.srcObject = stream;
    el.play().catch(() => {});
  }, [stream]);

  return (
    <div className="relative aspect-video rounded-2xl overflow-hidden bg-zinc-950 border border-white/10">
      <video ref={videoRef} autoPlay playsInline className="w-full h-full object-cover" />
      <div className="absolute bottom-3 left-3 px-3 py-1 rounded-lg bg-black/65 backdrop-blur text-xs font-medium">
        {name}
      </div>
    </div>
  );
}
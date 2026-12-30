const mongoose = require("mongoose");

const meetingSchema = new mongoose.Schema(
  {
    meetingId: { type: String, required: true, unique: true, index: true },
    title: { type: String, required: true, trim: true },
    hostName: { type: String, required: true, trim: true },
    passwordHash: { type: String, required: true },
    startTime: { type: Date, required: true },
    endTime: { type: Date, required: true },
    hostId: { type: String, required: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Meeting", meetingSchema);
require("dotenv").config();

const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const cors = require("cors");
const path = require("path");

const connectDB = require("./src/config/db");

const authRoutes = require("./src/routes/auth");
const usersRoutes = require("./src/routes/users");
const privateRoutes = require("./src/routes/private");

const GroupMessage = require("./src/models/GroupMessage");
const PrivateMessage = require("./src/models/PrivateMessage");

connectDB();

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "../view")));

app.use("/api/auth", authRoutes);
app.use("/api/users", usersRoutes);
app.use("/api/private", privateRoutes);

app.get("/", (req, res) => res.send("Chat server running"));

const server = http.createServer(app);

const io = new Server(server, {
  cors: { origin: "*" }
});

io.on("connection", (socket) => {
  socket.on("registerUser", ({ username }) => {
    if (!username) return;
    socket.join("user:" + username);
    socket.username = username;
  });

  socket.on("joinRoom", async ({ username, room }) => {
    if (!username || !room) return;

    socket.join(room);
    socket.room = room;
    socket.username = username;

    const history = await GroupMessage.find({ room }).sort({ date_sent: 1 }).limit(200);
    history.forEach((m) => {
      socket.emit("groupMessage", {
        username: m.from_user,
        room: m.room,
        message: m.message,
        time: m.date_sent
      });
    });

    io.to(room).emit("systemMessage", `${username} joined the chat`);
  });

  socket.on("leaveRoom", ({ username, room }) => {
    if (!room) return;
    socket.leave(room);
    io.to(room).emit("systemMessage", `${username || "User"} left the chat`);
  });

  socket.on("chatMessage", async ({ username, room, message }) => {
    if (!username || !room || !message) return;

    const saved = await GroupMessage.create({
      from_user: username,
      room,
      message
    });

    io.to(room).emit("groupMessage", {
      username,
      room,
      message: saved.message,
      time: saved.date_sent
    });
  });

  socket.on("privateMessage", async ({ from_user, to_user, message }) => {
    if (!from_user || !to_user || !message) return;

    const saved = await PrivateMessage.create({
      from_user,
      to_user,
      message
    });

    socket.emit("privateMessage", {
      from_user,
      to_user,
      message: saved.message,
      time: saved.date_sent
    });

    io.to("user:" + to_user).emit("privateMessage", {
      from_user,
      to_user,
      message: saved.message,
      time: saved.date_sent
    });
  });

  socket.on("typing", ({ username, room }) => {
    if (!room || !username) return;
    socket.to(room).emit("typing", { username });
  });

  socket.on("stopTyping", ({ room }) => {
    if (!room) return;
    socket.to(room).emit("stopTyping");
  });

  socket.on("disconnect", () => {
    if (socket.room && socket.username) {
      io.to(socket.room).emit("systemMessage", `${socket.username} disconnected`);
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));

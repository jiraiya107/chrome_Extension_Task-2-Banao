
import express from "express";
import cors from "cors";
import { Sequelize, DataTypes } from "sequelize";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// --- DB SETUP (SQLite for zero-config) ---
const sequelize = new Sequelize({
  dialect: "sqlite",
  storage: path.join(__dirname, "data.sqlite"),
  logging: false,
});

// --- Model ---
const Profile = sequelize.define("Profile", {
  name: { type: DataTypes.STRING, allowNull: true },
  url: { type: DataTypes.STRING, allowNull: false, unique: true },
  about: { type: DataTypes.TEXT, allowNull: true },
  bio: { type: DataTypes.TEXT, allowNull: true },           // long bio/summary section
  bioLine: { type: DataTypes.STRING, allowNull: true },     // headline under name
  location: { type: DataTypes.STRING, allowNull: true },
  followerCount: { type: DataTypes.INTEGER, allowNull: true },
  connectionCount: { type: DataTypes.INTEGER, allowNull: true },
}, {
  tableName: "profiles",
  timestamps: true,
});

const app = express();
app.use(cors());
app.use(express.json({ limit: "2mb" }));

// Health check
app.get("/", (_req, res) => {
  res.json({ ok: true, message: "LinkedIn Profiles API running" });
});

// Create/Upsert profile
app.post("/api/profiles", async (req, res) => {
  try {
    const { name, url, about, bio, bioLine, location, followerCount, connectionCount } = req.body || {};
    if (!url) return res.status(400).json({ error: "url is required" });

    // Upsert by unique url
    const [record, created] = await Profile.upsert({
      name,
      url,
      about,
      bio,
      bioLine,
      location,
      followerCount: Number.isFinite(Number(followerCount)) ? Number(followerCount) : null,
      connectionCount: Number.isFinite(Number(connectionCount)) ? Number(connectionCount) : null,
    }, { returning: true });

    res.json({ ok: true, created, data: record });
  } catch (err) {
    console.error("POST /api/profiles error:", err);
    res.status(500).json({ error: "Internal Server Error", details: String(err) });
  }
});

// List all profiles
app.get("/api/profiles", async (_req, res) => {
  try {
    const all = await Profile.findAll({ order: [["updatedAt", "DESC"]] });
    res.json({ ok: true, data: all });
  } catch (err) {
    res.status(500).json({ error: "Internal Server Error", details: String(err) });
  }
});

// Boot
const PORT = process.env.PORT || 3000;
(async () => {
  await sequelize.sync({ alter: true });
  app.listen(PORT, () => console.log(`API listening on http://localhost:${PORT}`));
})();

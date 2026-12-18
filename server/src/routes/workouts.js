import { Router } from "express";
import { db } from "../db.js";
import { isValidISODate } from "../../../shared/validation.js";

const router = Router();

// The start date stays fixed when the user corrects a set or backfills history.
db.exec(`
  CREATE TABLE IF NOT EXISTS workout_programs (
    profile_id INTEGER PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
    start_date TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS workout_progress (
    profile_id INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    date TEXT NOT NULL,
    exercise TEXT NOT NULL,
    completed INTEGER NOT NULL DEFAULT 0,
    weight_lb REAL,
    PRIMARY KEY (profile_id, date, exercise)
  );
`);

const start = db.prepare("SELECT start_date FROM workout_programs WHERE profile_id = ?");
const history = db.prepare(`
  SELECT date, exercise, completed, weight_lb AS weightLb
  FROM workout_progress WHERE profile_id = ? AND date IN (
    SELECT DISTINCT date FROM workout_progress
    WHERE profile_id = ? AND date <= ? ORDER BY date DESC LIMIT 91
  ) ORDER BY date DESC, exercise
`);

function snapshot(profileId, date) {
  return {
    startDate: start.get(profileId)?.start_date ?? null,
    rows: history.all(profileId, profileId, date),
  };
}

router.get("/", (req, res) => {
  if (!isValidISODate(req.query.date)) return res.status(400).json({ error: "Invalid workout date" });
  res.json(snapshot(req.profileId, req.query.date));
});

// Update only the requested set bit or weight. Replaying a request is safe,
// and a stale phone cannot overwrite other sets completed on the web.
const save = db.transaction((profileId, date, exercise, change) => {
  if (change.done === true) {
    db.prepare("INSERT OR IGNORE INTO workout_programs (profile_id,start_date) VALUES (?,?)")
      .run(profileId, date);
  }
  db.prepare("INSERT OR IGNORE INTO workout_progress (profile_id,date,exercise) VALUES (?,?,?)")
    .run(profileId, date, exercise);
  if (change.done !== undefined) {
    const bit = 1 << (change.set - 1);
    db.prepare(`UPDATE workout_progress SET completed = (completed & ?) | ?
      WHERE profile_id = ? AND date = ? AND exercise = ?`)
      .run(~bit, change.done ? bit : 0, profileId, date, exercise);
  } else {
    db.prepare(`UPDATE workout_progress SET weight_lb = ?
      WHERE profile_id = ? AND date = ? AND exercise = ?`)
      .run(change.weightLb, profileId, date, exercise);
  }
  db.prepare(`DELETE FROM workout_progress WHERE profile_id = ? AND date = ? AND exercise = ?
    AND completed = 0 AND weight_lb IS NULL`).run(profileId, date, exercise);
  return snapshot(profileId, date);
});

router.patch("/", (req, res) => {
  const { date, exercise, set, done, weightLb } = req.body ?? {};
  const validSet = Number.isInteger(set) && set >= 1 && set <= 16 &&
    typeof done === "boolean" && weightLb === undefined;
  const validWeight = set === undefined && done === undefined &&
    (weightLb === null || (Number.isFinite(weightLb) && weightLb > 0 && weightLb <= 2000));
  if (!isValidISODate(date) || typeof exercise !== "string" || !/^[a-z][a-z0-9_-]{0,47}$/.test(exercise)
      || !(validSet || validWeight)) {
    return res.status(400).json({ error: "Invalid workout date, exercise, set or weight" });
  }
  res.json(save(req.profileId, date, exercise, { set, done, weightLb }));
});

export default router;
